# atc-persist

The `PersistentStore` trait, plus the error and shutdown helpers that both stores share.

## Sharp edges

- Keep storage libraries such as `sqlx` out of this crate. `LivenessError::DbUnreachable` boxes its source error for this reason; translate errors in the store crate.
