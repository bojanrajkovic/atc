# 0007: Outbox retention

**Status:** Accepted (2026-05-14)

## Context

Every webhook adds an outbox row, so without a cleanup the table grows forever. A row is needed only until every replica has broadcast it.

## Decision

Delete rows that are older than the retention period and that every live replica has already broadcast. Age is easy for operators to reason about. The second condition protects a replica that has fallen behind.

Each replica records its position in `outbox_watermarks` every 30 seconds. The sweep ignores a replica that hasn't recorded its position for 90 seconds. If that replica is still running, it continues from its old position when it recovers, and it silently skips any rows deleted in the meantime. A restarted replica starts from the latest event.

### Default

Retention defaults to 7 days, set by `ATC_OUTBOX_RETENTION`. The minimum is 1 hour, and ATC won't start below it. It exits instead of logging a warning, because an operator could miss the warning.

`inserted_at` records when a transaction started, not when it committed. With a very short retention, a slow transaction could commit a row that's already old enough to delete.

### Every replica sweeps

There's no leader. Each replica deletes in batches with `FOR UPDATE SKIP LOCKED`, so replicas take different rows and never wait for each other.

### Clocks

Every cutoff uses the application's clock, never SQL's `now()`. Tests can then control time. `outbox_watermarks.updated_at` has no default, so a query that forgets to set it fails.

## Rejected alternatives

- **Partitioning by time** suits much larger volumes. Consider it above about 10 million rows a day.
- **`pg_cron`** adds a database extension that operators would have to install.

## Consequences

- The outbox stays bounded. At 100 webhooks a second, 7 days is about 60 million rows.
- Retention under an hour isn't possible.
