# Authentication

ATC has two modes:

| | `auth.mode = "none"` (default) | `auth.mode = "github"` |
|---|---|---|
| Who signs people in | Your network or proxy | ATC, through GitHub |
| What they see | Everything | Repositories they can access on GitHub |
| Requires | A private network or an authenticating proxy | Postgres and a GitHub App |

Use `github` when people should see different repositories. Use `none` behind a proxy when everyone in your organization can see everything, or when you sign in with something other than GitHub. ATC doesn't support both at once.

## The webhook endpoint

GitHub can't sign in, so `POST /v1/webhooks/github` must stay outside any login. ATC checks each webhook's signature instead.

**Always set `ATC_GITHUB__WEBHOOK_SECRET` before you expose this endpoint.** Without it, ATC skips the signature check and anyone who knows the URL can post fake events.

## GitHub login

### Set up the GitHub App

Create a separate GitHub App for login. Your existing webhooks don't change.

1. Give it one permission: **Metadata, read-only**.
2. Set the callback URL to `<public_origin>/v1/auth/github/callback`.
3. Turn its webhook off.
4. Leave user token expiration on.
5. Install it on every private or internal repository that people should see in ATC.
6. Create a client secret, and note the client ID.

Then configure ATC:

```yaml
auth:
  mode: github
  github:
    client_id: Iv1.abc123
    client_secret: "..." # or ATC_AUTH__GITHUB__CLIENT_SECRET
    public_origin: https://atc.example.com
    repo_auth_ttl: 1h # default
    max_session_ttl: 30d # default
```

