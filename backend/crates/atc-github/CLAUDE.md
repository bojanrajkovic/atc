# atc-github

Verifies GitHub webhook signatures and turns payloads into `atc-core` events.

## Sharp edges

- Accept only `sha256=` signatures. Reject SHA-1 signatures.
- Leave `deny_unknown_fields` off the payload types. GitHub adds fields without notice, and with that attribute ATC would reject valid deliveries.
- In GitHub's payloads, `runner_group_name` can be missing, null, or an empty string. Parsing turns all three into `None`, so later code doesn't need to check again.
