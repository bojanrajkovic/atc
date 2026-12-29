# atc-server

The HTTP server: webhooks, REST snapshot, WebSocket stream, login, config reload, and shutdown.

## Sharp edges

- Shutdown must join every task that emits spans or metrics before `otel::shutdown`. A task still running at that point loses its last spans. Add new tasks to the join order in `shutdown.rs`.
- `init_otel` runs before the tracing subscriber exists, so its log macros print nothing. Use `eprintln!` there.
- Redirect with `redirect_302`. Axum's `Redirect::to` sends a 303.
- Mount optional routes when the router is built, as `routes::api_routes` does for auth. Don't check the mode inside handlers.
- `sqlx` is a dev-dependency here. Handle `SessionStore` errors as `impl Display` instead of naming `sqlx::Error` in `src/`.
- `PublicRepoCache` is separate on each replica by design (ADR-0014). Replicas can disagree for up to one `repo_auth_ttl`.

## Tests

- Mark a test `#[serial_test::serial]` if it reads the in-memory OpenTelemetry exporters or calls a handler that emits into them. Unmarked tests can still run at the same time as a `#[serial]` test. CI runs `cargo test`, where tests share a process, so a missing marker can pass under nextest and fail in CI.
- Use the exporter harness in `tests/integration/common`. OpenTelemetry providers are global to the process, so a test that installs its own replaces the harness's.
- Read the response body to the end before asserting on the `http.request` span. The span closes when the body ends.
- Never stop the container from `start_pg()`. Every test process shares it. To test an outage, start a private container as `db_readyz_tests.rs` does.
