//! Integration tests for the PG staleness sweep (issue #439 / ADR-0013).
//!
//! Covers force-completion of stale jobs and runs, the non-terminal-jobs
//! shield on runs, the row-lock re-check against a real completion, and
//! multi-replica `SKIP LOCKED` dedup.
//!
//! Docker/OrbStack required (each test starts an ephemeral Postgres DB
//! through the shared test container).

use crate::common;

use std::sync::Arc;
use std::time::Duration;

use atc_core::clock::TestClock;
use atc_core::event::{JobEvent, JobEventEnvelope, RunEvent, RunEventEnvelope};
use atc_core::types::{JobId, RunId};
use atc_core::{JobConclusion, RunConclusion, fixed_test_timestamp};
use atc_persist::PersistentStore;
use opentelemetry::KeyValue;
use serial_test::serial;
use sqlx::Row;
use tokio::time::timeout;
use tokio_util::sync::CancellationToken;

const THRESHOLD: Duration = Duration::from_secs(48 * 60 * 60);

fn notify_attrs(kind: &'static str) -> Vec<KeyValue> {
    vec![KeyValue::new("kind", kind)]
}

fn job_envelope(job_id: i64, run_id: i64) -> JobEventEnvelope {
    JobEventEnvelope {
        started_at: None,
        completed_at: None,
        ..common::make_job_envelope(
            JobId(job_id),
            RunId(run_id),
            JobEvent::Queued {
                labels: vec!["ubuntu-latest".to_string()],
                steps: vec![],
            },
        )
    }
}

fn run_envelope(run_id: i64, updated_at: chrono::DateTime<chrono::Utc>) -> RunEventEnvelope {
    RunEventEnvelope {
        updated_at,
        completed_at: None,
        ..common::make_run_envelope(RunId(run_id), RunEvent::Requested)
    }
}

/// A `Queued` job whose last activity predates the threshold is
/// force-completed with conclusion `Stale`, through the normal outbox/NOTIFY
/// path — a subscriber observes the broadcast.
#[tokio::test]
#[serial]
async fn stale_job_is_force_completed_and_broadcast() {
    let (pool, _container, db_url) = common::start_pg().await;
    let now = fixed_test_timestamp();
    let clock = Arc::new(TestClock::new(now));
    let shutdown = CancellationToken::new();
    let store = common::start_pg_store_for_test_with_clock_and_staleness(
        clock.clone(),
        pool.clone(),
        &db_url,
        shutdown.clone(),
        THRESHOLD,
    )
    .await;

    let run_id = 9_500_001;
    let job_id = 9_500_002;
    // The run's `updated_at` equals the sweep time, so only the job is stale.
    store
        .apply_run_event(run_envelope(run_id, now + chrono::Duration::hours(72)))
        .await
        .expect("seed run");
    store
        .apply_job_event(job_envelope(job_id, run_id))
        .await
        .expect("seed stale job");

    clock.advance(chrono::Duration::hours(72));
    let mut rx = store.subscribe();
    let (jobs_swept, runs_swept) = store
        .staleness_sweep_once()
        .await
        .expect("staleness_sweep_once");
    assert_eq!(jobs_swept, 1, "the one stale job should be swept");
    assert_eq!(runs_swept, 0, "the run's own updated_at is fresh");

    let row = sqlx::query("SELECT status, conclusion FROM jobs WHERE id = $1")
        .bind(job_id)
        .fetch_one(&pool)
        .await
        .expect("query job");
    let status: String = row.get("status");
    let conclusion: Option<String> = row.get("conclusion");
    assert_eq!(status, "Completed");
    assert_eq!(conclusion.as_deref(), Some("Stale"));

    // The write path returns as soon as its transaction commits — broadcast
    // to subscribers happens later, asynchronously, via the LISTEN/NOTIFY
    // drain task. `subscribe()` above can race that drain: the seed run/job
    // events committed before it may still be in flight, so a single
    // `rx.recv()` isn't guaranteed to be the sweep's synthetic completion.
    // Drain until we see the swept job's own `Stale` completion rather than
    // trusting the first event to arrive.
    let event = timeout(Duration::from_secs(5), async {
        loop {
            let event = rx.recv().await.expect("broadcast channel closed");
            if let atc_github::WebhookEvent::Job(env) = &event.event
                && env.job_id == JobId(job_id)
                && matches!(
                    env.action,
                    JobEvent::Completed {
                        conclusion: JobConclusion::Stale,
                        ..
                    }
                )
            {
                return event;
            }
        }
    })
    .await
    .expect("swept job's broadcast did not arrive within 5s");
    assert!(event.seq >= 1);
    // Issue #475: the synthesized completion must carry the run's real
    // `repo_id`, not the hardcoded `None` a naive synthesis would use — this
    // is what the WS per-connection filter (`ctx.can_see`) checks directly
    // against, so a `None` here drops the broadcast for every authenticated
    // session even though the row's repo is known.
    assert_eq!(
        event.event.repo_id(),
        Some(atc_core::types::RepoId(999_999_999))
    );

    shutdown.cancel();
    timeout(Duration::from_secs(8), store.shutdown())
        .await
        .expect("shutdown");
}

