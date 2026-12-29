# 0008: Four crates for persistence

**Status:** Accepted (2026-05-15)

## Context

The trait, both stores, and the types sent to clients all lived in `atc-server`. Moving a store out would have made a cycle: the store needs the client types, and the server needs the store.

## Decision

```mermaid
flowchart TD
    server[atc-server] --> pg[atc-store-pg]
    server --> mem[atc-store-mem]
    pg --> persist["atc-persist<br/>(trait)"]
    mem --> persist
    persist --> wire["atc-wire<br/>(types sent to clients)"]
    wire --> core["atc-core<br/>(domain)"]
```

The client types have their own crate. The trait returns them, so the trait crate must depend on them. Keeping them apart means the trait crate doesn't depend on `serde` or `ts-rs`.

The trait crate doesn't depend on sqlx either. `LivenessError` holds a boxed error, so a database failure can pass through it.

## Rejected alternatives

- **Client types in `atc-core`** would make the domain crate depend on GitHub webhook parsing.
- **Client types in `atc-persist`** would bring serialization into the trait crate.
- **Moving the broadcast channel to the server** wouldn't help, because stores would still have to depend on the event type to send it.
- **Broadcasting a tuple instead of a named type** removes the dependency for events, but the snapshot still needs its type.

## Consequences

- Only `atc-store-pg` contains production SQL.
- Changing one store doesn't recompile the other.
