# 0002: Postgres outbox and symmetric replicas

**Status:** Accepted (2026-05-03)

## Context

ATC kept all state in the memory of one process. With more than one replica, each would hold different runs, and a client would only see webhooks that reached its own replica. The snapshot and the event stream also have to agree on a position, so a client can move from one to the other without missing anything.

## Decision

**Postgres holds the state.** Tables for runs and jobs hold current state. An append-only `outbox` table holds events, ordered by `seq`.

**One transaction writes both.** Otherwise a snapshot could include a `seq` whose change isn't committed yet. The update checks the current status in its `WHERE` clause, using the allowed transitions from `atc-core`, so the rules stay in one place.

**`NOTIFY` only wakes replicas up.** Its payload is a `seq`, and replicas read the event from the outbox. Payloads are limited to about 8,000 bytes, and a job event can be larger. The event is already in the outbox, so a lost notification only delays it.

**The outbox stores only what GitHub reported.** Pool stats and other derived values are computed by the frontend, as [ADR-0004](0004-frontend-derived-pool-stats.md) explains.

**All replicas do the same work.** Each one listens, reads the outbox, and broadcasts to its own clients. A new replica starts from the latest `seq`, because its clients get earlier changes from the snapshot.

## Rejected alternatives

- **Redis pub/sub** can't replay missed events.
- **Redis streams** would mean modeling relational data by hand and changing the cursor format.
- **A message queue** such as NATS or RabbitMQ adds a second stateful service, and a database would still be needed.
- **A leader that holds state in memory** loses it when the leader restarts.
- **Leader election over Postgres** still needs a durable handoff at failover, and adds a special replica.
- **Polling alone** delays every event by the poll interval. ATC polls only as a fallback.

## Consequences

- More than one replica requires Postgres.
- Every replica reads every event, so database reads grow with the replica count. This is the likeliest bottleneck at large scale.
- `LISTEN` needs a connection that a transaction-mode pooler doesn't manage.
