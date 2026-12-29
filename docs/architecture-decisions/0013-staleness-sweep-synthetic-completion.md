# 0013: Complete stuck runs with a synthetic event

**Status:** Accepted (2026-07-03)

## Context

ATC learns about changes only from webhooks. If the final webhook for a job is lost, the job looks like it's running forever. Fixing the row with SQL skips the outbox, so connected clients never see the change.

## Decision

ATC regularly finds runs and jobs with no activity for `ATC_STALENESS_THRESHOLD` and completes them with the conclusion `Stale`. The change goes through the normal write path, so clients receive it as an ordinary event.

**The sweep measures a job's age from when ATC last accepted an event for that job.** Postgres stores that time in `jobs.updated_at`, and the in-memory store keeps it in a separate map. ATC doesn't send the time to clients.

**A mistake corrects itself.** If the real completion arrives later, its conclusion replaces `Stale`. The completion time stays at the time of the sweep.

**A sweep must not overwrite a real result.** Completing a completed job is allowed, so a sweep that read old data could replace `Success` with `Stale`. The sweep locks the row and checks both status and age again before it writes. The in-memory store does the check and the write under one lock.

**`Waiting` jobs are swept after 35 days.** They're waiting for a person, who can take longer than the threshold to approve them. The limit is fixed at 35 days because GitHub cancels every run after [35 days](https://docs.github.com/en/actions/reference/limits) and counts approval time toward that limit. An older job can't still be waiting. If the sweep is turned off, `Waiting` jobs aren't swept either.

**A run is swept only when it has no unfinished jobs.** A run's `updated_at` doesn't change while a long job runs. Jobs from an earlier attempt don't count. Otherwise, an abandoned job would stop the run from ever being swept.

**The threshold is 48 hours by default and at least 24.** GitHub lets a hosted job wait in the queue for 24 hours. A job swept while queued can't show as running later, because completed jobs don't reopen.

The sweep runs in the stores' existing cleanup tasks. Every replica runs it, and `SKIP LOCKED` keeps them from working on the same row.

## Rejected alternatives

- **Asking GitHub for the real status** needs credentials for private repositories. ATC can query public repositories without credentials, but GitHub limits those requests to 60 an hour. ATC already uses that allowance to check which repositories are public. The gain is small, because completed runs leave the dashboard after `ATC_DISPLAY_TTL`.
- **An admin endpoint** needs a person to act on each stuck job.
- **GitHub's own job timestamps** don't change when someone approves a job after a long wait and GitHub queues it again. The sweep could complete that job before it started.

## Consequences

- A self-hosted job that runs longer than the threshold shows as `Stale` until it finishes. Raise the threshold if you have such jobs.
- A new job can arrive just as its run is swept. The run then shows as `Stale` until its next event.