`public_origin` is the address people use to reach ATC, with no path. For Helm, see [deployment.md](../architecture/deployment.md#authentication). Changes need a restart.

### Who sees what

ATC only knows about repositories that send it webhooks. Of those, a signed-in user sees:

- every public repository
- private and internal repositories where the app is installed and the user has access

If a private repository is missing, check that the app is installed on it. A public one needs no installation.

When a repository changes between public and private, ATC can take up to `repo_auth_ttl` to notice. Replicas check separately, so they can disagree during that time.

### Sessions

ATC stores no GitHub tokens. It reads the user's repository list at login, then discards the token.

- **After `repo_auth_ttl`, the list is stale** and ATC asks the browser to sign in again. This happens in a popup, or by redirect if the popup is blocked. Users who are still signed in to GitHub don't have to do anything.
- **After `max_session_ttl`, the session ends**, however active it was.

ATC checks access only when a WebSocket opens, so a change takes effect when the client reconnects.

ATC checks the WebSocket's `Origin` header against `public_origin` in this mode. If the dashboard loads but never connects, make sure `public_origin` matches the address in the browser.

## No built-in login

With `auth.mode = "none"`, anyone who can reach ATC can see everything. Choose one of these:

- **A private network**, such as a VPN or Tailscale. The chart's [NetworkPolicy](../architecture/deployment.md#network-access) can restrict traffic further.
- **An authenticating proxy.** The recipes below cover common ones.

Every recipe does the same three things:

1. It lets `/v1/webhooks/github` through without login.
2. It requires login for everything else, including `/v1/ws`.
3. It allows long-lived WebSockets. ATC sends nothing while CI is idle, so a short idle timeout drops the connection.

### Pomerium (recommended)

```yaml
routes:
  - from: https://atc.example.com
    to: http://atc.svc.cluster.local:8080
    path: /v1/webhooks/github # exact match
    allow_public_unauthenticated_access: true

  - from: https://atc.example.com
    to: http://atc.svc.cluster.local:8080
    allow_websockets: true
    idle_timeout: 1h
    policy:
      - allow:
          and:
            - domain: { is: example.com }
```

Set `idle_timeout` on the route. Pomerium's global timeouts don't apply to WebSockets.

See Pomerium's docs on [public access](https://www.pomerium.com/docs/reference/routes/public-access) and [routing](https://www.pomerium.com/docs/capabilities/routing).

### oauth2-proxy

> **Use v7.15.2 or later.** In 7.5.0 through 7.15.1, a client can send an `X-Forwarded-Uri` header that makes any request look like the webhook path, which skips login ([GHSA-7x63-xv5r-3p2x](https://github.com/oauth2-proxy/oauth2-proxy/security/advisories/GHSA-7x63-xv5r-3p2x)).

```bash
oauth2-proxy \
  --provider=oidc \
  --oidc-issuer-url=https://idp.example.com/ \
  --client-id=atc \
  --client-secret=$OAUTH_CLIENT_SECRET \
  --cookie-secret=$OAUTH_COOKIE_SECRET \
  --email-domain=example.com \
  --upstream=http://atc.svc.cluster.local:8080 \
  --skip-auth-route='POST=^/v1/webhooks/github$' \
  --proxy-websockets=true \
  --upstream-timeout=1h \
  --reverse-proxy=true \
  --trusted-proxy-ip=10.0.0.0/8 # your ingress controller's range
```

Behind an ingress, upgrading isn't enough. Do both of these too:

- **Set `--trusted-proxy-ip` to your ingress controller's addresses.** The default trusts everyone.
- **Remove `X-Forwarded-Uri` at the ingress.** In ingress-nginx, use `more_clear_input_headers "X-Forwarded-Uri";`.

Without an ingress in front, leave `--reverse-proxy` off. oauth2-proxy then ignores these headers.

See the [oauth2-proxy configuration docs](https://oauth2-proxy.github.io/oauth2-proxy/configuration/overview).

### Authelia with nginx

```yaml
# Authelia configuration.yml. Rules are checked in order, so keep the bypass first.
access_control:
  default_policy: 'deny'
  rules:
    - domain: 'atc.example.com'
      resources: ['^/v1/webhooks/github([/?].*)?$']
      methods: ['POST']
      policy: 'bypass'
    - domain: 'atc.example.com'
      policy: 'one_factor'
```

```nginx
server {
  listen 443 ssl http2;
  server_name atc.example.com;

  location = /v1/webhooks/github {
    proxy_pass http://atc.svc.cluster.local:8080;
  }

  location / {
    include /config/nginx/snippets/authelia-authrequest.conf;
    proxy_pass http://atc.svc.cluster.local:8080;

    # nginx doesn't forward WebSocket upgrades unless you set all three.
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";

    # The default is 60s.
    proxy_read_timeout 3600s;
  }
}
```

See Authelia's [access control](https://www.authelia.com/configuration/security/access-control/) and [nginx](https://www.authelia.com/integration/proxies/nginx/) docs.

### Authelia with Caddy

```caddyfile
atc.example.com {
  handle /v1/webhooks/github {
    reverse_proxy atc.svc.cluster.local:8080
  }

  handle {
    forward_auth authelia.svc.cluster.local:9091 {
      uri /api/authz/forward-auth?authelia_url=https://auth.example.com/
      copy_headers Remote-User Remote-Groups Remote-Email Remote-Name
    }
    reverse_proxy atc.svc.cluster.local:8080
  }
}
```

Caddy forwards WebSockets without a timeout. Don't add `read_timeout` or `write_timeout`, which would disconnect quiet dashboards.

See Caddy's [`forward_auth`](https://caddyserver.com/docs/caddyfile/directives/forward_auth) and [Authelia's Caddy guide](https://www.authelia.com/integration/proxies/caddy/).

### Cloudflare Access

Create two applications. Cloudflare uses the more specific path first.

| Path | Action |
|---|---|
| `atc.example.com/v1/webhooks/github*` | Bypass, for everyone |
| `atc.example.com/*` | Allow, with your identity rules |

Don't add a bypass for `/v1/ws`. It would make the live event stream public.

When the Access cookie expires, an open dashboard keeps working until its connection drops. After that it can't reconnect until someone reloads the page. A client that isn't a browser needs a Cloudflare service token.

See [Cloudflare Access policies](https://developers.cloudflare.com/cloudflare-one/policies/access/).

### Other proxies

- **Traefik:** use one router for the webhook path and one for everything else, and attach the auth middleware to the second.
- **Envoy Gateway:** use one `HTTPRoute` for the webhook path and one for everything else, and target the `SecurityPolicy` at the second. The chart can't set annotations on its `HTTPRoute`.
- **Istio:** use an `AuthorizationPolicy` with one path match for the webhook endpoint and one for everything else.

If your proxy can't set rules by path, create a second Ingress without login for the webhook path only.

### Check the `Origin` header

With `auth.mode = "none"`, ATC doesn't check where a WebSocket request comes from, and most proxies don't either. A malicious page could then open `/v1/ws` with a signed-in user's cookies and read the event stream.

To prevent that, reject other origins at the proxy:

- **nginx:** `if ($http_origin !~ "^https://atc\.example\.com$") { return 403; }`
- **Caddy:** `@badorigin not header_regexp Origin "^https://atc\.example\.com$"`, then `respond @badorigin 403`

Apply the rule to `/v1/ws` only. Browsers don't send `Origin` on ordinary page loads.

Set the proxy's session cookie to `SameSite=Lax`. Some browsers don't send a `Strict` cookie with the WebSocket request, and the connection then fails.

## What ATC doesn't do

- **Sign in with other identity providers.** Use a proxy.
- **Log who viewed what.** Use your proxy's access logs. In `github` mode, ATC logs logins and rejected requests.
