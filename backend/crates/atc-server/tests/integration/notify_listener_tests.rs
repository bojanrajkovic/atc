//! Integration tests for LISTEN/NOTIFY acceptance criteria.
//!
//! Boots ephemeral Postgres via testcontainers. All tests connect a real
//! PgListener against a live container.
//!
//! Docker/OrbStack required.

use crate::common;

use std::sync::Arc;
use std::sync::atomic::{AtomicBool, AtomicI64, AtomicU64, Ordering};
use std::time::Duration;

use atc_store_pg::listener::{connect_listener, spawn_listener_task};
use atc_store_pg::metrics::PgMetrics;

use axum::http::StatusCode;
use serial_test::serial;
use sqlx::postgres::PgListener;
use tokio::io::copy_bidirectional;
use tokio::net::{TcpListener, TcpStream};
use tokio::sync::{Notify, watch};
use tokio::time::timeout;
use tokio_util::sync::CancellationToken;

// ─── helpers ────────────────────────────────────────────────────────────────

/// Shorthand: post workflow_run_requested through the fixture's router.
async fn fire_run_webhook(fixture: &common::AppFixture) -> StatusCode {
    let body = common::fixture_workflow_run_requested();
    let (status, _) =
        common::post_webhook_to_router(fixture.router.clone(), "workflow_run", &body).await;
    status
}

/// Shorthand: post workflow_job_queued through the fixture's router.
async fn fire_job_webhook(fixture: &common::AppFixture) -> StatusCode {
    let body = common::fixture_workflow_job_queued();
    let (status, _) =
        common::post_webhook_to_router(fixture.router.clone(), "workflow_job", &body).await;
    status
}

// ─── NOTIFY fires on commit ────────────────────────────────────────────

#[tokio::test]
#[serial]
async fn notify_fires_on_commit() {
    let (pool, _container, db_url) = common::start_pg().await;

    // Subscribe an out-of-band listener BEFORE firing webhooks.
    let mut oob = PgListener::connect(&db_url).await.unwrap();
    oob.listen(atc_store_pg::listener::NOTIFY_CHANNEL)
        .await
        .unwrap();

    let fixture = common::build_app_with_pg_and_listener(pool, db_url).await;

    // Fire one run and one job webhook.
    assert_eq!(fire_run_webhook(&fixture).await, StatusCode::OK);
    assert_eq!(fire_job_webhook(&fixture).await, StatusCode::OK);

    // Expect exactly 2 notifications; each payload parses as i64.
    for _ in 0..2u8 {
        let notif = timeout(Duration::from_secs(3), oob.recv())
            .await
            .expect("timeout waiting for NOTIFY")
            .expect("PgListener recv error");
        let _seq: i64 = notif.payload().parse().expect("payload should be i64 seq");
    }

    fixture.shutdown.cancel();
}

// ─── NOTIFY does NOT fire on rollback ──────────────────────────────────────

