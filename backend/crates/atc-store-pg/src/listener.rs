//! Background tasks for PG LISTEN/NOTIFY.
//!
//! The listener task receives notifications from PG and registers each NOTIFY
//! payload's seq into the gap-healing backstop atomic before waking the drain.
//! The drain task reads outbox rows newer than a local watermark, decodes each
//! row's payload, applies a bounded ring-buffer dedup, and broadcasts the
//! resulting `CommittedEvent` to WS subscribers via the shared broadcast channel.
//!
//! See `docs/architecture/backend-server.md` for the full design and
//! gap-healing notes.
//!
//! sqlx's `PgListener` reconnects and re-subscribes on its own when the
//! connection returns an I/O error. When a connection dies silently, `recv()`
//! waits forever, so the listener task also probes an idle connection and replaces it
//! when the probe fails.

use std::collections::{HashSet, VecDeque};
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, AtomicI64, AtomicU64, Ordering};
use std::time::{Duration, Instant};

use atc_core::Clock;
use atc_github::WebhookEvent;
use sqlx::Executor;
use sqlx::postgres::{PgListener, PgNotification};
use tokio::sync::{Notify, broadcast};
use tokio::task::JoinHandle;
use tokio_util::sync::CancellationToken;
use tracing::info_span;

use atc_wire::CommittedEvent;

use crate::metrics::PgMetrics;

/// The PG LISTEN/NOTIFY channel name used by the outbox.
pub const NOTIFY_CHANNEL: &str = "atc_outbox";

/// Maximum rows fetched per drain-pass page. Bounds memory use after a long
/// listener outage; the drain loop continues until a partial page is returned.
const DRAIN_BATCH_SIZE: i64 = 500;

/// How often the drain task reads the outbox without a NOTIFY. This limits the
/// delivery delay when the listener misses notifications. Each successful pass
/// also refreshes `last_drain_pass_at`, the heartbeat that `/readyz` checks.
/// 5 seconds is one sixth of the 30 s staleness threshold.
const DRAIN_POLL_INTERVAL: Duration = Duration::from_secs(5);

/// How long the listener waits for a NOTIFY before it probes the connection.
pub(crate) const LISTENER_PROBE_IDLE: Duration = Duration::from_secs(30);

/// Time limit for a listener probe, and for connecting and subscribing. sqlx
/// never times out a `LISTEN`, so without this limit a server that stops
/// replying would block the listener forever.
const LISTENER_REPLY_TIMEOUT: Duration = Duration::from_secs(5);

/// The delay before each attempt to replace a failed listener connection.
const LISTENER_RECONNECT_DELAY: Duration = Duration::from_secs(1);

/// Bound on the post-shutdown `COUNT(*)` query that records
/// `atc_pg_drain_shutdown_remaining_rows`. A hung database at shutdown must
/// not eat the entire `SHUTDOWN_TIMEOUT_DRAIN` budget — the count is
/// observability, not correctness, so we'd rather skip the observation than
/// delay process exit. 1 second leaves the rest of the 5 s drain shutdown
/// budget for in-flight pass cleanup.
const SHUTDOWN_REMAINING_QUERY_TIMEOUT: Duration = Duration::from_secs(1);

/// Capacity of the recently-broadcast seq ring buffer.
///
/// At 100 webhooks/sec peak, 2048 entries cover ~20 s of drain history — orders
/// of magnitude wider than the in-flight commit window (milliseconds). Memory
/// cost: ~16 KB per replica (u64 ring + HashSet of i64).
const DEDUP_CAP: usize = 2048;

/// Connect a `PgListener`, subscribe to [`NOTIFY_CHANNEL`], and return it.
/// Fails with a timed-out I/O error after [`LISTENER_REPLY_TIMEOUT`].
#[tracing::instrument(
    name = "listener.connect",
    skip_all,
    fields(listener.outcome = tracing::field::Empty),
)]
pub async fn connect_listener(listener_url: &str) -> Result<PgListener, sqlx::Error> {
    with_reply_timeout(async {
        let mut listener = PgListener::connect(listener_url).await?;
        listener.listen(NOTIFY_CHANNEL).await?;
        Ok(listener)
    })
    .await
}

