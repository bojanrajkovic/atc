# CI pipeline

`ci.yml` runs the checks that decide whether a pull request can merge. `zizmor.yml` scans the workflow files for security problems and reports to the Security tab. The [release pipeline](release-pipeline.md) runs separately, on tags.

```mermaid
flowchart LR
    PR[Pull request] --> C{Which paths changed?}
    C -->|backend| B[Rust checks] --> BR[Backend Result]
    C -->|frontend| F[React checks] --> FR[Frontend Result]
    C -->|deploy/helm| H[Chart checks] --> HR[Helm Result]
    C -->|menubar| M[Swift tests and build] --> MR[Menu Bar Result]
    PR --> P[Title and dependency review]
```

A pull request runs only the jobs for the parts it changes. Each part ends in a `Result` job, which passes when its checks passed or were skipped. Branch protection requires the `Result` jobs, so a frontend change doesn't wait on Rust checks that never ran. A push to `main` runs everything.

Runner images are pinned to a version, so an OS upgrade shows up as a diff.

## Backend job

The order and flags work around the limits of GitHub's runners:

- **`mold` links the test binaries.** `lld` ran out of memory and crashed.
- **A first step deletes preinstalled software**, because the coverage build fills the disk otherwise.
- **The type export check runs before coverage.** Coverage can then reuse its compiled dependencies. The other order rebuilds everything.
- **Tests run under `cargo test`, not nextest.** Nextest starts a process per test. With coverage on a small runner, that takes longer than it saves. Local runs use nextest.
- **`--locked` is on every cargo command**, so a `Cargo.toml` change without its lockfile update fails.

Clippy and the tests use a stub `frontend/dist`, so they don't need a frontend build.

### Shared Postgres container

Integration tests share one container, `atc-test-pg`, because starting Postgres is the slowest part of a test. Each test creates its own database in it. Tests don't roll back a shared transaction, because many of them check what a second connection can see.

Several test processes can try to create the container at once, or connect before Postgres is ready, so the helper retries both.

The container keeps running after local tests. `just cleanup-test-pg` removes it.

## Helm jobs

- **`helm-lint`** runs `helm lint` and the unit tests.
- **`helm-validate`** renders the chart with each values file in `deploy/helm/atc/tests/` and checks the output against the oldest and newest supported Kubernetes schemas. To cover a new feature, add a `values-*.yaml` file there.
- **`helm-install`** installs the chart in a kind cluster and waits for the pods to become ready. It catches problems that schemas can't, such as an image that won't start.

## Dependency updates

Renovate opens the update pull requests. `renovate.json` extends a shared config and explains each exception. Two kinds need a manual merge:

- **OpenTelemetry crates** update together, because their 0.x releases break each other.
- **The Rust toolchain** updates `.mise.toml` and the `Dockerfile` together.

Runtime dependency updates use `fix(deps)` and cause a patch release. Tooling updates use `chore(deps)` and don't cause a release.

## Tool versions

`.mise.toml` pins the tools. CI jobs set `install: false` and install only what they need, because a full install includes the Rust toolchain.
