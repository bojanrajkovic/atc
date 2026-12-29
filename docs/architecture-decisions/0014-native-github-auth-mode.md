# 0014: GitHub login

**Status:** Accepted (2026-07-03, amended 2026-07-05)

## Context

ATC could be left open or placed behind a proxy. A proxy can say who a user is, but not which repositories they can access. Only GitHub knows that.

## Decision

### 1. ATC handles GitHub login itself, as an option

`auth.mode = "github"` adds a login flow, sessions, and filtering by repository. No login remains the default, and proxies still work.

### 2. Login uses its own GitHub App

The app can read only repository metadata. Webhooks stay separate. Using one app for both would give every user's token access to Actions data. A GitHub App also has only one webhook URL, so each ATC installation would need its own app.

A signed-in user sees a repository that sends webhooks to ATC if either is true:

- The repository is public.
- The app is installed on it, and the user has access to it.

Anyone can read a public repository on GitHub, so ATC shows it to every signed-in user.

ATC checks whether a repository is public with an unauthenticated request. GitHub Apps can't use their client secret for these requests, and an installation token works only where the app is installed. The limit of 60 requests an hour is enough for the number of repositories a typical installation has.

The check reads `visibility`, not `private`, so that internal repositories on GitHub Enterprise are handled correctly.

### 3. Access is based on the numeric repository ID

Names change when a repository is renamed or transferred, and a deleted repository's name can be reused. The ID never changes.

### 4. ATC stores no GitHub tokens

ATC uses the token once, to read the user's repositories, and discards it. When that list is older than `repo_auth_ttl`, the browser signs in again without asking the user, as long as they're signed in to GitHub.

Storing refresh tokens would keep sessions alive for longer. It would also need encryption, key rotation, and handling for concurrent refreshes and revoked tokens. ATC gets its data from webhooks, so it has no other use for a token. Refresh tokens could be added later without changing the rest.

### 5. Sessions are random cookies, stored as hashes in Postgres

The cookie is `HttpOnly`, so scripts can't read it, and browsers send it with both page and WebSocket requests. A browser can't set headers on a WebSocket. A JWT would have to go in the URL, where logs record it, or in storage that scripts can read.

Login requires Postgres, so there's only one session store to maintain.

## Accepted risk

All clients share one event sequence. A user can notice a skipped number and guess that something happened in a repository they can't see. They learn nothing else. Separate numbering for each user would stop clients from reconnecting to any replica.

## Consequences

- A private repository that sends webhooks but doesn't have the app installed is invisible to everyone who signs in.
- If a user's GitHub session has also expired, they have to sign in by hand. For an unattended display, use a private network without login.
- Other identity providers still need a proxy.