/// Fail with a timed-out I/O error if Postgres doesn't answer within
/// [`LISTENER_REPLY_TIMEOUT`]. Records `listener.outcome` on the current span.
async fn with_reply_timeout<T>(
    request: impl Future<Output = Result<T, sqlx::Error>>,
) -> Result<T, sqlx::Error> {
    let (outcome, result) = match tokio::time::timeout(LISTENER_REPLY_TIMEOUT, request).await {
        Ok(Ok(value)) => ("ok", Ok(value)),
        Ok(Err(e)) => ("error", Err(e)),
        Err(_elapsed) => (
            "timeout",
            Err(sqlx::Error::Io(std::io::Error::new(
                std::io::ErrorKind::TimedOut,
                format!("no reply from Postgres within {LISTENER_REPLY_TIMEOUT:?}"),
            ))),
        ),
    };
    tracing::Span::current().record("listener.outcome", outcome);
    result
}

/// Check that Postgres still replies on the listener's own connection.
#[tracing::instrument(
    name = "listener.probe",
    skip_all,
    fields(listener.outcome = tracing::field::Empty),
)]
async fn probe_listener(listener: &mut PgListener) -> Result<(), sqlx::Error> {
    with_reply_timeout(listener.execute("SELECT 1")).await?;
    Ok(())
}

/// Wait for the next notification, and probe the connection each time
/// `probe_idle` passes before a notification arrives.
///
/// Returns an error when `recv()` or a probe fails. The caller must then
/// replace the listener. Dropping `recv()` on timeout is safe because sqlx
/// removes only complete messages from its buffer.
async fn recv_or_probe(
    listener: &mut PgListener,
    probe_idle: Duration,
) -> Result<PgNotification, sqlx::Error> {
    loop {
        if let Ok(received) = tokio::time::timeout(probe_idle, listener.recv()).await {
            return received;
        }
        probe_listener(listener).await?;
    }
}

/// Retry [`connect_listener`] until it succeeds, and count each failure in
/// `listener_recv_errors`.
async fn reconnect_listener(listener_url: &str, metrics: &PgMetrics) -> PgListener {
    loop {
        tokio::time::sleep(LISTENER_RECONNECT_DELAY).await;
        match connect_listener(listener_url).await {
            Ok(listener) => return listener,
            Err(e) => {
                metrics.listener_recv_errors.add(1, &[]);
                tracing::warn!(error.message = %e, "pg listener reconnect failed");
            }
        }
    }
}

/// Spawn the listener task that receives PG notifications and wakes the drain task.
///
/// On each NOTIFY, parse the payload as `i64` (the outbox seq, emitted by
/// `notify_outbox_seq_in_txn`) and register it with `min_pending_seq` via
/// `fetch_min(seq, Release)`. The Release ordering pairs with the drain's
/// `Acquire` half of `swap(MAX, AcqRel)`, providing the synchronization that
/// closes the concurrent-commits race (see `docs/architecture/backend-server.md`
/// § Gap-healing backstop).
///
/// When the connection fails or stops replying, the task replaces it and wakes
/// the drain to read the rows whose notifications were lost.
#[allow(clippy::too_many_arguments)]
pub fn spawn_listener_task(
    mut listener: PgListener,
    listener_url: String,
    probe_idle: Duration,
    drain_notify: Arc<Notify>,
    min_pending_seq: Arc<AtomicI64>,
    drain_in_flight: Arc<AtomicBool>,
    cancel: CancellationToken,
    received_counter: Option<Arc<AtomicU64>>,
    metrics: Arc<PgMetrics>,
) -> JoinHandle<()> {
    // No task-lifetime wrapper here: `handle_listener_notification` is
    // `#[tracing::instrument(name = "listener.recv", …)]`, so each NOTIFY emits
    // its own root span on return. A long-lived `.instrument(span)` here would
    // never close (the SDK only exports on close), so the span would be lost
    // on SIGKILL/OOM. See `docs/architecture/metrics.md` § "Task-lifetime root
    // spans are an anti-pattern".
    tokio::spawn(async move {
        let receive = async {
            loop {
                match recv_or_probe(&mut listener, probe_idle).await {
                    Ok(notification) => handle_listener_notification(
                        notification,
                        drain_notify.as_ref(),
                        min_pending_seq.as_ref(),
                        drain_in_flight.as_ref(),
                        received_counter.as_deref(),
                        metrics.as_ref(),
                    ),
                    Err(e) => {
                        metrics.listener_recv_errors.add(1, &[]);
                        tracing::warn!(
                            error.message = %e,
                            "pg listener connection failed; reconnecting",
                        );

                        listener = reconnect_listener(&listener_url, &metrics).await;
                        tracing::info!("pg listener reconnected");

                        drain_notify.notify_one();
                    }
                }
            }
        };
        cancel.run_until_cancelled(receive).await;
    })
}

