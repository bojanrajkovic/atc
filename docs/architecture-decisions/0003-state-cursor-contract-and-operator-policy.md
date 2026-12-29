# 0003: The `lastSeq` cursor and multi-replica policy

**Status:** Accepted (2026-05-03)

## Context

[ADR-0002](0002-state-externalization-postgres-outbox.md) moves state to Postgres. That changes what a client can assume about event numbers, and which deployments are valid.

## Decision

**`lastSeq` is the highest event the snapshot is guaranteed to include.** A client drops buffered events at or below it and applies the rest.

**`seq` always increases but can skip numbers.** A rolled-back transaction uses up a number. Clients must not treat a gap as a lost event.

**More than one replica requires Postgres.** The chart enforces this. In-memory mode is for development and tests.

**SQLite isn't supported.** It has no `LISTEN`/`NOTIFY`, so it would need its own SQL and its own way to forward events. People who want durable state can run Postgres.

**Outbox retention is separate from how long completed work is shown.** The outbox exists so replicas can catch up. The display setting keeps the dashboard readable. [ADR-0007](0007-outbox-retention-policy.md) and [ADR-0009](0009-display-vs-data-retention.md) cover each.

## Consequences

- The wire format can change without a transition period, because the frontend ships inside the server binary. Only a tab left open across an upgrade can be out of date, and it shows a refresh banner.
- Any replica can serve any client, because they all share one sequence.
