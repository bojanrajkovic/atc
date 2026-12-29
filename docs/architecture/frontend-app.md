# Frontend app

The frontend is a React single-page app. It keeps runs and jobs in memory, updates them from a WebSocket, and works out everything it shows from that state. The build output is embedded in the server binary. [ADR-0015](../architecture-decisions/0015-react-frontend.md) and [ADR-0012](../architecture-decisions/0012-frontend-stack.md) cover the choice of tools, and [`.impeccable.md`](../../.impeccable.md) has the design rules.

```mermaid
flowchart LR
    S["GET /v1/state"] --> R[Runs store]
    W["/v1/ws"] --> B["Buffer until<br/>snapshot loads"] --> D["Dispatcher<br/>one flush per frame"] --> R
    R --> K[Kanban columns]
    R --> P[Runner pool stats]
```

The dispatcher collects events and applies them as one store update per animation frame, so a burst of events causes one render.

## Connection

The client opens the WebSocket before it fetches the snapshot, so it can't miss events in between. [Snapshot and stream](backend-server.md#snapshot-and-stream) describes how the two combine. Every reconnect repeats the whole process and replaces the old state.

```mermaid
stateDiagram-v2
    [*] --> Connecting
    Connecting --> Connected: snapshot loaded
    Connecting --> Unauthenticated: 401
    Connected --> Reconnecting: connection lost
    Reconnecting --> Connected: snapshot loaded
    Reconnecting --> Unauthenticated: 401
    Reconnecting --> Disconnected: 10 attempts failed
    Disconnected --> Reconnecting: user clicks reconnect
    Unauthenticated --> Reconnecting: signed in
```

Retries back off exponentially, and a successful connection resets the count.

During the first attempt, the app shows a skeleton in place of the runner cards and the board. If that attempt fails, the board shows "Connecting…" instead, because a skeleton would suggest that the data is about to appear.

Browsers don't report the HTTP status of a failed WebSocket upgrade. When one fails, the client requests `/v1/state` to find out whether it was a 401 or an outage. The request has a 5-second limit, and anything but a 401 counts as an outage.

On a 401, the client clears all runs before it shows the login screen. The user may have lost access to what was on screen.

## Signing in

When `authReason` is set, the login screen replaces the dashboard and tries to sign in through a popup. If the user is still signed in to GitHub, this finishes without any input.

```mermaid
flowchart TD
    A[401] --> P{Did the popup open?}
    P -->|yes| M[Popup announces success] --> R[Reconnect]
    P -->|yes| X[User closes it] --> L[Login screen stays]
    P -->|no| Q{Why the 401?}
    Q -->|stale_authorization| F[Redirect the whole page]
    Q -->|auth_required| L
```

- **Only a stale session redirects on its own.** It lets an unattended dashboard recover. A new visitor would be sent to GitHub without warning, and the back button would send them there again.
- **The popup must open before the client sends any request.** Browsers allow a popup only shortly after a click, and may block one that waits for a request. The automatic attempt opens its popup in a microtask. In development, React's Strict Mode runs the effect twice, and it cancels the first run before that run's microtask opens a popup.
- **The popup reports back over a `BroadcastChannel`.** Visiting GitHub can cut the link between a popup and the page that opened it.
- **The client waits one second after the popup closes.** The popup closes right after it sends its message, so the message can arrive second.
- **The sign-in button always works.** Clicking it cancels an open popup first. The server keeps one login flow per browser, so two at once would break each other.

The name and logout button come from `/v1/auth/me`, fetched once after the first connection. When login is off, that route returns 404 and neither appears.

## Stores

The stores are Zustand stores created outside React, so the WebSocket client can write to them. Components read them with `useStore` and a selector, and re-render only when the selected value changes.

| Store | Holds |
|---|---|
| Connection | Connection status, sign-in state, server version, config errors |
| Runs | Runs, jobs, and declared pool capacities |
| UI | Theme, density, selection, pool filter, shared clock |
| Palette | Command palette query and recent runs |

The palette store is separate from the UI store because its query changes on every keystroke.

