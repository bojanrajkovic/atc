# Helm chart

`docs/architecture/deployment.md` explains the settings. `just helm-unittest` runs the chart tests, and `just helm-check` validates the rendered manifests.

## Sharp edges

- Mount a hot-reloaded ConfigMap as a directory. Kubernetes never updates a `subPath` mount.
- Test security settings, both sides of each conditional, every `fail` message, and names that must match across templates. Skip tests that repeat a static field.
