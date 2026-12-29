# Metrics and traces

This page explains how ATC produces metrics and traces, and the conventions for adding one. The [metric interpretation guide](../operator/metric-interpretation-guide.md) lists every metric and explains its values.

## OpenTelemetry pipeline

```mermaid
flowchart LR
    A[atc-server] -->|OTLP over HTTP| C["Collector<br/>(Alloy, OTel Collector)"]
    C --> T[Trace store]
    C --> M[Prometheus or Mimir]
    A -->|stderr| L[Container logs]
```

ATC exports only when `OTEL_EXPORTER_OTLP_ENDPOINT` holds a valid URL. An invalid value turns telemetry off and prints a warning to stderr. The OpenTelemetry SDK would otherwise fall back to its default endpoint without saying so.

Logs go to stderr, not through OpenTelemetry. Inside a request, JSON log lines carry the `trace_id` and `span_id` of the `http.request` span in `spans[0]`, so you can go from a log line to its trace. Work outside a request, such as a drain pass, has a trace but no IDs in its logs.

JSON logs put event fields at the top level. Don't name a field `timestamp`, `level`, `target`, or `spans`, because it would repeat a key that's already there.

## Metric and span authoring contract

### Metrics

- Name metrics `atc_<subsystem>_<what>`, and end them with `_total` for counters, `_seconds` for times, or `_bytes` for sizes.
- Give each attribute a small set of possible values, and leave out personal data.
- Leave replica identity to the collector, which adds it as `k8s_pod_name` or `pod`.
- Add each new metric to the interpretation guide.

### Spans

- Add a span for each inbound request, outbound call, store operation, and background tick. Skip internal functions.
- Keep webhook bodies, signatures, secrets, and URLs with query strings out of attributes.
- Log errors as `error.message = %e`, never as `error`. Honeycomb creates its own boolean `error` column, which replaces a field of that name and loses the message.
- Treat a span name as public. Dashboards and alerts filter on it.

`tokio::spawn` doesn't carry the current span into the new task. If the task belongs to a request, capture `Span::current()` first and attach it with `.instrument(span)`. Otherwise its spans appear as separate traces.

### Task-lifetime root spans are an anti-pattern

A span is exported when it closes. A span around a whole background loop closes only at shutdown, and a killed process never exports it. It would also put every tick in one trace.

Put `#[tracing::instrument]` on the function that handles one tick instead, as `drain.pass` and `listener.recv` do.

### Cached instrument convention

Create each instrument once, in the `register()` function of the struct that owns it, and reuse it. Don't build instruments where you record values. Metrics for the Postgres store belong on `PgMetrics`. WebSocket, login, and session metrics each have their own struct.

Use observable gauges, not synchronous ones. A synchronous gauge is exported only after someone records a value, so an unchanged gauge disappears. An observable gauge reads its current value at every export.

A gauge with nothing to report should skip the observation. The SDK drops NaN values.

## Span inventory

These are the traces ATC produces. The code has each span's attributes.

```mermaid
flowchart LR
    HR[http.request] --> WB[webhook.body_read]
    HR --> WH[webhook.handler]
    WH --> WV[webhook.verify]
    WH --> WP[webhook.parse]
    WH --> PA["persist.apply.*"]
    PA --> PU["persist.upsert.*"]
    PA --> PO["persist.outbox.insert.*"]
    PA --> PN[persist.notify.emit]
    HR --> SS[state.snapshot]
    SS --> PR[persist.read.snapshot]
    HR --> PL[persist.liveness]
    HR --> AC[auth.callback]
    AC --> AE[auth.callback.exchange]
    AC --> AR[auth.callback.repos]
    AC --> GV[github.repo_visibility]
    AC --> PD[persist.distinct_repo_ids]
    AR --> GR[github.rest_get]
    DP[drain.pass] --> DB[drain.broadcast]
    PN -.->|linked trace| DB
```

Each of these starts its own trace:

| Span | Covers |
|---|---|
| `listener.recv`, `listener.probe`, `listener.connect` | One notification, connection check, or connection attempt |
| `drain.pass` | One read of the outbox |
| `outbox.heartbeat.tick`, `outbox.sweep.tick`, `staleness.sweep.tick` | One tick of a Postgres background task |
| `eviction.sweep`, `staleness.sweep` | One tick in the in-memory store |
| `auth.session_sweep.tick` | One cleanup of expired sessions |
| `config.reload` | One reload of the config file |
| `ws.connection` | One WebSocket client, from connect to disconnect |

`ws.connection` starts its own trace because axum runs the upgraded connection on a separate task.

`webhook.body_read` measures how long GitHub takes to send the body. The handler reads the body itself instead of using axum's `Bytes` extractor, which would read it before any handler span started.

### Following an event across traces

The webhook and the drain run in separate traces, often on different replicas. The outbox row stores the webhook's `traceparent`, and `drain.broadcast` links to it. It's a link and not a parent because one drain pass handles rows from many webhooks.

### W3C trace context propagation

If a request arrives with a valid `traceparent` header, `http.request` joins that trace. GitHub doesn't send one, but a service mesh in front of ATC may.

Set the parent before the span is first entered. A later call has no effect.

## Histogram aggregation

Histograms use base-2 exponential buckets, which Prometheus 2.40+ and Mimir store as native histograms. Query them without the `_bucket` suffix:

```promql
histogram_quantile(0.99, sum by (k8s_pod_name) (rate(atc_pg_outbox_lag_seconds[5m])))
```

If your collector produces classic histograms, use `_bucket` and group by `le`. You'll need to change the bundled dashboard's queries the same way.

This depends on an unstable feature of `opentelemetry_sdk`, `spec_unstable_metrics_views`. Check it when you upgrade that crate.

## Build information

`atc_build_info` is always 1. Its labels are the version, commit, and toolchain. The startup log line has the same fields, for when metrics are off.

`version` comes from `git describe`, so it matches the image tag. `Cargo.toml` can be ahead of the tag on a release candidate. The build reads lightweight tags, because release-please creates those and plain `git describe` ignores them.