- **Stores hold only what can't be computed.** Hooks and selectors compute columns, pool stats, and job counts from the stores.
- **Updates replace data and never change it in place.** Subscribers compare references, so a changed `Map` with the same identity would look unchanged.
- **Pool stats are computed here, not on the server.** [ADR-0004](../architecture-decisions/0004-frontend-derived-pool-stats.md) explains why. Pools are matched by [`PoolKey`](../architecture-decisions/0001-pool-key-branded-type.md), so label order doesn't matter.
- **Completed runs disappear on their own.** The snapshot includes the display TTL, and the store compares it with the shared clock.
- **Jobs from an earlier attempt are hidden.** Jobs from a later attempt are kept, because they can arrive before their run. See [GitHub re-runs](backend-server.md#github-re-runs).
- **Timestamps sort as strings.** They're all ISO 8601, so parsing isn't needed.
- **One timer updates everything that shows elapsed time.** It updates `nowMs` in the UI store once a second. Components select the formatted text, such as `3m 12s`, so a card re-renders only when its text changes.

## Layout

The board has a row of cards above it. The first card shows how many jobs are waiting for a runner, and each of the others shows one pool. On a wide screen, the cards wrap. They take at most about a third of the window's height, and scroll if they don't fit. On a phone, the cards scroll sideways in one row.

The board shows all three columns when the window is at least 1024 px wide. In a narrower window, the user swipes between columns, and CSS scroll snapping aligns the board to a column when the swipe ends. A small tablet or an unfolded phone shows two columns and the edge of the third. A phone shows one column and the edge of the next.

The first card also shows the longest wait, measured from the job's `createdAt`. GitHub sends a job's `queued` event only after the jobs that it depends on finish, so the wait doesn't include the time those jobs took.

## Dialogs and focus

The command palette and the run dialog can be open together. They're siblings that both render into `<body>`, which matters in three ways:

- **Escape closes the newest one first.** Base UI handles this. In the palette's theme list, Escape goes back to the main list instead.
- **Only the run dialog's backdrop darkens the page.** A CSS rule makes the palette's backdrop transparent. The transparent backdrop still covers the page, because clicking it closes the palette.
- **When the run dialog closes, it looks up the card again to restore focus.** A card is recreated when its run changes column, so a saved element would be gone. The lookup uses the card's `data-run-id`.

Arrow keys move between cards in the kanban. Only one card is in the tab order at a time. Arrow-key navigation stops when a dialog opens, because focus leaves the board. If the focused card disappears, focus moves to the run's new card, or to the first card on the board when the run is gone.

## Deep links

`?run=<id>` opens the run dialog for that run. `uiStore.selectedRunId` is the source of truth, and the URL follows it.

- The URL is read once, after the first snapshot loads. Before that, the store can't tell whether the run exists.
- Until then, nothing writes to the URL. Otherwise the empty selection would erase the link.
- A link to an unknown run is removed with `replaceState`. `pushState` would trap the back button.
- Run IDs are compared as `bigint`. They can be too large for a JavaScript number, and comparing URL strings would add false history entries.

## Job timeline

The run dialog shows each job as a bar on one time axis. The dashed part is the time the job waited to start, and the solid part is the time it ran. The user can open a job to see its steps. A job starts open if it failed, if it's the run's only job, or if the user picked it in the command palette.

- The axis starts when the first job was created. For a completed run, it ends when the last job ended. Otherwise, it ends at the current time.
- Jobs are in the order they were created, so rows don't move while the user reads them.
- GitHub sets a start time even on a job that's still waiting, so the timeline uses the job's status to tell whether it started.
- GitHub reports that some skipped jobs ended before they started. The timeline shows each of those jobs as a thin mark.
- When a run is cancelled, GitHub doesn't send an event for its queued jobs. The timeline shows each of those jobs as waiting until the run's last job ended.

## Notices

A button beside the connection light shows how many notices there are and opens a list of them. It's hidden when there are none.

- **New version.** The server sends its version on every connection. If it changes, the page reloads after 30 seconds. The list opens by itself to warn the user, and its **Refresh now** button reloads the page immediately. Closing the list doesn't stop the reload.
- **Config error.** The server reports a rejected config reload. The list shows the latest error for 60 seconds.

## Screen readers

An ARIA live region announces run changes. Up to three changes in one flush are read out one by one. More are collected for 200 ms and summarized, such as "5 runs queued, 2 completed".

Snapshots are never announced, so connecting doesn't read out every run. Notices have their own live region, so they don't interrupt run announcements.

## Colors

One CSS variable, `--hue`, sets the theme. Surfaces, text, and borders derive from it in OKLCH, where equal lightness values look equally bright. Status colors have fixed hues, so red means failure in every theme.

A test checks every status color against its background, in each theme and mode. The build fails if any contrast ratio is below 4.5:1, the WCAG AA minimum.

## Tests

| Kind | Runs in | Use for |
|---|---|---|
| Unit | Vitest with jsdom | Stores, sorting, formatting |
| Browser | Vitest with Chromium | Animation, computed styles |
| End to end | Playwright | Full flows with a mocked server |

- Build test data with the factories in `src/lib/test-utils/factories.ts`. When a type gains a field, only the factory needs to change.
- Import `app.css` in a browser test that checks computed styles.
- Call `resetStores` from `src/lib/test-utils/store.ts` between tests. Tests in the same file share the stores.
- In Playwright specs, import by relative path, because `@/` doesn't resolve there. Start with `setupMockedPage`, and serialize snapshots with `bigintReplacer`.
- One browser test counts renders during a burst of events and can fail the build. The Playwright performance trace is for information only.