/// A stale-swept job's synthetic NOTIFY is counted by
/// `atc_pg_notify_emitted_total{kind="job"}` — the same counter
/// `PgStore::apply_job_event` increments after a real webhook commit. The
/// listener/drain process this row's outbox entry regardless of who wrote
/// it, so the emitted counter must count it too, or emitted/received parity
/// dashboards under-report.
#[tokio::test]
#[serial]
async fn stale_job_sweep_increments_notify_emitted_metric() {
    common::ensure_recorder_installed();
    common::reset_metrics();

    let (pool, _container, db_url) = common::start_pg().await;
    let now = fixed_test_timestamp();
    let clock = Arc::new(TestClock::new(now));
    let shutdown = CancellationToken::new();
    let store = common::start_pg_store_for_test_with_clock_and_staleness(
        clock.clone(),
        pool.clone(),
        &db_url,
        shutdown.clone(),
        THRESHOLD,
    )
    .await;

    let run_id = 9_500_801;
    let job_id = 9_500_802;
    store
        .apply_run_event(run_envelope(run_id, now))
        .await
        .expect("seed run");
    store
        .apply_job_event(job_envelope(job_id, run_id))
        .await
        .expect("seed stale job");

    // Seeding the run/job above already incremented notify_emitted{run,job}
    // via the normal apply_*_event path (same as a real webhook) — reset
    // here so the snapshot below isolates the sweep's own contribution.
    common::reset_metrics();

    clock.advance(chrono::Duration::hours(72));

    let (jobs_swept, _) = store
        .staleness_sweep_once()
        .await
        .expect("staleness_sweep_once");
    assert_eq!(jobs_swept, 1);

    let snapshot = common::snapshot_metrics();
    assert_eq!(
        common::counter_value(
            &snapshot,
            "atc_pg_notify_emitted_total",
            &notify_attrs("job")
        ),
        1,
        "atc_pg_notify_emitted_total{{kind=job}} must increment for a stale-swept job",
    );

    shutdown.cancel();
    timeout(Duration::from_secs(8), store.shutdown())
        .await
        .expect("shutdown");
}

