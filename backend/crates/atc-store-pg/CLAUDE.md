# atc-store-pg

The Postgres `PersistentStore`, and `SessionStore` for GitHub login sessions. `docs/architecture/backend-server.md` explains the outbox and drain.

## Sharp edges

- Changing a query's SQL or bind types makes `backend/.sqlx/` stale. Regenerate it and commit it with the change.
- Never edit a migration that's on `main`; add a new one. Before merging, check `main` for a migration with the same number, because two branches can pick the same one without a merge conflict.
- Re-run behavior must match `atc-store-mem`. In the run upsert, the status check must also require an equal `run_attempt`. Without that, a late event from attempt 1 can complete attempt 2.
- Snapshot queries return jobs where `j.run_attempt >= r.run_attempt`. Don't tighten this to `=`: a queued re-run's jobs can arrive before its run event.
- `LISTEN` needs its own session-mode connection. A transaction-mode pooler drops the subscription.
- Keep `SessionStore` and its sweep out of `PgStore`. Sessions aren't run state, and they share only the connection pool.
