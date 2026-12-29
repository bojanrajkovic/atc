# 0010: Embed the frontend in the binary

**Status:** Accepted (2026-05-23)

## Context

ATC should deploy as one file. The frontend depends on the server's exact wire format, so the two must always be the same version.

## Decision

`rust-embed` compiles `frontend/dist` into the server. A request that matches no file or API route gets `index.html`.

Debug builds forward these requests to the Vite dev server instead, so frontend changes appear right away. They return 502 if Vite isn't running.

## Rejected alternatives

- **A CDN** is a second thing to deploy, and its version can differ from the server's.
- **Reading files from disk** means shipping a directory beside the binary and keeping the two in step.
- **`include_bytes!` for each file** doesn't work well, because Vite puts a hash in every file name.

## Consequences

- An upgrade replaces one binary or image.
- `frontend/dist` must exist before any Rust build, including debug builds. The compiler reports an error if it's missing.
- The binary grows with the frontend.
