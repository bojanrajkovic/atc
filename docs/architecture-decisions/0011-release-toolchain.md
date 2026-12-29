# 0011: release-please and GitHub Actions for releases

**Status:** Accepted (2026-05-23, amended 2026-06-04 and 2026-12-29)

## Context

A release includes binaries for three platforms, a macOS menu bar app, a container image, and a Helm chart. They need one version and a changelog. Commits already follow Conventional Commits.

## Decision

**release-please manages versions.** It keeps a release pull request open with the next version and the changelog. Merging it creates the tag, which starts the build. Someone reviews every release before it ships.

**The repository is one package with one version.** The Rust crates aren't published separately, so they don't need their own versions. The chart uses the same version, so its default image tag always exists.

**Sigstore attests the binaries, menu bar app, image, and chart.** Users can check where an artifact came from. Sigstore signs with short-lived certificates, so we don't have to manage a signing key.

**Apple notarizes the menu bar app.** macOS blocks a downloaded app that isn't notarized. Notarization needs a Developer ID certificate and a notary key. Only the job that builds the app can read these secrets.

The [release pipeline](../architecture/release-pipeline.md) doc describes how it runs.

## Rejected alternatives

- **One release-please package per crate, with linked versions.** All of them tried to create the same `v<version>` tag, and only the first succeeded.
- **`cargo-release`** runs on a developer's machine and has no review step.
- **`semantic-release`** is built for Node, and would need plugins for Cargo and Helm.
- **Our own scripts** would need maintenance for every new artifact.
- **Manual tags** let versions and changelogs drift.

## Consequences

- A change to any part releases everything.
- release-please needs a GitHub App token, because GitHub doesn't run CI on commits made with `GITHUB_TOKEN`.
