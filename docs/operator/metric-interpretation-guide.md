# Metric interpretation guide

What each ATC metric means and when it needs attention. The chart includes a [Grafana dashboard](../architecture/deployment.md#grafana-dashboard) that covers all of them.

Examples group by `k8s_pod_name`, the label Grafana Alloy adds. If Prometheus scrapes your collector, use `pod`.

## What to alert on

| Condition | Meaning |
|---|---|
| `atc_pg_write_failures_total{kind="transient"}` keeps rising | Writes to Postgres are failing, and webhooks get a 503. |
| `atc_pg_write_failures_total{kind="parity"}` keeps rising | Webhooks are being rejected as invalid transitions. |
| `atc_pg_drain_passes_total` is flat on a replica | The drain has stopped. A healthy idle replica runs about 0.2 passes a second. |
| `atc_pg_drain_unknown_kind_total` is above 0 | A replica read an outbox row it doesn't understand, probably because versions are mixed. |
| `atc_pg_outbox_oldest_row_age_seconds` rises past the retention setting | The outbox sweep isn't deleting rows. |
| `atc_config_reload_total{result="failure"}` rises | The last config edit is invalid, and ATC is running on the previous pools. |

GitHub doesn't retry a failed webhook delivery. After an outage, redeliver the failed ones from the webhook's settings page on GitHub.

A replica that gets no notifications still delivers events, up to 5 seconds late. This alert finds one:

```promql
sum(increase(atc_pg_notify_emitted_total[15m])) > 0
and on()
min(sum by (k8s_pod_name) (increase(atc_pg_notify_received_total[15m]))) == 0
```

The usual cause is a transaction-mode pooler. See [listening through PgBouncer](../architecture/deployment.md#listening-through-pgbouncer).

## Writes and notifications

| Metric | Meaning |
|---|---|
| `atc_pg_write_failures_total{kind}` | Failed webhook writes. `parity` is a rejected transition, which returns 200. `transient` is a database error, which returns 503. |
| `atc_pg_notify_emitted_total{kind}` | Committed events, split into `run` and `job`. |
| `atc_pg_notify_received_total` | Notifications this replica received. Every replica receives all of them, so rates should match across replicas. |
| `atc_pg_listener_recv_errors_total` | Failed listener reads, connection checks, and reconnects. One increase is a recovery. A steady rate means the listener can't reconnect. |

Each rejected transition also logs a warning with the status it was trying to reach.

## Drain

| Metric | Meaning |
|---|---|
| `atc_pg_drain_passes_total` | Outbox reads, from notifications and from the 5-second poll. |
| `atc_pg_drain_rows_total` | Rows read. Across the cluster, expect committed events × replicas. |
| `atc_pg_drain_pass_duration_seconds` | Time for one pass. Empty polls lower the quantiles in quiet periods. |
| `atc_pg_drain_duplicate_skipped_total` | Rows read again and skipped. Short bursts are normal when transactions commit out of order. |
| `atc_pg_wake_coalesced_total` | Notifications that arrived during a pass. A high rate means many events or a slow drain. |
| `atc_pg_outbox_lag_seconds` | Age of an event when it's broadcast. It counts from the start of the write transaction, so it includes write time as well as drain delay. |
| `atc_pg_broadcast_watermark` | The highest `seq` this replica has broadcast. The replica with the lowest value is furthest behind. |
| `atc_pg_min_pending_seq` | The lowest `seq` the drain must go back for. Absent when the drain is caught up. |

Two histograms record one value per process, so `rate()` returns nothing for them. Read the last value instead:

```promql
max by (k8s_pod_name) (histogram_sum(last_over_time(atc_pg_drain_startup_seconds[7d])))
```

- `atc_pg_drain_startup_seconds` is the time from startup to the end of the first pass.
- `atc_pg_drain_shutdown_remaining_rows` is the number of outbox rows left unread at shutdown. Other replicas still deliver those rows. There's no value when the count failed or took over a second, and the log has a warning.

## Outbox retention

| Metric | Meaning |
|---|---|
| `atc_pg_outbox_rows_deleted_total` | Rows this replica's sweep deleted. Replicas share the work, so sum across them. |
| `atc_pg_outbox_oldest_row_age_seconds` | Age of the oldest row. It stays near the retention setting. Absent when the outbox is empty. |
| `atc_pg_outbox_min_replica_watermark` | The lowest watermark of any live replica. The sweep keeps rows above it. Absent until a replica has sent a heartbeat. |

The two gauges update every 30 seconds. Replicas should agree on the minimum watermark. One that keeps differing has a stalled heartbeat.

If rows stop being deleted, check that webhooks are arriving and that `atc_pg_outbox_min_replica_watermark` is still rising.

## Staleness sweep

`atc_staleness_swept_total{kind}` counts runs and jobs completed as `Stale`. An occasional increase means GitHub didn't send a final webhook. A steady rate suggests lost deliveries, or a `staleness_threshold` that's too short for your longest jobs. Only Postgres mode reports it.

## Config

| Metric | Meaning |
|---|---|
| `atc_config_reload_total{result,reason}` | Reload attempts. `reason` is `applied` or `noop` on success, and `read`, `parse`, or `validate` on failure. |
| `atc_config_runner_pools` | Runner pools currently loaded. Replicas can differ for about a minute after a ConfigMap change. |

## WebSockets

| Metric | Meaning |
|---|---|
| `atc_ws_connections_active` | Clients connected to this replica. Sum across replicas for the total. |
| `atc_ws_lagged_evictions_total{channel}` | Clients disconnected for falling 256 events behind. |

On the `committed` channel, evictions mean a slow client or heavy traffic. On the `config` channel they mean a stuck client, because reloads are rare.

## GitHub login

These metrics appear only with `auth.mode = "github"`.

| Metric | Meaning |
|---|---|
| `atc_auth_logins_total{outcome}` | Finished login attempts. `exchange_failed` points at GitHub, and `session_error` points at Postgres. |
| `atc_auth_rejections_total{surface,reason}` | Rejected requests. A steady `origin_mismatch` rate suggests a wrong `public_origin`. |
| `atc_auth_callback_duration_seconds{phase}` | Time spent waiting for GitHub during login. |
| `atc_auth_swept_total{kind}` | Expired login flows and sessions deleted. |

`stale_authorization` rejections are normal. The browser signs in again on its own.

## HTTP and process metrics

`http_server_request_duration_seconds` covers every API route, labeled by method, route, and status.

ATC reports its own CPU, memory, and disk use as `process_*` gauges. For CPU, use `process_cpu_usage_percent`, which is a share of the whole host and identifies the process. `process_cpu_utilization_percent` adds up all cores, so it can pass 100, and has no process labels.

ATC doesn't report open file descriptors or process start time. Get those from your container runtime or node exporter.

## No metric for display TTL

`ATC_DISPLAY_TTL` has no metric. It changes only on restart, and `/v1/state` includes the current value.
