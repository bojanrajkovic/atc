# Deployment

The Helm chart in `deploy/helm/atc/` installs ATC on Kubernetes 1.32 or later. `values.yaml` documents every value. This page covers the settings that need explaining.

```mermaid
flowchart LR
    GH[GitHub webhooks] --> I["Ingress or HTTPRoute<br/>(optional)"]
    B[Browsers] --> I
    I --> S[Service] --> P[ATC pods]
    P --> PG[(Postgres)]
    P -.-> O["OpenTelemetry collector<br/>(optional)"]
```

## Storage and replicas

Set `config.databaseUrl` or `existingSecret.database` to use Postgres. Without either, ATC keeps state in memory and loses it on restart.

Running more than one replica requires Postgres. In-memory replicas would each hold different data. Rendering the chart fails if `replicaCount`, or `autoscaling.maxReplicas` when autoscaling is on, is above 1 without a database.

Any replica can serve any client, so don't use sticky sessions. They'd only hide delivery problems.

After you scale past one replica, run the [smoke test](../operator/multi-replica-smoke-test.md).

### Listening through PgBouncer

ATC holds one long connection open for `LISTEN`. A transaction-mode pooler drops that registration without an error, and events then arrive up to 5 seconds late.

If `config.databaseUrl` points at a transaction-mode pooler, set `config.databaseListenerUrl` to Postgres itself or to a session-mode pooler. In a Secret, name the key with `existingSecret.database.listenerUrlKey`.

## Configuration

ATC reads its defaults, then the YAML file at `ATC_CONFIG_FILE`, then `ATC_*` environment variables. Later sources win. Runner pools can only be set in the file.

