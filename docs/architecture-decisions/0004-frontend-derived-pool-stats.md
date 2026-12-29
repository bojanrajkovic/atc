# 0004: The frontend computes pool stats

**Status:** Accepted (2026-05-03)

## Context

The server used to compute runner pool stats and send them with every job event. The numbers depend on all jobs at once. With several replicas, two webhooks could each compute stats that missed the other's change, and the dashboard would be wrong until the next event.

Fixing that on the server would need serializable transactions with retries, a single writer, or a separate stats table.

## Decision

The server sends runs and jobs, and the frontend computes pool stats from them. The dispatcher is the only thing that writes to the frontend's state, so the inputs always agree.

Pool capacity is different, because operators declare it. The server adds it to the snapshot from config, and the frontend combines the two. A pool can be:

- **Bounded:** the operator set a number.
- **Unbounded:** the operator set `capacity: null`.
- **Undeclared:** the config doesn't mention it.

ATC doesn't guess whether a pool scales on its own. Runner group IDs looked like a usable signal and turned out to be unreliable.

## Consequences

- Concurrent webhook writes can commit without extra locks to keep the stats correct.
- Events are smaller, and the calculation exists in one place.
- There are no Prometheus metrics for pool usage. Adding them would mean computing the stats on the server again.
