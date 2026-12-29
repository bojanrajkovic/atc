# atc-github

Verifies GitHub webhook signatures and turns payloads into `atc-core` events.

## Sharp edges

- Accept only `sha256=` signatures. SHA-1 is an error, never a fallback.
- Leave `deny_unknown_fields` off the payload types. GitHub adds fields without notice, and ATC would then reject valid deliveries.
- GitHub sends `runner_group_name` as missing, null, or an empty string. Parsing turns all three into `None`, so later code doesn't need to check again.