/// Per-NOTIFY handler — extracted from `spawn_listener_task` so a `listener.recv`
/// span attaches to a single function invocation rather than a `select!` arm.
#[tracing::instrument(
    name = "listener.recv",
    skip_all,
    fields(notify.payload.seq = tracing::field::Empty),
)]
fn handle_listener_notification(
    notification: PgNotification,
    drain_notify: &Notify,
    min_pending_seq: &AtomicI64,
    drain_in_flight: &AtomicBool,
    received_counter: Option<&AtomicU64>,
    metrics: &PgMetrics,
) {
    metrics.notify_received.add(1, &[]);
    if let Some(c) = received_counter {
        c.fetch_add(1, Ordering::Relaxed);
    }
    // Wake-coalesce observation: if a drain pass is in
    // flight when this NOTIFY arrived, count it. Tokio's
    // Notify still collapses the permits — this counter
    // reports arrival rate vs. drain pass rate.
    if drain_in_flight.load(Ordering::Acquire) {
        metrics.wake_coalesced.add(1, &[]);
    }
    match notification.payload().parse::<i64>() {
        Ok(seq) => {
            tracing::Span::current().record("notify.payload.seq", seq);
            // The observable `atc_pg_min_pending_seq` gauge reads this atomic
            // on every collection cycle (not reported when MAX, raw seq otherwise), so
            // no separate gauge update is needed here.
            min_pending_seq.fetch_min(seq, Ordering::Release);
        }
        Err(e) => {
            tracing::warn!(
                payload = notification.payload(),
                error.message = %e,
                "malformed NOTIFY payload (expected i64 seq)",
            );
        }
    }
    drain_notify.notify_one();
}