| Variable | Chart value | Default | Effect |
|---|---|---|---|
| `ATC_GITHUB__WEBHOOK_SECRET` | `config.github.webhookSecret`, `existingSecret.githubWebhook` | none | Checks webhook signatures. Without it, anyone who can reach the endpoint can post fake events. |
| `ATC_DATABASE_URL` | `config.databaseUrl`, `existingSecret.database` | none | Selects Postgres. |
| `ATC_DATABASE_LISTENER_URL` | `config.databaseListenerUrl` | `ATC_DATABASE_URL` | Connection used for `LISTEN`. |
| `ATC_DISPLAY_TTL` | `config.displayTtl` | `1h` | How long completed work stays visible. |
| `ATC_STALENESS_THRESHOLD` | `config.stalenessThreshold` | `48h` | When a silent run or job is marked `Stale`. |
| `ATC_OUTBOX_RETENTION` | `config.outboxRetention` | `7d` | How long the outbox keeps events. |
| `ATC_AUTH__*` | `auth.*` | `mode: none` | [GitHub login](#authentication). |

Everything except runner pools needs a restart. If you edit another setting in the file, ATC logs a warning and keeps the old value.

### `ATC_DISPLAY_TTL`

Completed runs and jobs older than this disappear from the dashboard. Their rows stay in the database. The minimum is 60 seconds and the maximum is 365 days. In-memory mode deletes completed work after an hour, so a longer value has no effect there. See [ADR-0009](../architecture-decisions/0009-display-vs-data-retention.md).

### `ATC_STALENESS_THRESHOLD`

A run or job with no activity for this long is marked `Stale`. The minimum is 24 hours, because GitHub lets a job wait in its queue that long. The maximum is 365 days. Raise the setting if you have self-hosted jobs that run for days.

To turn the sweep off, set `config.stalenessThreshold: null`. An environment variable can't express null, so the chart writes it to the config file. See [ADR-0013](../architecture-decisions/0013-staleness-sweep-synthetic-completion.md).

### `ATC_OUTBOX_RETENTION`

The minimum is 1 hour, and ATC won't start below it. Rows that a live replica hasn't broadcast yet are kept however old they are. See [ADR-0007](../architecture-decisions/0007-outbox-retention-policy.md).

## Runner pools and hot-reload

Declare each pool's capacity so the dashboard can show how full it is:

```yaml
runnerPools:
  - labels: [self-hosted, linux, x64]
    capacity: 10
  - labels: [ubuntu-latest]
    capacity: null # no limit
```

`capacity` is required, so leaving it out can't be mistaken for "no limit". Label order doesn't matter, and two pools can't have the same labels.

Changes take effect without a restart, usually within 90 seconds. Most of that is Kubernetes updating the mounted file. If the new config is invalid, ATC keeps the old pools and shows an error in the UI.

The chart mounts the ConfigMap as a directory. Don't change it to a `subPath` mount, because Kubernetes never updates those.

## Authentication

`auth.mode: none`, the default, leaves the dashboard open to anyone who can reach it. Put it on a private network or behind an authenticating proxy.

`auth.mode: github` has users sign in with GitHub and shows them only repositories they can access. It requires Postgres, `auth.github.clientId`, `auth.github.publicOrigin`, and a client secret in `existingSecret.authGithubClientSecret`. The client secret can't be set as a plain value, and rendering fails when a required setting is missing.

The [authentication guide](../operator/authentication.md) covers setup for both.

## Network access

The chart can create an `Ingress` or a Gateway API `HTTPRoute`. Both are off by default.

`networkPolicy.enabled` adds a NetworkPolicy. Before you turn it on:

- **Add a rule for Postgres.** The defaults allow DNS and outbound HTTPS only, because the chart can't know where your database is.
- **Add a rule for your collector** if you use OpenTelemetry on a port other than 443.
- **Narrow the inbound rule.** By default any namespace can connect.
- **Check that your cluster enforces NetworkPolicy.** Some network plugins ignore it.

An empty list and null mean different things. `ingress: []` blocks all inbound traffic, and `ingress: null` places no limit on it. `egress` works the same way.

## Autoscaling and disruption budgets

With `autoscaling.enabled`, the autoscaler sets the replica count and `replicaCount` is ignored. Each utilization target needs a matching resource request, and rendering fails without it. Kubernetes can't calculate utilization without a request, so it would never scale.

`podDisruptionBudget.enabled` keeps replicas available while nodes drain. The default, `minAvailable: 1`, suits two replicas. With three or more, use `maxUnavailable: 1`. You can set only one of the two.

## Graceful shutdown

```mermaid
sequenceDiagram
    participant K as Kubernetes
    participant A as ATC
    participant C as Clients
    K->>K: remove pod from Service
    K->>A: preStop sleep (5 s)
    K->>A: SIGTERM
    A->>A: /readyz returns 503
    A->>C: close WebSockets (1001)
    C->>K: reconnect to another replica
    A->>A: stop tasks, flush telemetry
```

The sleep gives load balancers time to stop sending traffic to the pod. It uses Kubernetes' built-in sleep action because the image has no shell. Set `shutdown.preStopSleepSeconds: 0` to skip it.

ATC normally stops within a second or two. If every step runs into its timeout, it takes about 20 seconds. Keep `shutdown.terminationGracePeriodSeconds` at least 20 seconds longer than the sleep. The chart doesn't check this.

`/healthz` returns 200 throughout, so Kubernetes doesn't restart a pod that's shutting down.

## OpenTelemetry

Set `otel.enabled: true` and point `otel.endpoint` at a collector that accepts OTLP over HTTP. gRPC isn't supported, and the chart doesn't install a collector.

The chart adds the pod, namespace, and node names to all telemetry. Values in `otel.resourceAttributes` come after them, so yours win. A ratio sampler also needs `otel.samplerArg`.

## Grafana dashboard

Turn on `grafanaDashboard.enabled` to create a ConfigMap that the kube-prometheus-stack sidecar picks up. For grafana-operator, also turn on `grafanaDashboard.grafanaOperator.enabled`.

The dashboard assumes two things about your metrics:

- **Pods are labeled `k8s_pod_name`.** Grafana Alloy adds this label when `resource_to_telemetry_conversion` is on. If yours is `pod`, change the `pod` variable and the panel queries.
- **Histograms are native.** See [Histogram aggregation](metrics.md#histogram-aggregation).

## Pod security

The defaults meet Kubernetes' restricted Pod Security Standard. You can override them in `values.yaml`.

## Chart tests

`just helm-unittest` runs the chart's unit tests. Test security settings, both sides of each condition, every `fail` message, and names that must match across templates. Skip tests that only repeat a template's static content.
