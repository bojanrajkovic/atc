# atc-store-mem

The in-memory `PersistentStore`, for development and tests. It serves one replica and loses its state on restart.

## Sharp edges

- Re-run behavior must match `atc-store-pg`. A higher `run_attempt` starts the run fresh, and a lower one is rejected. `docs/architecture/backend-server.md` § "GitHub re-runs" has the rules for jobs.
- Cancel the token you passed to `start()` before you call `shutdown()`. Otherwise shutdown waits for its full timeout and aborts the task.
