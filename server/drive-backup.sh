#!/bin/bash
# Mac companion. The Drive desktop client handles OAuth and transport.
set -euo pipefail
umask 077
export PATH=/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin
: "${DRIVE_ROOT:?}" "${FOLIO_HOST:?}" "${FOLIO_NODE:?}" "${FOLIO_REMOTE:?}" "${FOLIO_DATA:?}"
[[ -d "$DRIVE_ROOT" && -s "$HOME/.config/folio/drive-key" ]]
key="$HOME/.config/folio/drive-key"
remote() { ssh -T -oBatchMode=yes -oConnectTimeout=12 -oServerAliveInterval=15 "$FOLIO_HOST" "$@"; }
# One small check per wake. If the Mac slept, catch up on its next run.
request=$(remote "cd '$FOLIO_DATA' && { if test -s drive-request; then cat drive-request; elif ! test -f drive-saved || test -n \"\$(find drive-saved -mmin +359 -print)\"; then echo scheduled; fi; }")
[[ -n "$request" ]] || exit 0
[[ "$request" == scheduled || "$request" =~ ^[a-f0-9-]{36}$ ]]
tmp=$(mktemp -d)
trap 'find "$tmp" -type f -delete; rmdir "$tmp"' EXIT
dest="$DRIVE_ROOT/Folio encrypted backups"
mkdir -p "$dest"
remote "cd '$FOLIO_REMOTE' && FOLIO_DIR='$FOLIO_DATA' '$FOLIO_NODE' server/folio.mjs export" >"$tmp/ledger.json"
test -s "$tmp/ledger.json"
name="Folio-$(date -u +%Y%m%dT%H%M%SZ).json.gpg"
gpg --batch --no-symkey-cache --pinentry-mode loopback --passphrase-file "$key" --symmetric --cipher-algo AES256 -o "$tmp/$name" "$tmp/ledger.json"
gpg --batch --no-symkey-cache --pinentry-mode loopback --passphrase-file "$key" --decrypt "$tmp/$name" | cmp - "$tmp/ledger.json"
cp "$tmp/$name" "$dest/$name"
remote "cd '$FOLIO_DATA' && umask 077 && date -u +%FT%TZ >drive-saved && if test -s drive-request && test \"\$(cat drive-request)\" = '$request'; then unlink drive-request; fi"
