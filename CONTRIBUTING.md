# Contributing to ATC

## Set up

Install [mise](https://mise.jdx.dev) and [Docker](https://www.docker.com) (or [OrbStack](https://orbstack.dev) on macOS), then run:

```bash
git clone git@github.com:bojanrajkovic/atc.git
cd atc
mise install                    # installs just and the other tools
mise exec -- just setup                      # installs packages and git hooks
(cd frontend && pnpm build)     # the backend embeds this build
just dev                        # backend and frontend dev servers
```

`mise` installs every other tool from `.mise.toml`. Run `just` to see all commands. On a Mac, `just test` also needs macOS 26 and Xcode 26, because it tests the menu bar app. Git worktrees need their own `just setup` and frontend build.

## Test

```bash
just test       # backend and frontend tests, plus the menu bar app's tests on a Mac; needs Docker
just test-e2e   # Playwright tests
```

The pre-push hook doesn't run the Playwright tests. Run them when you change `connection.ts`, a store, or a type that the server sends to the frontend.

Backend tests share one Postgres container, `atc-test-pg`, and each test creates its own database in it. The container keeps running between test runs. Remove it with `just cleanup-test-pg`.

With OrbStack, tell the tests where Docker is:

```bash
export DOCKER_HOST=unix://$HOME/.orbstack/run/docker.sock
```

## Develop with Postgres or tracing

`just dev` stores state in memory. GitHub login needs Postgres:

```bash
just pg-dev-up
ATC_DATABASE_URL=postgres://postgres:postgres@localhost:5432/postgres just dev
```

To see traces and metrics, start Grafana and point ATC at its collector. Grafana runs at <http://localhost:3000>.

```bash
just otel-dev-stack
OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4318 just dev
```

Stop them with `just pg-dev-down` and `just otel-dev-stack-stop`.

## Change SQL

`sqlx` checks queries at compile time against the cache in `backend/.sqlx/`, so CI builds without a database. Regenerate the cache when you change a query or a migration, and commit it with that change:

```bash
just pg-dev-up
cd backend
export DATABASE_URL=postgres://postgres:postgres@localhost:5432/postgres
cargo sqlx migrate run --source crates/atc-store-pg/migrations
cargo sqlx prepare --workspace -- --tests
```

## Commits

Use [Conventional Commits](https://www.conventionalcommits.org/) with any scope. A hook checks the format. Make each commit one logical change.

The type decides the release:

| Type | Release |
|------|---------|
| `feat!:` or a `BREAKING CHANGE:` footer | Major |
| `feat:` | Minor |
| `fix:`, including `fix(deps):` for runtime dependencies | Patch |
| `chore:`, `docs:`, `test:`, and others | None |

**Close every parenthesis on the line that opens it.** release-please reads `name(` in a commit body as the start of a scope. If the line ends before the `)`, it drops the whole commit from the changelog and the version bump, without an error. This applies to PR descriptions too. See [release-please#2564](https://github.com/googleapis/release-please/issues/2564).

## Pull requests

PRs are squash-merged, so the PR title and description become the commit on `main`. Write them for someone reading `git log` months later.

- **Title:** a Conventional Commit that describes the whole change.
- **Description:** start with a sentence or two on what changed and why, without a `## Summary` heading. Use `## <Subsystem>` headings if the change needs them. Update the description if review changes the design.
- **Test plan:** post it as a PR comment, not in the description.

When a review finds a bug, look for the same mistake elsewhere and fix those places too.

## Releases

release-please keeps a release PR open. Merging it tags the version. The tag starts a workflow that builds and publishes the binaries, menu bar app, container image, and Helm chart. See [`docs/architecture/release-pipeline.md`](docs/architecture/release-pipeline.md).