/// A non-terminal run with zero jobs and `updated_at` past the threshold is
/// force-completed with conclusion `Stale`.
#[tokio::test]
#[serial]
async fn stale_run_with_no_jobs_is_force_completed() {
    let (pool, _container, db_url) = common::start_pg().await;
    let now = fixed_test_timestamp();
    let clock = Arc::new(TestClock::new(now));
    let shutdown = CancellationToken::new();
    let store = common::start_pg_store_for_test_with_clock_and_staleness(
        clock.clone(),
        pool.clone(),
        &db_url,
        shutdown.clone(),
        THRESHOLD,
    )
    .await;

    let run_id = 9_500_101;
    store
        .apply_run_event(run_envelope(run_id, now - chrono::Duration::hours(72)))
        .await
        .expect("seed stale run");

    let mut rx = store.subscribe();
    clock.advance(chrono::Duration::hours(49));
    let (jobs_swept, runs_swept) = store
        .staleness_sweep_once()
        .await
        .expect("staleness_sweep_once");
    assert_eq!(jobs_swept, 0);
    assert_eq!(runs_swept, 1, "the run with no jobs should be swept");

    let row = sqlx::query("SELECT status, conclusion FROM runs WHERE id = $1")
        .bind(run_id)
        .fetch_one(&pool)
        .await
        .expect("query run");
    let status: String = row.get("status");
    let conclusion: Option<String> = row.get("conclusion");
    assert_eq!(status, "Completed");
    assert_eq!(conclusion.as_deref(), Some("Stale"));

    // Issue #475 — same rationale as the job-sweep broadcast assertion
    // above: the synthesized envelope must carry the run's real `repo_id`,
    // and the same subscribe-vs-drain race means we must drain until we see
    // the swept run's own `Stale` completion rather than trusting the first
    // event to arrive.
    let event = timeout(Duration::from_secs(5), async {
        loop {
            let event = rx.recv().await.expect("broadcast channel closed");
            if let atc_github::WebhookEvent::Run(env) = &event.event
                && env.run_id == RunId(run_id)
                && matches!(
                    env.action,
                    RunEvent::Completed {
                        conclusion: RunConclusion::Stale
                    }
                )
            {
                return event;
            }
        }
    })
    .await
    .expect("swept run's broadcast did not arrive within 5s");
    assert_eq!(
        event.event.repo_id(),
        Some(atc_core::types::RepoId(999_999_999))
    );

    shutdown.cancel();
    timeout(Duration::from_secs(8), store.shutdown())
        .await
        .expect("shutdown");
}

/// A run whose only job is still non-terminal (fresh activity) is shielded
/// from the sweep even though the run's own `updated_at` predates the
/// threshold — the `NOT EXISTS` non-terminal-jobs guard in the candidate
/// query, and the same re-check under the row lock, both hold.
#[tokio::test]
#[serial]
async fn run_with_live_job_is_shielded() {
    let (pool, _container, db_url) = common::start_pg().await;
    let now = fixed_test_timestamp();
    let clock = Arc::new(TestClock::new(now));
    let shutdown = CancellationToken::new();
    let store = common::start_pg_store_for_test_with_clock_and_staleness(
        clock.clone(),
        pool.clone(),
        &db_url,
        shutdown.clone(),
        THRESHOLD,
    )
    .await;

    let run_id = 9_500_201;
    let job_id = 9_500_202;
    store
        .apply_run_event(run_envelope(run_id, now - chrono::Duration::hours(72)))
        .await
        .expect("seed run");
    // The store accepts the job's event 25h before the sweep, within the 48h
    // threshold. The sweep skips the job, and skips the run because the run
    // still has an unfinished job.
    clock.advance(chrono::Duration::hours(24));
    store
        .apply_job_event(job_envelope(job_id, run_id))
        .await
        .expect("seed live job");

    clock.advance(chrono::Duration::hours(25));
    let (jobs_swept, runs_swept) = store
        .staleness_sweep_once()
        .await
        .expect("staleness_sweep_once");
    assert_eq!(jobs_swept, 0, "the job's own activity is recent");
    assert_eq!(runs_swept, 0, "the run is shielded by its live job");

    let row = sqlx::query("SELECT status FROM runs WHERE id = $1")
        .bind(run_id)
        .fetch_one(&pool)
        .await
        .expect("query run");
    let status: String = row.get("status");
    assert_eq!(status, "Queued", "run should be untouched");

    shutdown.cancel();
    timeout(Duration::from_secs(8), store.shutdown())
        .await
        .expect("shutdown");
}

