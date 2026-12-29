# atc-core

Pure domain types and state transitions: no async runtime, locks, or I/O. The reasoning is in `docs/architecture/backend-server.md` § "Domain model".

## Sharp edges

- `predecessors_of(target)` includes the target itself. The Postgres store uses the list in `WHERE status = ANY(...)`, so removing the target breaks replay of a repeated event.
- `completed_at` keeps the first recorded value. A replayed event must not overwrite it.
- Transitions copy `run_attempt` but never compare it. Re-run handling belongs to the stores, which must behave the same way.
- Read time through `Clock`. Tests get `TestClock` from the `test-support` feature.
