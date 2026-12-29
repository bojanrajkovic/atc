# 0005: One storage trait, and each store owns its transaction

**Status:** Accepted (2026-05-07). [ADR-0008](0008-persistence-crate-split.md) sets where the trait lives.

## Context

The webhook handler had separate code for Postgres and for memory, with different responses. A shared trait seemed impossible, because sqlx needs a mutable transaction and a trait object only offers `&self`.

## Decision

`PersistentStore` has one method per event type. Each implementation opens, uses, and commits its own transaction inside that method, so the caller never handles one. The handler calls the trait and doesn't know which store it has.

A rejected transition returns 200, because sending it again can't succeed. A storage failure returns 503.

Metrics about writes are recorded inside the store. The count of sent notifications increases only after commit, because Postgres drops notifications from a rolled-back transaction.

## Consequences

- Both stores run through the same handler and the same tests.
- `atc-core` has no storage code and stays free of I/O.
- The trait needs `async-trait`, because Rust's own async trait methods don't work with trait objects.
