# Release pipeline

release-please collects changes into a release pull request. Merging it creates a tag, which starts the workflow that builds and publishes everything.

```mermaid
flowchart TD
    M[Commits on main] --> RP["release-please opens<br/>or updates the release PR"]
    RP --> H[Someone merges it]
    H --> T["Tag, GitHub Release, and changelog"]
    T --> F[Build frontend]
    F --> B["Build binaries<br/>Linux x86_64 and arm64, macOS arm64"]
    B --> C[Build container images]
    C --> MM[Combine into one multi-arch image]
    MM --> O["Publish Helm chart<br/>GHCR and GitHub Pages"]
    T --> A["Build, sign, and notarize<br/>the menu bar app"]
```

[ADR-0011](../architecture-decisions/0011-release-toolchain.md) explains the choice of tools.

## Versions

The binaries, menu bar app, image, and chart share one version. `feat` raises the minor version, `fix` the patch version, and a breaking change the major version. Other commit types don't cause a release.

release-please treats the repository as one package. Separate packages would all try to create the same `v<version>` tag, and only the first would succeed.

release-please can't update `Cargo.lock`, so a `refresh-lockfile` job updates it and commits it to the release PR. Without that, `cargo build --locked` fails.

release-please and the `refresh-lockfile` job both use a GitHub App token. GitHub doesn't start workflows for commits made with `GITHUB_TOKEN`, so the release PR would have no CI.

## Building

- **Every platform builds on its own architecture.** `aws-lc-sys` fails to link against musl when cross-compiled, and emulation is several times slower.
- **Container images reuse the Linux binaries.** `Dockerfile.release` only copies one in. The main `Dockerfile` builds from source, for anyone building their own image.
- **Release builds run without caches.** A pull request could have written to the cache, and the workflow would then sign artifacts built from that content.
- **The job that signs the menu bar app has its own GitHub environment.** The `macos-signing` environment stores the Developer ID certificate and the notary key, and only `v*` tags can use it. Jobs that run on pushes to `main` use the `release` environment, so they could read the certificate if it were stored there.
- **The checkout includes full git history.** The binary reads its version from `git describe`.

## Verifying a download

The binaries, the menu bar app, the container image, and the chart on GHCR have Sigstore attestations. An attestation records the workflow run and commit that built the artifact. To verify one, run:

```bash
gh attestation verify <file> -R bojanrajkovic/atc
```

The chart on GitHub Pages isn't attested. It's there for people who can't sign in to GHCR.

Attestations name the repository, so renaming or moving it breaks verification of older releases.

## Release candidates

Push a tag with a hyphen, such as `v1.0.0-rc1`, to build a release candidate. The workflow creates its GitHub Release, because release-please doesn't handle these tags. It builds and attests the binaries, the menu bar app, and the images as usual.

It doesn't publish the chart. The chart's version comes from `Chart.yaml`, which still holds the last stable version, so publishing would overwrite that release on GHCR.

If a stable tag has no GitHub Release, the workflow fails. That means someone pushed the tag by hand, or release-please broke.
