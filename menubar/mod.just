# Menu bar app recipes. Run them as `just menubar <recipe>` from anywhere in the repository.
# They need macOS and Xcode. `swift build` compiles the app, and build.sh bundles and signs it.

app := "build/ATCMenubar.app"

# List the menu bar app recipes
default:
	@just --justfile "{{ source_file() }}" --list

# Make a debug build in build/
build:
	./build.sh debug

# Make a release build in build/
release:
	./build.sh release

# Make a debug build and open it
run: build
	open {{ app }}

# Run the Swift tests
test:
	swift test

# Make a release build and copy it to /Applications
install: release
	rm -rf /Applications/ATCMenubar.app
	cp -R {{ app }} /Applications/

# Delete the build output
clean:
	rm -rf build .build dist

# `dist` reads these environment variables:
#
#   TEAM_ID         the Apple team ID. The recipe signs with that team's Developer ID
#                   certificate from the keychain.
#   CERT_NAME       the certificate's full name. Set it instead of TEAM_ID.
#   NOTARY_PROFILE  the keychain profile with the notary credentials. Create one with
#                   `xcrun notarytool store-credentials <name> --team-id <team>`.
#   NOTARY_KEY, NOTARY_KEY_ID, NOTARY_ISSUER_ID
#                   the path of an App Store Connect API key file, the key's ID, and the
#                   issuer ID. Set all three to use the key instead of a keychain profile.
#
# The recipe uploads the app to Apple's notary service as a zip. `stapler` then writes the
# notarization ticket into the .app, so the recipe makes a second zip to distribute. notarytool
# can exit 0 when Apple rejects the app, so the recipe looks for `status: Accepted` in the
# output. If that line is missing, the recipe prints Apple's log and fails.

# Build a zip of the signed, notarized app in dist/
dist version:
	#!/usr/bin/env bash
	set -euo pipefail
	cert="${CERT_NAME:-${TEAM_ID:+Developer ID Application: Bojan Rajkovic ($TEAM_ID)}}"
	[ -n "$cert" ] || { echo "✗ Set TEAM_ID or CERT_NAME"; exit 1; }
	if [ -n "${NOTARY_KEY:-}" ]; then
		auth=(--key "$NOTARY_KEY" --key-id "$NOTARY_KEY_ID" --issuer "$NOTARY_ISSUER_ID")
	else
		auth=(--keychain-profile "${NOTARY_PROFILE:-hermes-notary}")
	fi
	version={{ quote(version) }}
	zip="dist/ATCMenubar-$version-macos-arm64.zip"

	SIGN_IDENTITY="$cert" VERSION="$version" ./build.sh release
	codesign --verify --strict --verbose=2 {{ app }}

	mkdir -p dist
	ditto -c -k --keepParent {{ app }} dist/notary.zip
	xcrun notarytool submit dist/notary.zip "${auth[@]}" --wait 2>&1 | tee dist/notary.log || true
	if ! grep -q '^ *status: Accepted' dist/notary.log; then
		id=$(awk '$1 == "id:" { print $2; exit }' dist/notary.log)
		[ -z "$id" ] || xcrun notarytool log "$id" "${auth[@]}" || true
		echo "✗ Apple didn't notarize the app"
		exit 1
	fi

	xcrun stapler staple {{ app }}
	rm -f dist/notary.zip "$zip"
	ditto -c -k --keepParent {{ app }} "$zip"
	spctl --assess --type execute --verbose {{ app }}
	echo "✓ $zip"
