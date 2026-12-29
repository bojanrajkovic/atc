# Menu bar app

ATC Menubar is a macOS app that shows the number of running and queued jobs in the menu bar. Its popover lists recent jobs, and clicking one opens it on GitHub. The code is a Swift package in `menubar/`, with no Xcode project.

## Install

Download `ATCMenubar-<version>-macos-arm64.zip` from the [latest release](https://github.com/bojanrajkovic/atc/releases/latest), unzip it, and move the app to `/Applications`. The app is signed and notarized. It needs macOS 26 and a Mac with Apple silicon.

## Build and run

```bash
just menubar run       # debug build, then launch
just menubar test      # unit tests
just menubar install   # release build into /Applications
TEAM_ID=XXXXXXXXXX just menubar dist 1.2.3   # zip of the signed, notarized app in menubar/dist/
```

The app asks for the server's URL on first launch. The gear button changes it later.

A copy in `/Applications` adds itself to the login items the first time it runs. It does this only once, so if you remove it from the login items, it stays removed.

`just menubar dist` needs a Developer ID Application certificate for `TEAM_ID` and notary credentials in the keychain profile named by `NOTARY_PROFILE`. The release workflow uses an App Store Connect API key instead of a keychain profile, and sets `NOTARY_KEY` to the path of the key file.

## Staying up to date

The app doesn't apply events itself. Each committed-event message on the WebSocket tells it to fetch `/v1/state` again, so only the server turns events into state. Messages that arrive close together cause one fetch.

```mermaid
sequenceDiagram
    participant App
    participant ATC
    App->>ATC: GET /v1/state
    ATC-->>App: snapshot, or 401
    App->>ATC: open /v1/ws
    ATC-->>App: hello
    App->>ATC: GET /v1/state
    loop while connected
        ATC-->>App: event
        App->>ATC: GET /v1/state
    end
```

The first fetch detects a 401, which a failed WebSocket upgrade doesn't report. The second runs once the stream is open, so nothing is missed in between.

ATC sends nothing while CI is idle. The app pings every 15 seconds to tell a quiet server from a dead connection.

## Sign-in

ATC sets its session cookie only at the end of the browser login. The app runs that login in a web view, then copies the cookie to its own requests. It also sets the `Origin` header on the WebSocket, which ATC checks.

ATC's session needs a refresh about once an hour. On a 401, the app repeats the login in a hidden window, which works without input while GitHub still has the user signed in. After 15 seconds without success, it shows "Signed out" and waits for a click.

## Connection states

| Dot | State | Meaning |
|---|---|---|
| Green | Live | The server answered in the last 30 seconds. |
| Yellow | Stale | Connected, but silent for 30 seconds. After 60, the app reconnects. |
| Orange | Connecting | Retrying, with waits that grow from 1 to 30 seconds. |
| Red | Signed out | Waiting for the user to sign in. |
| Gray | No server | No URL is set. |

Jobs stay listed while the app is disconnected. Clicking the dot reconnects or signs in.

## Design

The app uses the colors and status shapes from [`.impeccable.md`](../../.impeccable.md). `ATCKit` converts the OKLCH values at run time, so `Palette.swift` can be compared with that file directly. Animations stop when Reduce Motion is on.