/// Spawn the drain task that fetches outbox rows on each notification, decodes
/// them, applies ring-buffer dedup, and broadcasts `CommittedEvent`s.
///
/// The drain task is the SOLE writer to `webhook_tx` in PG mode — the webhook
/// handler is silent. This eliminates the dual-broadcast bug that would
/// otherwise produce one event per webhook from the handler AND a second from
/// the drain.
///
/// Loop body:
/// 1. Wait for a NOTIFY or for [`DRAIN_POLL_INTERVAL`] to pass. Both run the
///    same pass.
/// 2. Swap `min_pending_seq` to `MAX` to capture the
///    gap-healing backstop, page through outbox rows from
///    `min(watermark, backstop - 1)` upward, decode payload, apply ring-buffer
///    dedup, broadcast on miss.
/// 3. On success: advance `watermark` and `broadcast_watermark`, refresh the
///    heartbeat, brief backoff before next iteration.
/// 4. On failure: re-register the captured backstop (otherwise a transient
///    query error would permanently lose the rescan signal) and DO NOT refresh
///    the heartbeat (so `/readyz` reflects sustained drain failure).
#[allow(clippy::too_many_arguments)]
pub fn spawn_drain_task(
    clock: Arc<dyn Clock>,
    pool: crate::TracedPool,
    initial_watermark: i64,
    startup_at: Instant,
    drain_notify: Arc<Notify>,
    min_pending_seq: Arc<AtomicI64>,
    last_drain_pass_at: Arc<AtomicI64>,
    broadcast_watermark: Arc<AtomicI64>,
    drain_in_flight: Arc<AtomicBool>,
    webhook_tx: broadcast::Sender<CommittedEvent>,
    cancel: CancellationToken,
    observed_passes: Option<Arc<AtomicU64>>,
    drain_started: Option<Arc<Notify>>,
    drain_delay: Option<Duration>,
    metrics: Arc<PgMetrics>,
) -> JoinHandle<()> {
    // No task-lifetime wrapper here: `drain_pass` is
    // `#[tracing::instrument(name = "drain.pass", …)]`, so each pass emits its
    // own root span on return; `drain.broadcast` stays nested under
    // `drain.pass` via the `broadcast_span.in_scope(...)` block below. See
    // `docs/architecture/metrics.md` § "Task-lifetime root spans are an
    // anti-pattern" for why a long-lived `.instrument(span)` here would never
    // export.
    tokio::spawn(async move {
        let shutdown_pool = pool.clone();
        let mut watermark: i64 = initial_watermark;
        let mut recent_ring: VecDeque<i64> = VecDeque::with_capacity(DEDUP_CAP);
        let mut recent_set: HashSet<i64> = HashSet::with_capacity(DEDUP_CAP);

        // Run an unconditional first pass so observed_passes/drain_started
        // fire once at startup. This preserves the test fixture invariant
        // (build_app waits for drain_started before accepting requests).
        let mut first_iter = true;
        // Startup readiness latency is observed exactly once per process,
        // after the first pass exits. See `atc_pg_drain_startup_seconds`.
        let mut startup_recorded = false;

        loop {
            if first_iter {
                first_iter = false;
            } else {
                tokio::select! {
                    () = cancel.cancelled() => break,
                    () = drain_notify.notified() => {}
                    () = tokio::time::sleep(DRAIN_POLL_INTERVAL) => {}
                }
            }

            // Capture the gap-healing backstop and reset the atomic. AcqRel
            // pairs with the listener's Release fetch_min so any registration
            // visible before this swap is observed here. The post-swap
            // sentinel (`i64::MAX`) makes the
            // `atc_pg_min_pending_seq` observable gauge's callback skip its observation so
            // dashboards distinguish "no pending NOTIFY below watermark"
            // from "pending NOTIFY at seq 0".
            let backstop = min_pending_seq.swap(i64::MAX, Ordering::AcqRel);
            let pass_start_floor = watermark.min(backstop.saturating_sub(1));

            // Wake-coalesce instrumentation bracket: the listener counts
            // NOTIFYs that arrive between the `store(true)` and `store(false)`
            // pair. The bracket is unconditional — if drain_pass panics,
            // Tokio terminates the task and the AtomicBool stays `true`,
            // operationally identical to "drain task is gone" so no scope
            // guard is required.
            drain_in_flight.store(true, Ordering::Release);
            let pass_start = Instant::now();
            let pass_ok = drain_pass(
                clock.as_ref(),
                &pool,
                pass_start_floor,
                &mut watermark,
                &mut recent_ring,
                &mut recent_set,
                &webhook_tx,
                drain_delay,
                &metrics,
            )
            .await;
            drain_in_flight.store(false, Ordering::Release);
            metrics
                .drain_pass_duration
                .record(pass_start.elapsed().as_secs_f64(), &[]);

            if !startup_recorded {
                metrics
                    .drain_startup
                    .record(startup_at.elapsed().as_secs_f64(), &[]);
                startup_recorded = true;
            }

            metrics.drain_passes.add(1, &[]);
            if let Some(c) = observed_passes.as_deref() {
                c.fetch_add(1, Ordering::Relaxed);
            }
            if let Some(ref s) = drain_started {
                s.notify_one();
            }

            if pass_ok {
                // Refresh heartbeat ONLY on success. A failed drain pass must
                // not advertise readiness — after 30 s of failures, /readyz
                // will go stale and traffic gets routed away.
                last_drain_pass_at.store(clock.now().timestamp_millis(), Ordering::Relaxed);
                // Publish the broadcast cursor. Read by `state_handler` as the
                // PG-mode `lastSeq` (commit-order cursor — see ADR 0003
                // implementation notes). Using `MAX(outbox.seq)` directly is unsafe:
                // BIGSERIAL is allocated pre-commit and can commit out of
                // order, which would let `MAX(seq)` advance past data that
                // hasn't materialised in a concurrent snapshot view.
                // The observable `atc_pg_broadcast_watermark` gauge reads
                // this atomic on every collection cycle; no separate
                // gauge `record` is needed.
                broadcast_watermark.store(watermark, Ordering::Release);
            } else {
                // Re-register the captured backstop so the next pass still has
                // the gap-healing floor. Without this, a transient query
                // failure between two NOTIFYs (one carrying the low seq) would
                // permanently lose the rescan signal: the swap zeroed the
                // atomic and the failed pass never delivered the floor to the
                // SELECT. The observable `atc_pg_min_pending_seq` gauge
                // reads the atomic on its next collection so dashboards
                // see the re-registered backstop without a separate
                // mirror call.
                if backstop != i64::MAX {
                    min_pending_seq.fetch_min(backstop, Ordering::Release);
                }
                // Retry after the backoff below instead of waiting for the next
                // poll or NOTIFY.
                drain_notify.notify_one();
                // Brief backoff before retry. Don't refresh heartbeat — that's
                // the entire point of this branch.
                tokio::select! {
                    () = cancel.cancelled() => break,
                    () = tokio::time::sleep(Duration::from_secs(1)) => {}
                }
            }
        }

        // Drain task is exiting. Record one shutdown observation: outbox rows
        // committed past this replica's local watermark. Validates the issue
        // #60 / #80 assumption that the outbox is unlikely to grow beyond a
        // single drain pass (DRAIN_BATCH_SIZE = 500) by the time shutdown
        // fires. Bounded by SHUTDOWN_REMAINING_QUERY_TIMEOUT so a hung DB
        // cannot stall process exit; on timeout or query error we log and
        // skip the observation rather than recording 0 (which would silently
        // mask the problem).
        record_shutdown_remaining(&shutdown_pool, watermark, &metrics).await;
    })
}

