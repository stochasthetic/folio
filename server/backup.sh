#!/bin/bash
# Run with the same FOLIO_DIR as the server. A separate restic repo per Folio.
set -euo pipefail
umask 077
cd "$(dirname "$0")"
: "${FOLIO_DIR:?Set FOLIO_DIR}"
[[ -s "$FOLIO_DIR/folio.sqlite" ]] || { echo "Folio database missing." >&2; exit 1; }
mkdir -p "$FOLIO_DIR/snapshots"
temp=$(mktemp -d "$FOLIO_DIR/.check.XXXXXXXX")
trap 'find "$temp" -type f -delete; find "$temp" -depth -type d -empty -delete' EXIT
node folio.mjs export > "$temp/ledger.json"
restore_test() {
  FOLIO_DIR="$temp/drill" node folio.mjs restore < "$1"
  FOLIO_DIR="$temp/drill" node folio.mjs export | cmp - "$1"
}
restore_test "$temp/ledger.json"
stamp=$(date -u +'%Y%m%dT%H%M%SZ')
mv "$temp/ledger.json" "$FOLIO_DIR/snapshots/$stamp.json"
find "$FOLIO_DIR/snapshots" -name '????????T??????Z.json' -type f -mmin +2880 -delete
if [[ "${1:-}" == "--local" ]]; then exit 0; fi

: "${RESTIC_REPOSITORY:?Set up an independent Restic repository}"
: "${RESTIC_PASSWORD_FILE:?Set a protected password file}"
restic backup --stdin --stdin-filename ledger.json --tag folio < "$FOLIO_DIR/snapshots/$stamp.json"
restic dump --tag folio latest /ledger.json > "$temp/offsite.json"
cmp "$temp/offsite.json" "$FOLIO_DIR/snapshots/$stamp.json"
restore_test "$temp/offsite.json"
restic forget --tag folio --keep-daily 30 --keep-weekly 12 --keep-monthly 12 --keep-yearly 100 --prune
date -u +'%Y-%m-%dT%H:%M:%SZ' > "$FOLIO_DIR/verified-offsite"

# Optional second destination. Keep its key and repository independent.
if [[ -n "${FOLIO_OFFSITE_REPOSITORY:-}" ]]; then
  : "${FOLIO_OFFSITE_PASSWORD_FILE:?Separate offsite key required}"
  [[ "$FOLIO_OFFSITE_REPOSITORY" != "$RESTIC_REPOSITORY" && "$FOLIO_OFFSITE_PASSWORD_FILE" != "$RESTIC_PASSWORD_FILE" ]] || exit 1
  export RESTIC_REPOSITORY="$FOLIO_OFFSITE_REPOSITORY" RESTIC_PASSWORD_FILE="$FOLIO_OFFSITE_PASSWORD_FILE"
  unset RESTIC_REPOSITORY_FILE RESTIC_PASSWORD RESTIC_PASSWORD_COMMAND
  restic backup --stdin --stdin-filename ledger.json --tag folio < "$FOLIO_DIR/snapshots/$stamp.json"
  restic dump --tag folio latest /ledger.json > "$temp/remote.json"
  cmp "$temp/remote.json" "$FOLIO_DIR/snapshots/$stamp.json"
  restore_test "$temp/remote.json"
  restic forget --tag folio --keep-daily 30 --keep-weekly 12 --keep-monthly 12 --keep-yearly 100 --prune
  date -u +'%Y-%m-%dT%H:%M:%SZ' > "$FOLIO_DIR/verified-independent"
fi