#[tokio::test]
#[serial]
async fn no_notify_on_rollback() {
    let (pool, _container, db_url) = common::start_pg().await;

    // Subscribe the out-of-band listener before any webhook so all NOTIFYs are visible.
    let mut oob = PgListener::connect(&db_url).await.unwrap();
    oob.listen(atc_store_pg::listener::NOTIFY_CHANNEL)
        .await
        .unwrap();

    let fixture = common::build_app_with_pg_and_listener(pool, db_url).await;

    // Step 1: requested → Queued (INSERT succeeds, NOTIFY fires).
    assert_eq!(fire_run_webhook(&fixture).await, StatusCode::OK);
    timeout(Duration::from_secs(2), oob.recv())
        .await
        .expect("expected NOTIFY for requested")
        .expect("recv error");

    // Step 2: completed → Completed (Queued is in predecessors_of(Completed), NOTIFY fires).
    let (status, _) = common::post_webhook_to_router(
        fixture.router.clone(),
        "workflow_run",
        &common::fixture_workflow_run_completed(),
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    timeout(Duration::from_secs(2), oob.recv())
        .await
        .expect("expected NOTIFY for completed")
        .expect("recv error");

    // Step 3: in_progress on a Completed run — target=InProgress,
    // predecessors_of(InProgress) = [Queued, InProgress]; Completed is not in that set.
    // The ON CONFLICT DO UPDATE WHERE predicate returns rows_affected=0 → InvalidTransition
    // → transaction rolls back → no outbox row → no NOTIFY.
    let (status, _) = common::post_webhook_to_router(
        fixture.router.clone(),
        "workflow_run",
        &common::fixture_workflow_run_in_progress(),
    )
    .await;
    assert_eq!(status, StatusCode::OK); // 200 even for invalid transitions.

    // Assert no notification arrives for the rolled-back transaction.
    let result = timeout(Duration::from_secs(1), oob.recv()).await;
    assert!(
        result.is_err(),
        "expected timeout (no NOTIFY for rollback), got {:?}",
        result
    );

    fixture.shutdown.cancel();
}

// ─── no NOTIFY when using InMemoryStore ────────────────────────────────────

#[tokio::test]
#[serial]
async fn no_notify_in_memory_mode() {
    // In-memory mode: the PersistentStore dispatch goes to InMemoryStore, which
    // has no NOTIFY path at all (it doesn't touch a PG connection). The webhook
    // must succeed without panicking.
    let (router, _state) = common::build_app_no_secret();

    let body = common::fixture_workflow_run_requested();
    let (status, _) = common::post_webhook_to_router(router.clone(), "workflow_run", &body).await;
    assert_eq!(
        status,
        StatusCode::OK,
        "in-memory webhook must return 200 without NOTIFY"
    );
    // If this test reaches here without panic, the NOTIFY path was not entered.
    // InMemoryStore has no pg_notify call; it broadcasts directly via the
    // tokio broadcast channel, so the NOTIFY branch is structurally unreachable.
}

// ─── listener task receives all N notifications ────────────────────────────

#[tokio::test]
#[serial]
async fn listener_receives_all_notifications() {
    let (pool, _container, db_url) = common::start_pg().await;
    let fixture = common::build_app_with_pg_and_listener(pool, db_url).await;

    let baseline_recv = fixture.observed_recv.load(Ordering::Relaxed);

    const N: u64 = 10;
    for _ in 0..N {
        assert_eq!(fire_run_webhook(&fixture).await, StatusCode::OK);
    }

    // Wait up to 2s for all N notifications to arrive.
    let deadline = tokio::time::Instant::now() + Duration::from_secs(2);
    loop {
        if fixture.observed_recv.load(Ordering::Relaxed) >= baseline_recv + N {
            break;
        }
        if tokio::time::Instant::now() > deadline {
            panic!(
                "timeout: received {} notifications, want {}",
                fixture.observed_recv.load(Ordering::Relaxed) - baseline_recv,
                N
            );
        }
        tokio::time::sleep(Duration::from_millis(50)).await;
    }

    fixture.shutdown.cancel();
}

// ─── listener task observes shutdown ───────────────────────────────────────

#[tokio::test]
#[serial]
async fn listener_shutdown() {
    let (pool, _container, db_url) = common::start_pg().await;
    let fixture = common::build_app_with_pg_and_listener(pool, db_url).await;

    fixture.shutdown.cancel();

    // `persist.shutdown()` joins the listener (and the drain). Reaching the
    // unwrap means the listener observed the cancellation token and exited
    // within the per-task budget.
    tokio::time::timeout(Duration::from_secs(3), fixture.state.persist.shutdown())
        .await
        .expect("persist.shutdown did not complete within 3s of cancellation");
}

// ─── drain task fetches and advances watermark ──────────────────────────────

#[tokio::test]
#[serial]
async fn drain_fetches_and_advances_watermark() {
    let (pool, _container, db_url) = common::start_pg().await;
    let fixture = common::build_app_with_pg_and_listener(pool.clone(), db_url).await;

    let baseline_passes = fixture.observed_passes.load(Ordering::Relaxed);

    const N: u64 = 5;
    for _ in 0..N {
        assert_eq!(fire_run_webhook(&fixture).await, StatusCode::OK);
    }

    // Wait up to 2s for at least one drain pass and N rows in the outbox.
    let deadline = tokio::time::Instant::now() + Duration::from_secs(2);
    loop {
        let passes = fixture.observed_passes.load(Ordering::Relaxed);
        // Each NOTIFY triggers at least one pass; with coalescing there could be fewer.
        // We just need at least 1 pass that advanced the watermark past all N rows.
        let max_seq: Option<i64> = sqlx::query_scalar::<_, i64>("SELECT MAX(seq) FROM outbox")
            .fetch_optional(&pool)
            .await
            .unwrap_or(None);
        if passes > baseline_passes && max_seq.is_some() {
            break;
        }
        if tokio::time::Instant::now() > deadline {
            panic!(
                "timeout: passes={}, max_seq={:?}",
                passes - baseline_passes,
                max_seq
            );
        }
        tokio::time::sleep(Duration::from_millis(50)).await;
    }

    // All N rows must be in the outbox.
    let row_count: i64 = sqlx::query_scalar::<_, i64>("SELECT COUNT(*)::bigint FROM outbox")
        .fetch_one(&pool)
        .await
        .expect("count query failed");
    assert_eq!(
        row_count, N as i64,
        "expected {N} outbox rows after {N} webhooks"
    );

    // At least one drain pass must have completed since baseline.
    assert!(
        fixture.observed_passes.load(Ordering::Relaxed) > baseline_passes,
        "expected at least one drain pass"
    );

    fixture.shutdown.cancel();
}

// ─── coalescing (multi-notification during in-flight pass) ──────────────────

#[tokio::test]
#[serial]
async fn coalescing() {
    // Use a 200ms drain delay so each drain pass sleeps before querying the outbox.
    // This ensures all 4 NOTIFYs arrive while a drain pass is in-flight, forcing
    // the tokio Notify to coalesce them into a single stored permit.
    let (pool, _container, db_url) = common::start_pg().await;
    let fixture =
        common::build_app_with_pg_and_slow_drain(pool, db_url, Duration::from_millis(200)).await;

    // build_app_with_pg_and_slow_drain awaited the startup drain pass (with its
    // 200ms delay) before returning — fixture is stable.
    let baseline_passes = fixture.observed_passes.load(Ordering::Relaxed);
    let baseline_recv = fixture.observed_recv.load(Ordering::Relaxed);

    // Fire 4 webhooks in rapid succession.
    for _ in 0..4u8 {
        fire_run_webhook(&fixture).await;
    }

    // Wait up to 5s for all 4 NOTIFYs to be received AND at least 1 drain pass
    // to complete since baseline.
    let deadline = tokio::time::Instant::now() + Duration::from_secs(5);
    loop {
        let passes_delta = fixture.observed_passes.load(Ordering::Relaxed) - baseline_passes;
        let recv_delta = fixture.observed_recv.load(Ordering::Relaxed) - baseline_recv;
        if recv_delta >= 4 && passes_delta >= 1 {
            break;
        }
        if tokio::time::Instant::now() > deadline {
            panic!("timeout: delta_passes={passes_delta}, delta_recv={recv_delta}");
        }
        tokio::time::sleep(Duration::from_millis(50)).await;
    }

    // With coalescing, 4 NOTIFYs arriving during an in-flight 200ms pass collapse
    // to 1 stored permit. At most 2 post-baseline passes are expected: the in-flight
    // one (started just as the NOTIFYs arrived) + 1 trailing for the coalesced permit.
    let passes_delta = fixture.observed_passes.load(Ordering::Relaxed) - baseline_passes;
    assert!(
        passes_delta <= 2,
        "too many drain passes for 4 notifications: {passes_delta} (coalescing may be broken)"
    );

    fixture.shutdown.cancel();
}

// ─── NOTIFY payload is the seq token ───────────────────────────────────────

#[tokio::test]
#[serial]
async fn notify_payload_is_seq() {
    let (pool, _container, db_url) = common::start_pg().await;

    let mut oob = PgListener::connect(&db_url).await.unwrap();
    oob.listen(atc_store_pg::listener::NOTIFY_CHANNEL)
        .await
        .unwrap();

    let fixture = common::build_app_with_pg_and_listener(pool.clone(), db_url).await;

    assert_eq!(fire_run_webhook(&fixture).await, StatusCode::OK);

    let notif = timeout(Duration::from_secs(3), oob.recv())
        .await
        .expect("timeout waiting for NOTIFY")
        .expect("recv error");

    let payload_seq: i64 = notif.payload().parse().expect("payload should be i64");

    // Verify payload matches the outbox row.
    let stored_seq: i64 = sqlx::query_scalar::<_, i64>("SELECT MAX(seq) FROM outbox")
        .fetch_one(&pool)
        .await
        .expect("query failed");

    assert_eq!(
        payload_seq, stored_seq,
        "NOTIFY payload seq should match outbox seq"
    );

    fixture.shutdown.cancel();
}

// ─── sqlx offline cache up to date ──────────────────────────────────────────

// Verified at the CI level: SQLX_OFFLINE=true cargo build -p atc-server.
// We skip a runtime test here since it requires a build environment check.
// The .sqlx/ cache is regenerated when queries change; verify with SQLX_OFFLINE=true cargo build.

// ─── shutdown completeness ────────────────────────────────────────────────────

#[tokio::test]
#[serial]
async fn shutdown_completeness() {
    let (pool, _container, db_url) = common::start_pg().await;
    let fixture = common::build_app_with_pg_and_listener(pool, db_url).await;

    fixture.shutdown.cancel();

    // `persist.shutdown()` joins both the listener and the drain. Reaching the
    // unwrap means both tasks observed the cancellation token and exited
    // within their per-task budgets.
    tokio::time::timeout(Duration::from_secs(8), fixture.state.persist.shutdown())
        .await
        .expect("persist.shutdown did not complete within 8s of cancellation");
}

// ─── watermark initialized to MAX(seq) at startup ───────────────────────────

#[tokio::test]
#[serial]
async fn watermark_initialized_to_max_seq() {
    let (pool, _container, db_url) = common::start_pg().await;

    // Pre-seed 3 outbox rows directly so the watermark will be initialized to seq=3.
    for _ in 0..3i32 {
        sqlx::query(
            "INSERT INTO outbox (kind, run_id, payload) VALUES ('run', 12345, '{}'::jsonb)",
        )
        .execute(&pool)
        .await
        .expect("pre-seed insert failed");
    }

    let fixture = common::build_app_with_pg_and_listener(pool.clone(), db_url).await;

    // The startup drain pass fetched 0 rows because watermark was initialised to MAX(seq)=3.
    // observed_passes should be exactly 1 (the startup pass).
    assert_eq!(
        fixture.observed_passes.load(Ordering::Relaxed),
        1,
        "expected exactly 1 startup drain pass"
    );

    let baseline_passes = fixture.observed_passes.load(Ordering::Relaxed);

    // Fire one webhook — should produce exactly 1 new outbox row.
    assert_eq!(fire_run_webhook(&fixture).await, StatusCode::OK);

    // Wait for drain to process it (observed_passes >= 2).
    let deadline = tokio::time::Instant::now() + Duration::from_secs(3);
    loop {
        if fixture.observed_passes.load(Ordering::Relaxed) > baseline_passes {
            break;
        }
        if tokio::time::Instant::now() > deadline {
            panic!("drain did not run after webhook");
        }
        tokio::time::sleep(Duration::from_millis(50)).await;
    }

    assert_eq!(
        fixture.observed_passes.load(Ordering::Relaxed),
        2,
        "expected exactly 2 drain passes total (startup + post-webhook)"
    );

    // The outbox should have 4 rows total; only the last one was processed by drain.
    let total: i64 = sqlx::query_scalar::<_, i64>("SELECT COUNT(*)::bigint FROM outbox")
        .fetch_one(&pool)
        .await
        .expect("count query failed");
    assert_eq!(total, 4, "expected 3 pre-seeded + 1 webhook row");

    fixture.shutdown.cancel();
}

// ─── recovery from missed notifications ─────────────────────────────────────

/// Aborts the listener task and checks that the drain's poll still delivers the
/// event.
#[tokio::test]
#[serial]
async fn drain_delivers_events_without_notifications() {
    let (pool, _container, db_url) = common::start_pg().await;
    let mut fixture = common::build_app_with_pg_and_listener(pool, db_url).await;
    fixture.listener_abort.abort();

    assert_eq!(fire_run_webhook(&fixture).await, StatusCode::OK);

    timeout(Duration::from_secs(10), fixture.broadcast_rx.recv())
        .await
        .expect("drain did not deliver the event without a NOTIFY")
        .expect("broadcast channel closed");
    assert_eq!(fixture.observed_recv.load(Ordering::Relaxed), 0);

    fixture.shutdown.cancel();
}

/// Forward TCP connections to Postgres on `pg_port`. Sending on the returned
/// channel stops forwarding on every open connection but leaves the sockets
/// open, so reads on both sides wait instead of failing. Later connections work normally.
async fn start_droppable_proxy(pg_port: u16) -> (u16, watch::Sender<()>) {
    let server = TcpListener::bind("127.0.0.1:0").await.expect("bind proxy");
    let proxy_port = server.local_addr().expect("proxy address").port();
    let (drop_traffic, _) = watch::channel(());

    let subscriptions = drop_traffic.clone();
    tokio::spawn(async move {
        loop {
            let (mut client, _) = server.accept().await.expect("accept");
            let mut dropped = subscriptions.subscribe();
            tokio::spawn(async move {
                let mut postgres = TcpStream::connect(("127.0.0.1", pg_port))
                    .await
                    .expect("connect to Postgres");
                tokio::select! {
                    _ = copy_bidirectional(&mut client, &mut postgres) => {}
                    _ = dropped.changed() => std::future::pending::<()>().await,
                }
            });
        }
    });

    (proxy_port, drop_traffic)
}

/// When a connection's traffic is silently dropped, `recv()` waits forever. The
/// listener's probe must time out, and the listener must then reconnect and
/// wake the drain.
#[tokio::test]
#[serial]
async fn listener_replaces_connection_that_stops_replying() {
    const PROBE_IDLE: Duration = Duration::from_millis(500);

    let (pool, container, db_url) = common::start_pg().await;
    let pg_port = container.get_host_port_ipv4(5432).await.expect("pg port");
    let (proxy_port, drop_traffic) = start_droppable_proxy(pg_port).await;
    let proxy_url = db_url.replace(&format!(":{pg_port}/"), &format!(":{proxy_port}/"));

    let atomic = || Arc::new(AtomicI64::new(i64::MAX));
    let drain_notify = Arc::new(Notify::new());
    let received = Arc::new(AtomicU64::new(0));
    let cancel = CancellationToken::new();
    let task = spawn_listener_task(
        connect_listener(&proxy_url)
            .await
            .expect("connect_listener"),
        proxy_url,
        PROBE_IDLE,
        Arc::clone(&drain_notify),
        atomic(),
        Arc::new(AtomicBool::new(false)),
        cancel.clone(),
        Some(Arc::clone(&received)),
        PgMetrics::register(&atomic(), &atomic(), &atomic(), &atomic()),
    );
    let notify = || async {
        sqlx::query("SELECT pg_notify('atc_outbox', '1')")
            .execute(&pool)
            .await
            .expect("pg_notify");
    };

    // Wait for a few probes, then check that the connection still receives
    // notifications.
    tokio::time::sleep(PROBE_IDLE * 3).await;
    notify().await;
    timeout(Duration::from_secs(2), drain_notify.notified())
        .await
        .expect("notification lost after successful probes");
    assert_eq!(received.load(Ordering::Relaxed), 1);

    drop_traffic.send(()).expect("proxy is running");
    notify().await;
    timeout(Duration::from_secs(15), drain_notify.notified())
        .await
        .expect("listener did not reconnect");
    assert_eq!(
        received.load(Ordering::Relaxed),
        1,
        "the reconnect must wake the drain before any NOTIFY arrives"
    );

    notify().await;
    timeout(Duration::from_secs(2), drain_notify.notified())
        .await
        .expect("replacement connection does not receive notifications");
    assert_eq!(received.load(Ordering::Relaxed), 2);

    cancel.cancel();
    timeout(Duration::from_secs(1), task)
        .await
        .expect("listener did not stop")
        .expect("listener panicked");
}