/// The sweep completes a `Waiting` job after 35 days without an event, and
/// completes its run in the same pass.
#[tokio::test]
#[serial]
async fn old_waiting_job_and_its_run_are_swept() {
    let (pool, _container, db_url) = common::start_pg().await;
    let now = fixed_test_timestamp();
    let clock = Arc::new(TestClock::new(now));
    let shutdown = CancellationToken::new();
    let store = common::start_pg_store_for_test_with_clock_and_staleness(
        clock.clone(),
        pool.clone(),
        &db_url,
        shutdown.clone(),
        THRESHOLD,
    )
    .await;

    let run_id = 9_501_101;
    let job_id = 9_501_102;
    store
        .apply_run_event(run_envelope(run_id, now))
        .await
        .expect("seed run");
    store
        .apply_job_event(JobEventEnvelope {
            action: JobEvent::Waiting {
                labels: vec!["ubuntu-latest".to_string()],
                steps: vec![],
            },
            ..job_envelope(job_id, run_id)
        })
        .await
        .expect("seed waiting job");

    clock.advance(chrono::Duration::days(34));
    let swept = store.staleness_sweep_once().await.expect("sweep at day 34");
    assert_eq!(
        swept,
        (0, 0),
        "the job can still be waiting for approval on GitHub"
    );

    clock.advance(chrono::Duration::days(2));
    let swept = store.staleness_sweep_once().await.expect("sweep at day 36");
    assert_eq!(
        swept,
        (1, 1),
        "the sweep should complete the job and then its run"
    );

    shutdown.cancel();
    timeout(Duration::from_secs(8), store.shutdown())
        .await
        .expect("shutdown");
}

/// A `Waiting` job from an earlier attempt must not stop the sweep from
/// completing the current attempt's run. The job becomes stale only after 35
/// days, so the check for unfinished jobs has to filter by `run_attempt`, as
/// `read_all_jobs` does for `/v1/state`.
#[tokio::test]
#[serial]
async fn stale_run_not_shielded_by_prior_attempt_zombie_job() {
    let (pool, _container, db_url) = common::start_pg().await;
    let now = fixed_test_timestamp();
    let clock = Arc::new(TestClock::new(now));
    let shutdown = CancellationToken::new();
    let store = common::start_pg_store_for_test_with_clock_and_staleness(
        clock.clone(),
        pool.clone(),
        &db_url,
        shutdown.clone(),
        THRESHOLD,
    )
    .await;

    let run_id = 9_500_901;
    let job_id = 9_500_902;
    store
        .apply_run_event(run_envelope(run_id, now))
        .await
        .expect("seed attempt-1 run");
    // Nobody approves attempt 1's job, so it stays `Waiting`.
    store
        .apply_job_event(JobEventEnvelope {
            run_attempt: 1,
            ..common::make_job_envelope(
                JobId(job_id),
                RunId(run_id),
                JobEvent::Waiting {
                    labels: vec!["ubuntu-latest".to_string()],
                    steps: vec![],
                },
            )
        })
        .await
        .expect("seed zombie waiting job at attempt 1");

    // A re-run bumps the run to attempt 2 (no new jobs arrive for it), and
    // attempt 2 itself goes stale.
    store
        .apply_run_event(RunEventEnvelope {
            run_attempt: 2,
            updated_at: now - chrono::Duration::hours(72),
            ..common::make_run_envelope(RunId(run_id), RunEvent::Requested)
        })
        .await
        .expect("seed attempt-2 re-run");

    let (_, runs_swept) = store
        .staleness_sweep_once()
        .await
        .expect("staleness_sweep_once");
    assert_eq!(
        runs_swept, 1,
        "attempt 2 should be swept — the attempt-1 zombie Waiting job must not shield it"
    );

    let row = sqlx::query("SELECT status, conclusion, run_attempt FROM runs WHERE id = $1")
        .bind(run_id)
        .fetch_one(&pool)
        .await
        .expect("query run");
    let status: String = row.get("status");
    let conclusion: Option<String> = row.get("conclusion");
    let run_attempt: i32 = row.get("run_attempt");
    assert_eq!(status, "Completed");
    assert_eq!(conclusion.as_deref(), Some("Stale"));
    assert_eq!(run_attempt, 2);

    shutdown.cancel();
    timeout(Duration::from_secs(8), store.shutdown())
        .await
        .expect("shutdown");
}

