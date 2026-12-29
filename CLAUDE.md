# ATC

ATC (Actions Traffic Control) is a real-time GitHub Actions dashboard. A Rust server takes GitHub webhooks, stores run and job state, and streams changes over WebSocket to a React app embedded in its binary. State lives in Postgres, or in memory for development.

Read the `CLAUDE.md` in the directory you're changing. It lists mistakes that the compiler and linters don't catch.

## Layout

| Path | Contents |
|------|----------|
| `backend/crates/atc-core` | Domain types and pure state transitions. No I/O. |
| `backend/crates/atc-github` | Webhook signature checks and parsing. |
| `backend/crates/atc-wire` | Types sent to the frontend, exported to TypeScript. |
| `backend/crates/atc-persist` | The `PersistentStore` trait. |
| `backend/crates/atc-store-mem`, `atc-store-pg` | The two stores. |
| `backend/crates/atc-server` | The HTTP server, and the only executable. |
| `frontend/` | React 19 app. `.impeccable.md` holds its design rules. |
| `menubar/` | macOS menu bar app, a Swift package. |
| `deploy/helm/atc/` | Helm chart. |
| `docs/architecture/` | How each part works and why. |
| `docs/architecture-decisions/` | Decisions and the options they rejected. Read these before changing storage, retention, or auth. |
| `docs/operator/` | Running ATC in production. |

## Working here

- `just` shows every command. `just lint`, `just check`, and `just test` cover the backend and frontend, and the first two also cover the chart. The menu bar app's commands start with `just menubar` and need a Mac. On a Mac, `just test` also tests the app.
- Run `just setup` in a new clone or worktree. Then run `pnpm build` in `frontend/`, because the backend embeds `frontend/dist` and won't compile without it.
- Run backend tests with `cargo nextest run -p <crate> <filter>`. They need Docker. Playwright tests run only under `just test-e2e` and in CI, not in the pre-push hook.
- After changing an exported Rust type, run `just types`. Never edit `frontend/src/lib/types/generated/`.
- After changing SQL or a migration, regenerate `backend/.sqlx/`. `CONTRIBUTING.md` has the steps.
- Prefer a well-maintained library to hand-written code. A smaller dependency list isn't a goal here.
- Before building, show the design: the types, the interfaces, and what's out of scope. Ask when the scope is unclear.

## Commits and pull requests

- Use Conventional Commits. The PR title and body become the squash commit on `main`, so follow `CONTRIBUTING.md` § "Pull requests" when you write them.
- Close every parenthesis on the line that opens it, in commit and PR bodies. Otherwise release-please silently leaves the change out of the changelog and version bump.

## Docs

- When a change alters behavior that a doc describes, update the doc in the same PR.
- Document reasons, operator settings, failure behavior, and traps. Leave out what a reader can learn from the code, and history such as plan phases or acceptance-criteria numbers.
- When someone makes a mistake that nothing warned them about, add it to that directory's `CLAUDE.md`. Each `CLAUDE.md` needs an `AGENTS.md` symlink beside it.
