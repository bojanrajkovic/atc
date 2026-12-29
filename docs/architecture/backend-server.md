# Backend server

`atc-server` receives GitHub webhooks, applies them to a store, and sends the changes to browsers. Browsers load a REST snapshot, then follow a WebSocket stream.

```mermaid
flowchart LR
    GH[GitHub webhook] --> V[Verify signature, parse]
    V --> S{Store}
    S -->|Postgres| T["One transaction:<br/>state + outbox row + NOTIFY"]
    T --> D["Drain task<br/>on every replica"]
    D --> B[Broadcast channel]
    S -->|in memory| B
    B --> W[WebSocket clients]
    S --> R["GET /v1/state"]
```

## Domain model

`atc-core` holds the domain types and the functions that apply an event to a run or job. Both stores follow the same rules:

- **Status only moves forward, with two exceptions.** A job that needs approval goes from `Queued` to `Waiting` and back to `Queued` before it starts. A completed run reopens for a [GitHub re-run](#github-re-runs), which the stores handle. A completed job never reopens.
- **Replaying an event is safe.** GitHub redelivers webhooks, so an event that matches the current status is accepted.
- **The first conclusion wins.** A replayed completion doesn't change the recorded conclusion or completion time.

`repo_id` is GitHub's numeric repository ID, which decides who can see a run. It's optional in event envelopes because the outbox can hold rows written before the field existed. If a run has no `repo_id`, the store sets it from the next event that includes one. Jobs have no `repo_id` and use their parent run's.

Events that the staleness sweep creates must include the run's real `repo_id`. Without it, the WebSocket filter hides them from every signed-in user.

## Storage modes

| | Postgres | In memory |
|---|---|---|
| Selected by | `ATC_DATABASE_URL` is set | `ATC_DATABASE_URL` is unset |
| Use | Production | Development and tests |
| Replicas | Any number | One |
| After a restart | State remains | State is lost |

The server exits at startup if the URL scheme is wrong, or if it can't connect, start its listener, or run migrations. If the database fails later, the process stays up and `/readyz` returns 503.

The connection pool waits 5 seconds for a connection instead of sqlx's default 30. During an outage, webhooks then fail quickly with a 503, and someone can redeliver them from GitHub.

## Webhook ingestion

A webhook gets one of these responses:

| Status | Meaning |
|---|---|
| 200 `accepted` | The change is committed. The body includes its `seq`. |
| 200 `rejected` | The change isn't a valid transition, so sending it again won't help. |
| 200 `ok`, `skipped` | A ping, or an event type ATC doesn't use. |
| 400, 401, 422 | A missing header, a body that is too large, a bad signature, or an unreadable payload. |
| 503 | The store failed. |

ATC logs one line for each outcome, with GitHub's delivery ID. There are two exceptions. A request without an `X-GitHub-Event` header isn't logged, and a body that ATC can't read, such as one over 2 MiB, is logged without the ID. Accepted events log at `debug` because there's one for every delivery. The rest log at `info` or above, so the default level shows whether webhooks are arriving.

A job event can arrive before its run's event. The Postgres store then inserts a placeholder run to satisfy the foreign key, and leaves it out of snapshots until the real run event arrives.

## Outbox and drain

In Postgres mode, one transaction updates the current state, inserts an outbox row, and calls `pg_notify`. The outbox row's `seq` orders every event. [ADR-0002](../architecture-decisions/0002-state-externalization-postgres-outbox.md) explains the design.

Every replica runs its own listener and drain. The listener receives each `NOTIFY` and wakes the drain. The drain reads new outbox rows, skips any it has already sent, and broadcasts the rest. The webhook handler never broadcasts directly, so all replicas deliver events the same way.

### Missed notifications

The drain also polls every 5 seconds, so a missed notification delays an event by up to 5 seconds.

A connection can die without closing, and then the listener would wait forever. sqlx can't turn on TCP keepalive, so the listener checks its own connection:

```mermaid
stateDiagram-v2
    Listening --> Listening: NOTIFY received, wake drain
    Listening --> Probing: 30 s without a NOTIFY
    Probing --> Listening: reply
    Probing --> Reconnecting: error, or no reply in 5 s
    Listening --> Reconnecting: recv() error
    Reconnecting --> Reconnecting: failed, retry after 1 s
    Reconnecting --> Listening: LISTEN succeeded, wake drain
```

Two problems remain:

- **A transaction-mode pooler can drop the `LISTEN` registration.** The connection still answers the probe, so ATC doesn't notice. The poll still delivers events. Compare `atc_pg_notify_received_total` with `atc_pg_notify_emitted_total` to detect it.
- **A late commit can be missed.** Postgres assigns `seq` before commit, so a lower number can commit after the drain has read a higher one. The drain goes back for it only when that row's `NOTIFY` arrives. If the `NOTIFY` is lost, connected clients miss the event until they reload the snapshot.

A failed listener doesn't fail `/readyz`, because the poll still delivers events. A stalled drain does.

## Snapshot and stream

A client opens the WebSocket first and buffers what it receives. It then loads the snapshot, drops buffered events at or below `lastSeq`, and applies the rest.

```mermaid
sequenceDiagram
    participant C as Client
    participant A as ATC
    C->>A: GET /v1/ws
    A-->>C: events (buffered)
    C->>A: GET /v1/state
    A-->>C: snapshot with lastSeq
    Note over C: Drop events where seq <= lastSeq,<br/>apply the rest
    A-->>C: live events (applied)
```

`lastSeq` is 0 before any event is committed. In Postgres mode, the snapshot can include changes the drain hasn't broadcast yet. The client applies those events again when they arrive, which has no effect.

`seq` increases but can skip numbers, so a gap doesn't mean a lost event.

A client that falls behind the 256-event broadcast buffer is disconnected. It reconnects and starts from a new snapshot.

## GitHub re-runs

A re-run keeps the same run ID and raises `run_attempt`. The stores compare attempts, and `atc-core` only copies the number. Both stores must behave the same way:

- **A higher attempt replaces the run**, even a completed one, and clears its conclusion and completion time.
- **A lower attempt is rejected.** Otherwise a late `completed` event from attempt 1 could finish attempt 2.
- **Snapshots include jobs from the run's attempt or later.** GitHub sends no run event when a re-run is queued, so attempt 2's jobs can arrive while the run is still on attempt 1. An equality check would hide them.
- **A job from a later attempt ignores its run's display TTL.** The old attempt may have aged out already, and the new job still needs to be visible.

A new attempt doesn't delete the old attempt's jobs. The stores filter them out of snapshots instead, so events can arrive in any order. The frontend applies the same filter.

## Staleness sweep

GitHub sometimes never sends the final webhook for a run or job. Both stores regularly look for runs and jobs that haven't progressed within `staleness_threshold` and complete them with the conclusion `Stale`. Postgres mode sweeps every 5 minutes and in-memory mode every minute.

- A `Waiting` job is swept after a fixed 35 days, because a person can take longer than `staleness_threshold` to approve it.
- A run is swept only when all its jobs are finished. Its `updated_at` doesn't change while a long job runs, so age alone would sweep healthy runs.
- Jobs are swept before runs, so a run can be completed in the same pass as its last job.

Swept runs and jobs go through the normal write path and reach clients as ordinary events. [ADR-0013](../architecture-decisions/0013-staleness-sweep-synthetic-completion.md) covers the design.

## Config reload

ATC watches the directory that holds `ATC_CONFIG_FILE` and reloads `runner_pools` when the file changes. It watches the directory because Kubernetes updates a ConfigMap by swapping a symlink. A `subPath` mount never receives that swap, so reload doesn't work with one.

If the file is invalid, ATC keeps the current pools, and the UI shows an error notice. Every other setting needs a restart, and ATC logs a warning when one of them changes in the file.

## GitHub login

`auth.mode = "github"` adds login, callback, logout, and `/v1/auth/me` routes, and restricts each user to repositories they can see on GitHub. [ADR-0014](../architecture-decisions/0014-native-github-auth-mode.md) has the reasoning, and the [authentication guide](../operator/authentication.md) covers setup.

```mermaid
sequenceDiagram
    participant B as Browser
    participant A as ATC
    participant G as GitHub
    B->>A: GET /v1/auth/github/login
    A-->>B: 302 to GitHub, flow cookie (state + PKCE)
    B->>G: authorize
    G-->>B: 302 to callback with code
    B->>A: GET /v1/auth/github/callback
    A->>G: exchange code for a token
    A->>G: read user and repositories
    A->>A: add public repositories, discard token
    A-->>B: 302 to the original page, session cookie
```

### Sessions

- ATC stores no GitHub tokens. It keeps the list of repository IDs and discards the token when the callback ends.
- The database holds a hash of the session ID, so a leaked dump can't be used to sign in.
- A login flow works once and expires after 10 minutes.
- Signing in again refreshes the existing session only if the GitHub user is the same. Otherwise a second person on a shared browser would inherit the first person's session.
- A refresh doesn't extend the session. The new cookie expires when the database row does.
- Logout has no CSRF token. A forged logout only makes someone sign in again.

### Calls to GitHub

- GitHub returns 200 for a failed token exchange, so ATC checks the body for an `error` field.
- GitHub's REST API rejects requests that have no `User-Agent`.
- ATC follows `Link` headers for up to 500 pages and then returns an error, in case GitHub returns a loop.
- Every signed-in user can see public repositories that send ATC webhooks. Each replica checks visibility with unauthenticated requests and caches the answer for `repo_auth_ttl`. A failed check hides that repository until the next refresh, and login continues.

### Access checks

| Endpoint | Session missing or expired | Repository list older than `repo_auth_ttl` |
|---|---|---|
| `GET /v1/state` | 401 `auth_required` | 401 `stale_authorization` |
| `GET /v1/ws` | 401 `auth_required` | 401 `stale_authorization` |
| `GET /v1/auth/me` | 401 `auth_required` | 200 with `stale: true` |

`/v1/ws` also returns 403 when the `Origin` header doesn't match `public_origin`. Browsers attach cookies to WebSocket requests from any site, so all three checks run before the upgrade.

ATC filters snapshots and events in the request handler, after the store returns them. A run without a `repo_id` is hidden from signed-in users, and so is a job whose run isn't in the snapshot. Events for hidden repositories are dropped from the stream. ATC sends runner pool config and `lastSeq` to every signed-in user.

ATC checks access only when a WebSocket opens. Someone who loses access to a repository keeps receiving its events until that connection closes.

## Supervision and shutdown

One cancellation token stops everything. The server then waits for each part in turn, with a timeout on each:

```mermaid
flowchart LR
    S[SIGTERM] --> W["WebSockets<br/>close with 1001"]
    W --> H[HTTP server]
    H --> T[Store, session, and config tasks]
    T --> P[Process metrics]
    P --> O[Flush OpenTelemetry]
```

OpenTelemetry must stop last. A task still running when it stops loses its final spans and metrics.

If the HTTP server stops before any signal, ATC shuts down the same way. It exits with an error code when the server failed, so Kubernetes restarts it.

Each store starts and stops its own background tasks. [ADR-0006](../architecture-decisions/0006-stores-own-background-task-lifecycle.md) explains why.
