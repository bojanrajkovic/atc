# Multi-replica smoke test

This test checks that a webhook sent to one replica reaches clients on every replica. Run it when you first scale past one replica, or when clients on some replicas miss events.

It needs `kubectl`, `helm`, `node`, `curl`, `jq`, and a test cluster such as kind. `auth.mode` must be `none`, because the test reads `/v1/state` without signing in.

## Set up

Skip this if ATC is already running with two replicas.

```bash
kubectl run pg --image=postgres:18-alpine --port=5432 --expose \
  --env=POSTGRES_USER=atc --env=POSTGRES_PASSWORD=atc --env=POSTGRES_DB=atc
kubectl wait --for=condition=Ready pod/pg --timeout=120s

helm install atc deploy/helm/atc \
  --set replicaCount=2 \
  --set config.databaseUrl=postgres://atc:atc@pg:5432/atc
kubectl rollout status deploy/atc
```

This database is for testing only. It loses its data when the pod stops.

## Run the test

Save a real `workflow_run` payload from your webhook's **Recent Deliveries** page on GitHub, and set `PAYLOAD` to its path. If ATC has a webhook secret, also set `SECRET`.

```bash
#!/usr/bin/env bash
set -euo pipefail

: "${PAYLOAD:?set PAYLOAD to a captured workflow_run payload}"
logs=$(mktemp -d)
trap 'kill $(jobs -p) 2>/dev/null || true' EXIT

# Connect to each replica separately.
mapfile -t pods < <(kubectl get pod -l app.kubernetes.io/name=atc -o name)
(( ${#pods[@]} >= 2 )) || { echo "FAIL: need two replicas" >&2; exit 1; }
kubectl port-forward "${pods[0]}" 8081:8080 >"$logs/pf-a" 2>&1 &
kubectl port-forward "${pods[1]}" 8082:8080 >"$logs/pf-b" 2>&1 &
for port in 8081 8082; do
  curl -fsS --retry 10 --retry-connrefused --retry-delay 1 \
    "http://localhost:$port/readyz" >/dev/null
done

node scripts/ws-tap.js ws://localhost:8081/v1/ws >"$logs/a" &
node scripts/ws-tap.js ws://localhost:8082/v1/ws >"$logs/b" &
sleep 2

# Send the webhook to the first replica only.
headers=(-H "X-GitHub-Event: workflow_run")
if [[ -n "${SECRET:-}" ]]; then
  signature=$(openssl dgst -sha256 -hmac "$SECRET" "$PAYLOAD" | awk '{print $NF}')
  headers+=(-H "X-Hub-Signature-256: sha256=$signature")
fi
response=$(curl -fsS "${headers[@]}" --data-binary "@$PAYLOAD" \
  http://localhost:8081/v1/webhooks/github)
seq=$(jq -r 'select(.status == "accepted") | .seq' <<<"$response")
[[ -n "$seq" ]] || { echo "FAIL: webhook not accepted: $response" >&2; exit 1; }

# The drain polls every 5 seconds, so allow a little longer than that.
sleep 7

for replica in a:8081 b:8082; do
  name=${replica%%:*} port=${replica##*:}
  count=$(grep -cE "\"seq\": ?$seq\b" "$logs/$name" || true)
  last=$(curl -fsS "http://localhost:$port/v1/state" | jq -r .lastSeq)
  if (( count != 1 || last < seq )); then
    echo "FAIL: replica $name got event $seq $count times, lastSeq=$last" >&2
    exit 1
  fi
done
echo "PASS: both replicas delivered event $seq once"
```

To run it again, send the same payload. ATC accepts a repeated status as a new event. It rejects a payload whose status is earlier than the run's current status, so use a payload with the status `completed`.

## If it fails

- **`webhook not accepted: {"status":"rejected"}`:** the run is already further along. Use a payload from another run.
- **One replica got no event:** check that replica's `/readyz`. `drain_stale` means its database reads are failing, so look for errors in its logs. If `atc_pg_drain_passes_total` is flat, its drain task has stopped.
- **Events take about 5 seconds:** notifications aren't arriving. See [listening through PgBouncer](../architecture/deployment.md#listening-through-pgbouncer).