/// Query and record the outbox lag remaining at drain task exit.
///
/// Runs `SELECT COUNT(*) FROM outbox WHERE seq > $watermark` against the
/// drain task's own pool with a bounded timeout, observing the result into
/// `atc_pg_drain_shutdown_remaining_rows`. The observation captures rows
/// committed past `watermark` *at drain task exit time*, which is later than
/// signal arrival — the webhook handler keeps writing until axum's graceful
/// shutdown drains in-flight requests, so the count includes anything
/// committed during that window.
async fn record_shutdown_remaining(pool: &crate::TracedPool, watermark: i64, metrics: &PgMetrics) {
    let query = sqlx::query_scalar!(
        r#"SELECT COUNT(*) AS "count!: i64" FROM outbox WHERE seq > $1"#,
        watermark,
    )
    .fetch_one(pool);

    match tokio::time::timeout(SHUTDOWN_REMAINING_QUERY_TIMEOUT, query).await {
        Ok(Ok(remaining)) => {
            #[allow(clippy::cast_precision_loss)]
            metrics
                .drain_shutdown_remaining_rows
                .record(remaining as f64, &[]);
        }
        Ok(Err(e)) => {
            tracing::warn!(
                error.message = %e,
                watermark,
                "drain shutdown remaining-rows query failed; skipping observation",
            );
        }
        Err(_elapsed) => {
            tracing::warn!(
                watermark,
                timeout_ms = SHUTDOWN_REMAINING_QUERY_TIMEOUT.as_millis() as u64,
                "drain shutdown remaining-rows query timed out; skipping observation",
            );
        }
    }
}