/// A job that already reached a real terminal conclusion before the sweep
/// runs is left untouched — the row-lock re-check observes `Completed` and
/// skips it, so a genuine `Success` is never clobbered by `Stale`.
#[tokio::test]
#[serial]
async fn already_completed_job_is_not_reswept() {
    let (pool, _container, db_url) = common::start_pg().await;
    let now = fixed_test_timestamp();
    let clock = Arc::new(TestClock::new(now));
    let shutdown = CancellationToken::new();
    let store = common::start_pg_store_for_test_with_clock_and_staleness(
        clock.clone(),
        pool.clone(),
        &db_url,
        shutdown.clone(),
        THRESHOLD,
    )
    .await;

    let run_id = 9_500_301;
    let job_id = 9_500_302;
    store
        .apply_run_event(run_envelope(run_id, now))
        .await
        .expect("seed run");
    store
        .apply_job_event(job_envelope(job_id, run_id))
        .await
        .expect("seed job");
    // A real completion webhook lands before the sweep runs.
    store
        .apply_job_event(JobEventEnvelope {
            run_attempt: 1,
            ..common::make_job_envelope(
                JobId(job_id),
                RunId(run_id),
                JobEvent::Completed {
                    conclusion: JobConclusion::Success,
                    runner: None,
                    labels: vec!["ubuntu-latest".to_string()],
                    steps: vec![],
                },
            )
        })
        .await
        .expect("real completion");

    clock.advance(chrono::Duration::hours(49));
    let (jobs_swept, _runs_swept) = store
        .staleness_sweep_once()
        .await
        .expect("staleness_sweep_once");
    assert_eq!(jobs_swept, 0, "an already-completed job is not a candidate");

    let row = sqlx::query("SELECT conclusion FROM jobs WHERE id = $1")
        .bind(job_id)
        .fetch_one(&pool)
        .await
        .expect("query job");
    let conclusion: Option<String> = row.get("conclusion");
    assert_eq!(
        conclusion.as_deref(),
        Some("Success"),
        "the real conclusion must survive untouched"
    );

    shutdown.cancel();
    timeout(Duration::from_secs(8), store.shutdown())
        .await
        .expect("shutdown");
}

