# 0006: Stores own their background tasks

**Status:** Accepted (2026-05-13)

## Context

The stores rely on background tasks to read the outbox, listen for notifications, and remove old data. `main.rs` used to start those tasks and pass them the store's internal state. Storage details spread into startup, shutdown, and the WebSocket code.

## Decision

Each store starts its own tasks in `start()` and stops them in `shutdown()`. It also owns the channel that broadcasts events. The trait has two methods for this:

- `subscribe()` returns a receiver for committed events.
- `shutdown()` waits for the store's tasks, with a timeout on each. Calling it twice is safe. It returns nothing, because the process is exiting and the caller couldn't act on an error.

`PgStore::start` takes the listener's URL and not an open connection, because the listener has to replace a dead connection by itself.

Anything in `start()` that can fail must run before the first task starts. Otherwise a failed start leaves tasks running.

Tests get abort handles when they create the store, so production types need no test-only methods.

## Rejected alternatives

- **Starting tasks in `main.rs` and adding only the trait methods** would keep passing internal state around.
- **Returning the task handles from `start()`** exposes them to callers that have no use for them.

## Consequences

- Startup picks a store, and everything after that is the same for both.
- Shutdown makes one call for all of a store's tasks.