/// Page through outbox rows from `pass_start_floor` upward, decoding payload,
/// applying ring-buffer dedup, broadcasting `CommittedEvent` on miss.
///
/// On success advances `watermark` to the highest seq seen (or leaves it
/// unchanged if no rows were fetched). Returns `false` on any query error.
///
/// `page_cursor` is local to this function and tracks the highest seq seen so
/// far in the current pass; pagination uses `page_cursor` (not `watermark`) so
/// a backstop-lowered rescan does not skip rows when the floor is below the
/// pre-existing watermark.
#[allow(clippy::too_many_arguments)]
#[tracing::instrument(
    name = "drain.pass",
    skip_all,
    fields(
        pass.start_floor = pass_start_floor,
        pass.rows_fetched = tracing::field::Empty,
        pass.batches = tracing::field::Empty,
    ),
)]
async fn drain_pass(
    clock: &dyn Clock,
    pool: &crate::TracedPool,
    pass_start_floor: i64,
    watermark: &mut i64,
    recent_ring: &mut VecDeque<i64>,
    recent_set: &mut HashSet<i64>,
    webhook_tx: &broadcast::Sender<CommittedEvent>,
    drain_delay: Option<Duration>,
    metrics: &PgMetrics,
) -> bool {
    if let Some(d) = drain_delay {
        tokio::time::sleep(d).await;
    }
    let mut page_cursor: i64 = pass_start_floor;
    let mut max_seq_seen: Option<i64> = None;
    let mut total_rows_fetched: usize = 0;
    let mut batches: u64 = 0;

    loop {
        let rows = sqlx::query!(
            "SELECT seq, kind, payload, inserted_at, traceparent FROM outbox \
             WHERE seq > $1 ORDER BY seq LIMIT $2",
            page_cursor,
            DRAIN_BATCH_SIZE,
        )
        .fetch_all(pool)
        .await;

        let rows = match rows {
            Ok(r) => r,
            Err(e) => {
                tracing::warn!(error.message = %e, "drain_pass query failed");
                return false;
            }
        };

        if rows.is_empty() {
            break;
        }

        let fetched = rows.len();
        total_rows_fetched = total_rows_fetched.saturating_add(fetched);
        batches = batches.saturating_add(1);
        for row in &rows {
            // Advance pagination state at the top of the loop so a `continue`
            // on decode/discriminator failures still moves the page cursor.
            // Otherwise a single bad row would cause `SELECT > page_cursor` to
            // re-fetch the same batch forever — the in-memory dedup ring would
            // suppress duplicate broadcasts but the DB query would loop until
            // the channel buffer fills or the test times out.
            page_cursor = row.seq;
            max_seq_seen = Some(max_seq_seen.unwrap_or(row.seq).max(row.seq));

            let event: WebhookEvent = match row.kind.as_str() {
                "run" => match serde_json::from_value(row.payload.clone()) {
                    Ok(env) => WebhookEvent::Run(env),
                    Err(e) => {
                        tracing::error!(
                            seq = row.seq,
                            error.message = %e,
                            "failed to decode run outbox payload",
                        );
                        continue;
                    }
                },
                "job" => match serde_json::from_value(row.payload.clone()) {
                    Ok(env) => WebhookEvent::Job(env),
                    Err(e) => {
                        tracing::error!(
                            seq = row.seq,
                            error.message = %e,
                            "failed to decode job outbox payload",
                        );
                        continue;
                    }
                },
                other => {
                    metrics.drain_unknown_kind.add(1, &[]);
                    tracing::warn!(seq = row.seq, kind = %other, "unknown outbox kind discriminator");
                    continue;
                }
            };

            if recent_set.contains(&row.seq) {
                metrics.drain_duplicate_skipped.add(1, &[]);
            } else {
                // Event age at broadcast: now() - inserted_at, recorded once
                // per broadcast row. The metric over-reports by the writer's
                // transaction duration because `inserted_at DEFAULT now()`
                // evaluates `transaction_timestamp()` (transaction start),
                // not commit. See `metrics.md` § Operational metrics.
                #[allow(clippy::cast_precision_loss)]
                let lag_seconds = (clock.now() - row.inserted_at)
                    .num_microseconds()
                    .unwrap_or(0) as f64
                    / 1_000_000.0;
                #[allow(clippy::cast_possible_truncation)]
                let outbox_lag_ms: i64 = (lag_seconds * 1_000.0) as i64;
                let broadcast_span = info_span!(
                    "drain.broadcast",
                    seq = row.seq,
                    kind = row.kind.as_str(),
                    outbox_lag_ms,
                );
                // Attach an OTel span link back to the originating
                // `webhook.handler` trace (when the traceparent was captured
                // at INSERT time and the SDK is enabled). Drain stays a
                // per-tick root by design — this is a Link, not a parent
                // relationship. See `docs/architecture/metrics.md` § "Outbox
                // causal-trace chain".
                crate::traceparent::attach_link(&broadcast_span, row.traceparent.as_deref());
                broadcast_span.in_scope(|| {
                    // BIGSERIAL is positive; u64 always fits.
                    let seq_u64 = u64::try_from(row.seq).unwrap_or_else(|_| {
                        tracing::error!(seq = row.seq, "negative outbox seq encountered");
                        0
                    });
                    let _ = webhook_tx.send(CommittedEvent {
                        seq: seq_u64,
                        event,
                    });

                    metrics.outbox_lag.record(lag_seconds, &[]);
                });

                recent_ring.push_back(row.seq);
                recent_set.insert(row.seq);
                if recent_ring.len() > DEDUP_CAP
                    && let Some(evicted) = recent_ring.pop_front()
                {
                    recent_set.remove(&evicted);
                }
            }
        }
        metrics.drain_rows.add(fetched as u64, &[]);

        if fetched < DRAIN_BATCH_SIZE as usize {
            break;
        }
    }

    let pass_span = tracing::Span::current();
    pass_span.record("pass.rows_fetched", total_rows_fetched);
    pass_span.record("pass.batches", batches);

    if let Some(seen) = max_seq_seen {
        *watermark = (*watermark).max(seen);
    }
    true
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn notify_channel_name_is_atc_outbox() {
        assert_eq!(NOTIFY_CHANNEL, "atc_outbox");
    }

    #[tokio::test]
    async fn connect_listener_fails_on_bad_url() {
        // sqlx's default connect_timeout is 30s; a 2s tokio timeout keeps this
        // unit test fast. Either branch — Err returned, or timeout fired —
        // satisfies the assertion that the bad URL did not produce a listener.
        let result = tokio::time::timeout(
            std::time::Duration::from_secs(2),
            connect_listener("postgres://nope:nope@127.0.0.1:1/x"),
        )
        .await;
        if let Ok(Ok(_)) = result {
            panic!("expected connect_listener to fail on bad URL");
        }
    }
}