/// A job seeded as a stale candidate, but which receives a real *progress*
/// webhook (not a completion) before the sweep runs, is not swept. Checking
/// only `status != Completed` under the row lock would still force-complete
/// it — "not yet Completed" isn't the same claim as "still past the
/// threshold" once a real event has moved its activity forward.
#[tokio::test]
#[serial]
async fn job_with_fresh_progress_after_seeding_is_not_reswept() {
    let (pool, _container, db_url) = common::start_pg().await;
    let now = fixed_test_timestamp();
    let clock = Arc::new(TestClock::new(now));
    let shutdown = CancellationToken::new();
    let store = common::start_pg_store_for_test_with_clock_and_staleness(
        clock.clone(),
        pool.clone(),
        &db_url,
        shutdown.clone(),
        THRESHOLD,
    )
    .await;

    let run_id = 9_500_601;
    let job_id = 9_500_602;
    store
        .apply_run_event(run_envelope(run_id, now))
        .await
        .expect("seed run");
    store
        .apply_job_event(job_envelope(job_id, run_id))
        .await
        .expect("seed stale job");

    // A real progress webhook arrives 72h later. Its `started_at` is 72h old,
    // so only the arrival time shows that the job is active.
    clock.advance(chrono::Duration::hours(72));
    store
        .apply_job_event(JobEventEnvelope {
            run_attempt: 1,
            started_at: Some(now),
            ..common::make_job_envelope(
                JobId(job_id),
                RunId(run_id),
                JobEvent::InProgress {
                    runner: None,
                    labels: vec!["ubuntu-latest".to_string()],
                    steps: vec![],
                },
            )
        })
        .await
        .expect("real progress webhook");

    let (jobs_swept, _) = store
        .staleness_sweep_once()
        .await
        .expect("staleness_sweep_once");
    assert_eq!(
        jobs_swept, 0,
        "a job with fresh activity must not be swept, even if it was a stale candidate a moment ago"
    );

    let row = sqlx::query("SELECT status, conclusion FROM jobs WHERE id = $1")
        .bind(job_id)
        .fetch_one(&pool)
        .await
        .expect("query job");
    let status: String = row.get("status");
    let conclusion: Option<String> = row.get("conclusion");
    assert_eq!(status, "InProgress");
    assert_eq!(conclusion, None, "must not have been force-completed");

    shutdown.cancel();
    timeout(Duration::from_secs(8), store.shutdown())
        .await
        .expect("shutdown");
}

/// Same regression, for runs: a run seeded as a stale candidate that
/// receives a real (non-completing) update before the sweep runs is not
/// swept — the age recheck observes the fresh `updated_at`.
#[tokio::test]
#[serial]
async fn run_with_fresh_update_after_seeding_is_not_reswept() {
    let (pool, _container, db_url) = common::start_pg().await;
    let now = fixed_test_timestamp();
    let clock = Arc::new(TestClock::new(now));
    let shutdown = CancellationToken::new();
    let store = common::start_pg_store_for_test_with_clock_and_staleness(
        clock.clone(),
        pool.clone(),
        &db_url,
        shutdown.clone(),
        THRESHOLD,
    )
    .await;

    let run_id = 9_500_701;
    store
        .apply_run_event(run_envelope(run_id, now - chrono::Duration::hours(72)))
        .await
        .expect("seed stale run");

    // A real run-level webhook lands, bumping updated_at without completing.
    store
        .apply_run_event(common::make_run_envelope(
            RunId(run_id),
            RunEvent::InProgress,
        ))
        .await
        .expect("real run update");

    let (_, runs_swept) = store
        .staleness_sweep_once()
        .await
        .expect("staleness_sweep_once");
    assert_eq!(
        runs_swept, 0,
        "a run with fresh activity must not be swept, even if it was a stale candidate a moment ago"
    );

    let row = sqlx::query("SELECT status FROM runs WHERE id = $1")
        .bind(run_id)
        .fetch_one(&pool)
        .await
        .expect("query run");
    let status: String = row.get("status");
    assert_eq!(status, "InProgress", "must not have been force-completed");

    shutdown.cancel();
    timeout(Duration::from_secs(8), store.shutdown())
        .await
        .expect("shutdown");
}

