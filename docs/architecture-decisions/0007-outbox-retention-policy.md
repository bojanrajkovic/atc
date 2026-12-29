# 0007: Outbox retention

**Status:** Accepted (2026-05-14)

## Context

Every webhook adds an outbox row and nothing removed them. A row is needed only until every replica has broadcast it.

## Decision

Delete rows that are older than the retention period and that every live replica has already broadcast. Age is easy for operators to reason about. The second condition protects a replica that has fallen behind.

Each replica records its position in `outbox_watermarks` every 30 seconds. A replica that has been silent for 90 seconds no longer holds back deletion. When it returns, it starts from the latest event.

### Default

Retention defaults to 7 days, set by `ATC_OUTBOX_RETENTION`. The minimum is 1 hour, and ATC won't start below it. `inserted_at` records when a transaction started, not when it committed. With a very short retention, a slow transaction could commit a row that's already old enough to delete.

A warning wouldn't be enough, because an operator could easily miss it.

### Every replica sweeps

There's no leader. Each replica deletes in batches with `FOR UPDATE SKIP LOCKED`, so replicas take different rows and never wait for each other.

### Clock discipline

Every cutoff uses the application's clock, never SQL's `now()`. Tests can then control time. `outbox_watermarks.updated_at` has no default, so a query that forgets to set it fails.

## Rejected alternatives

- **Partitioning by time** suits much larger volumes. Consider it above about 10 million rows a day.
- **`pg_cron`** adds a database extension that operators would have to install.

## Consequences

- The outbox stays bounded. At 100 webhooks a second, 7 days is about 60 million rows.
- Retention under an hour isn't possible.