/// Self-heal: once the sweep has force-completed a job as `Stale`, a
/// subsequent real completion webhook overwrites the conclusion — the
/// `Completed -> Completed` replay is admitted and the incoming `Some`
/// conclusion always wins over the synthetic one.
#[tokio::test]
#[serial]
async fn real_completion_after_sweep_overwrites_stale_conclusion() {
    let (pool, _container, db_url) = common::start_pg().await;
    let now = fixed_test_timestamp();
    let clock = Arc::new(TestClock::new(now));
    let shutdown = CancellationToken::new();
    let store = common::start_pg_store_for_test_with_clock_and_staleness(
        clock.clone(),
        pool.clone(),
        &db_url,
        shutdown.clone(),
        THRESHOLD,
    )
    .await;

    let run_id = 9_500_401;
    let job_id = 9_500_402;
    store
        .apply_run_event(run_envelope(run_id, now))
        .await
        .expect("seed run");
    store
        .apply_job_event(job_envelope(job_id, run_id))
        .await
        .expect("seed stale job");

    clock.advance(chrono::Duration::hours(49));
    let (jobs_swept, _) = store
        .staleness_sweep_once()
        .await
        .expect("staleness_sweep_once");
    assert_eq!(jobs_swept, 1);

    // The delayed real webhook finally lands.
    store
        .apply_job_event(JobEventEnvelope {
            run_attempt: 1,
            ..common::make_job_envelope(
                JobId(job_id),
                RunId(run_id),
                JobEvent::Completed {
                    conclusion: JobConclusion::Success,
                    runner: None,
                    labels: vec!["ubuntu-latest".to_string()],
                    steps: vec![],
                },
            )
        })
        .await
        .expect("late real completion should be admitted (Completed -> Completed replay)");

    let row = sqlx::query("SELECT status, conclusion FROM jobs WHERE id = $1")
        .bind(job_id)
        .fetch_one(&pool)
        .await
        .expect("query job");
    let status: String = row.get("status");
    let conclusion: Option<String> = row.get("conclusion");
    assert_eq!(status, "Completed");
    assert_eq!(
        conclusion.as_deref(),
        Some("Success"),
        "the real conclusion overwrites the synthetic Stale one"
    );

    shutdown.cancel();
    timeout(Duration::from_secs(8), store.shutdown())
        .await
        .expect("shutdown");
}

/// Two concurrent sweep ticks against the same stale job (simulating two
/// replicas) never both count it: `SELECT ... FOR UPDATE SKIP LOCKED` means
/// whichever transaction acquires the row lock first proceeds, and the
/// other's `fetch_optional` returns `None` immediately rather than blocking,
/// so exactly one call reports the sweep — no double-write, no double-count.
#[tokio::test]
#[serial]
async fn concurrent_sweeps_never_double_count_the_same_job() {
    let (pool, _container, db_url) = common::start_pg().await;
    let now = fixed_test_timestamp();
    let clock = Arc::new(TestClock::new(now));
    let shutdown = CancellationToken::new();
    let store = common::start_pg_store_for_test_with_clock_and_staleness(
        clock.clone(),
        pool.clone(),
        &db_url,
        shutdown.clone(),
        THRESHOLD,
    )
    .await;

    let run_id = 9_500_501;
    let job_id = 9_500_502;
    store
        .apply_run_event(run_envelope(run_id, now))
        .await
        .expect("seed run");
    store
        .apply_job_event(job_envelope(job_id, run_id))
        .await
        .expect("seed stale job");

    clock.advance(chrono::Duration::hours(49));

    let (a, b) = tokio::join!(store.staleness_sweep_once(), store.staleness_sweep_once());
    let (jobs_a, _) = a.expect("sweep A");
    let (jobs_b, _) = b.expect("sweep B");
    assert_eq!(
        jobs_a + jobs_b,
        1,
        "exactly one of the two concurrent sweeps should have counted the job, got {jobs_a} + {jobs_b}"
    );

    let row = sqlx::query("SELECT status, conclusion FROM jobs WHERE id = $1")
        .bind(job_id)
        .fetch_one(&pool)
        .await
        .expect("query job");
    let status: String = row.get("status");
    let conclusion: Option<String> = row.get("conclusion");
    assert_eq!(status, "Completed");
    assert_eq!(conclusion.as_deref(), Some("Stale"));

    shutdown.cancel();
    timeout(Duration::from_secs(8), store.shutdown())
        .await
        .expect("shutdown");
}
