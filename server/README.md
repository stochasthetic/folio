# Folio private sync and recovery

This optional companion serves the built PWA and one personal ledger from the same origin. It needs Node 24 LTS or newer, including `node:sqlite`. There are no runtime npm dependencies in the server. All paired devices have full access to the shared database. Family profiles are views within that database, not separate security principals. Use a dedicated hostname and limit access to your own devices.

## Local trial

Build the PWA from the repository root before starting the server. For a disposable trial on this computer:

```sh
npm run build
export FOLIO_DIR="$(mktemp -d)"
export FOLIO_ORIGIN=http://127.0.0.1:8787
node server/folio.mjs pair
node server/folio.mjs serve
```

Open the exact origin. In Settings → Sync & security, enter the single-use code displayed in your private terminal. It expires after 10 minutes. Never record or share it. Generate a fresh code with the same FOLIO_DIR for each browser or standalone installation. The browser receives an HttpOnly, SameSite=Strict session cookie with a 90-day lifetime. HTTPS uses the Secure __Host- cookie prefix. HTTP is limited to loopback test origins. Disconnect revokes this browser's session and leaves its local cache intact. To revoke all sessions and outstanding codes run `node server/folio.mjs revoke`. Revocation doesn't remotely erase offline data.

Test the companion and offline client from the root:

```sh
node --test server/folio.test.mjs
# Python environment with Playwright and Chromium installed
python server/browser_test.py
```

## Ubuntu deployment checklist

These are templates. Nothing runs on Ubuntu until installed and enabled.

1. Build locally and copy `dist/`, `server/` and `src/lib/ledgerMath.ts` (for optional MCP) under `/opt/folio/`. Keep the code root-owned and read-only for the service. Create a dedicated non-login `folio` system user, a private `/var/lib/folio` owned by that user and a protected `/etc/folio` configuration directory. Use an encrypted disk for the live database and snapshots.
2. Check the runtime under the service account. The units expect Node 24+ at `/usr/bin/node` and in PATH. A personal nvm installation inside a user's home won't work with ProtectHome. Install a system runtime or adjust the executable and PATH in both units to a trusted, system-accessible installation.
3. Choose one stable, dedicated HTTPS origin. Set `FOLIO_ORIGIN=https://YOUR-NODE.YOUR-TAILNET.ts.net` in `/etc/folio/origin.env`, without a trailing slash. Keep apps with unrelated security boundaries on separate hostnames. Check existing Serve routes before assigning a port. For a dedicated tailnet host with free HTTPS port 443 use `tailscale serve --bg 8787` after starting the service. Serve must preserve the external Host header. Do not use Funnel. Restrict access through tailnet policy and verify the origin with `/api/folio/health`.
4. Review and install `folio.service` under `/etc/systemd/system/`. Reload systemd and enable the service. It binds only to 127.0.0.1. Check that health returns 200 and an unauthenticated API request cannot read the ledger. To pair, run `sudo -u folio /usr/bin/node /opt/folio/server/folio.mjs pair` interactively. Pair a single primary device first. Confirm a clean sync before pairing additional installations.
5. Configure and test the independent backup below **before importing financial records**. Verify an offline entry reaches a second device, compare balances and test restoration with synthetic records before going live. Keep the original exports.
6. Optional local summaries require a CPU/GPU-capable Ollama service at 127.0.0.1:11434, an installed local model and `FOLIO_OLLAMA_MODEL=qwen3:4b` in origin.env. Ensure Ollama itself runs with `OLLAMA_NO_CLOUD=1` and debug request logging disabled. Leave FOLIO_OLLAMA_MODEL unset to disable the route. The server passes the provided summary and question to that fixed loopback endpoint without tools or redirects. Treat responses as unverified suggestions.

## Backups

- The **Back up now** button snapshots synced data to the same server. Twenty recent revisions are retained, including the previous ledger before every change. Restoring checks the digest and preserves the current revision. This applies to every paired device. It cannot recover an unsynced device.
- `bash /opt/folio/server/backup.sh --local` exports a consistent SQLite read to a private directory, restores it into a temporary database and checks that re-export is identical. Local snapshots expire after 48 hours. Use the same FOLIO_DIR as the running server.
- For independent recovery, initialize a **dedicated** Restic repository on a different host, encrypted remote storage or independent removable medium. Store its password separately in a protected file readable only by the backup user. Preserve another copy of the password and recovery instructions off the server. Set `RESTIC_REPOSITORY`, `RESTIC_PASSWORD_FILE` and any provider-specific credentials in root-only `/etc/folio/backup.env`. Never commit credentials. The repository needs to be reachable from the sandboxed service. A mounted filesystem may require adding a precise ReadWritePaths entry and RequiresMountsFor dependency.
- Install the supplied backup service and timer under `/etc/systemd/system/`, reload systemd, run the service once and verify its result, then enable the timer. Every six hours it exports the ledger (including inline attachments), sends it through Restic, retrieves the latest Folio snapshot, compares it byte-for-byte and repeats the SQLite restore drill. It keeps 30 daily, 12 weekly, 12 monthly and up to 100 annual snapshots. The UI reports the last successful verification. Monitor timer failures and independent repository health. For ransomware resilience use separate retention controls or immutable copies that the server can't erase.
- Ledger exports exclude device sessions, app-lock credentials, installation files and server configuration. Archive the deployable software and recovery configuration separately. Device storage, downloaded JSON and local database files are plaintext. Protect them with OS encryption and access controls.

## Disaster recovery

First pause clients and the sync service. Retrieve a known-good version into an empty, private staging directory. In an environment configured with the backup repository, use `restic snapshots --tag folio` and `restic dump SNAPSHOT_ID /ledger.json`. Redirect the output into a mode-0600 file. The recovery file is also generated by the conflict download controls. It is a server-format envelope, distinct from the standard in-app JSON/ZIP export.

```sh
export FOLIO_DIR="$(mktemp -d)"
node server/folio.mjs verify < /private/path/ledger.json
node server/folio.mjs restore < /private/path/ledger.json
node server/folio.mjs export > "$FOLIO_DIR/verified.json"
```

Verify the staging ledger and its totals with a disposable browser profile. Use the same restore command as the service user with the production FOLIO_DIR only after preserving the current database and confirming the selected snapshot. Invalidate old sessions, restart the service, and pair one client at a time. Review any conflict before choosing which copy to keep.

## Sync behavior and limits

IndexedDB holds the local working copy and last acknowledged version. A successful save waits for the local transaction. The original localStorage ledger migrates once on the **same origin**. A change of domain or browser requires pairing or a manual export and restore. Initial installation needs a working connection. Existing installs can use cached data offline, subject to browser eviction. Sync retries on reconnect, foreground, app launch and every 30 seconds while active. It does not depend on background jobs running on a locked phone. Review unsynced changes before clearing site data.

New clients send only the changed interval of each ledger field after the first sync. The server checks the base revision and returns incremental downloads when that base still exists in snapshot history. Initial pairing, missing history and old clients use full snapshots. The reconstructed ledger is limited to 64 MiB including embedded files and audit history. Concurrent non-overlapping records can merge automatically. Changes to shared account balances are reconciled against transaction effects, including both transfer legs. Ambiguous edits stop automatic synchronization. Download both versions before choosing the whole-device or whole-server copy. The client never silently overwrites a stale tab. If a save fails, export the emergency copy immediately and preserve the open tab until recovered.

References: [Node SQLite](https://nodejs.org/api/sqlite.html), [Tailscale Serve](https://tailscale.com/kb/1242/tailscale-serve), [Restic restoration](https://restic.readthedocs.io/en/stable/050_restore.html), [Ollama local-only mode](https://docs.ollama.com/faq).

## Sync and deployment

The local save commits one pending upload with its original revision to IndexedDB in the same transaction as the working copy. Each new edit replaces that pending upload with all remaining changes. Foreground sync starts after 150 ms of inactivity. A worker attempts delivery if the page closes and requests browser retries where available. Browser scheduling and force quit can interrupt uploads. Reopen the original device and wait for Synced before clearing storage. A stale write is rejected and reconciled on the next foreground exchange.

### Private Docker installation

Run from the project root with Docker Compose. The volume persists across container replacement.

```sh
docker compose -p myfolio up -d --build
docker compose -p myfolio exec folio node server/folio.mjs pair
```

Open http://127.0.0.1:8787 on the host. For remote devices put a private HTTPS proxy in front, preserve the Host header and supply FOLIO_ORIGIN with the exact origin and no trailing slash. Use FOLIO_PORT for the host loopback port. Do not publish the container port to the internet. Pair in Settings → Sync & security.

For another user, choose a separate Compose project, port, dedicated hostname, access policy and backup repository. Each project gets its own process, sessions, volume and SQLite file. Ports alone do not isolate browser cookies. This is a single-user deployment model. Shared public registration and remote MCP authorization are outside this release. Compose does not start the host backup timer or a model server. Run backups as described above with access to the data volume. Test recovery before relying on it.

### Backups

Settings → Sync & security → Backup health displays successful server verifications. An optional second Restic destination reports separately from the Google Drive companion. Backup markers show the last successful check, not current connectivity.

To enable a second destination, initialize a dedicated independent Restic repository, then set FOLIO_OFFSITE_REPOSITORY and FOLIO_OFFSITE_PASSWORD_FILE in the backup service environment. Use a unique private key file outside this repository. Keep a recovery copy separately. The job verifies a download against the export and runs a temporary SQLite restore before recording success. Both repositories use retention and pruning. Never target a shared repository. Omit both variables to disable the second upload.

### AI

Choose one local service per installation. Both run on the server loopback interface. Only configure models you have confirmed run locally without forwarding. In a container, loopback refers to the container's own network namespace.

- Default Ollama uses FOLIO_OLLAMA_MODEL and optional comma-separated FOLIO_OLLAMA_MODELS on port 11434.
- For a local chat completions server set FOLIO_AI_PROVIDER=local-chat, FOLIO_CHAT_MODEL, optional FOLIO_CHAT_MODELS and FOLIO_CHAT_PORT (default 8080).

Ask AI is a chat. The active member’s matching entries are analyzed locally. Frequently used prompts and date ranges work directly on the device. For other prompts the configured local model receives the question, the prior question and today’s date to suggest a bounded read operation. Advice also uses aggregates. The app computes totals itself. Check the scope shown in the reply. Cash flow omits transfers and explicitly foreign amounts. Budget replies show current periods. Chat history clears on close.

### Optional Google Drive companion

Install Drive for desktop and GnuPG on the Mac. Set DRIVE_ROOT to the absolute My Drive path, FOLIO_HOST to the SSH destination and FOLIO_NODE, FOLIO_REMOTE and FOLIO_DATA to absolute paths on Ubuntu for Node, the app and the data directory. Generate a random private passphrase in ~/.config/folio/drive-key with mode 0600. Preserve an independent copy outside Drive. Never replace a key without preserving the old one.

Run server/drive-backup.sh on the Mac from a login LaunchAgent every 300 seconds. On the first successful copy, the server marker enables Settings → Sync & security → Back up to Google Drive. Requests queue until the Mac can reach the server. The job also runs automatically after six hours since the last successful copy. It exports the full paired ledger, encrypts it, compares a decryption with the source and copies the encrypted file into My Drive/Folio encrypted backups. The marker records local handoff to Drive for desktop. Confirm cloud delivery in Drive. Copies accumulate until the owner removes them.

To recover a downloaded file, use a new temporary data directory and verify the resulting ledger before any production restore. Run from the repository root.

```sh
set -eo pipefail
umask 077
export FOLIO_DIR="$(mktemp -d)"
gpg --batch --no-symkey-cache --pinentry-mode loopback --passphrase-file "$HOME/.config/folio/drive-key" --decrypt "$BACKUP_FILE" | node server/folio.mjs restore
node server/folio.mjs export | node server/folio.mjs verify
```

### Local MCP

Use Node 24+ and an existing FOLIO_DIR. The stdio service is off by default. Configure a trusted local MCP client to run the equivalent of this command with absolute paths.

```sh
FOLIO_DIR=/private/ledger node /opt/folio/server/mcp.mjs serve
```

The client can read all family members' records, including notes via search. Treat connecting an external AI client as disclosing those results to its provider. No HTTP endpoint is opened. Tools include accounts, categories, budgets, search and cash_flow. Append --allow-proposals only to enable proposed changes. Use a separate trusted human terminal with the same FOLIO_DIR and working directory for review.

```sh
node server/mcp.mjs audit
node server/mcp.mjs preview ID
node server/mcp.mjs approve ID
node server/mcp.mjs reject ID
node server/mcp.mjs undo ID
```

Approve and reject are alternative actions. Approval requires an interactive confirmation within 24 hours at the exact ledger revision. Only simple cash and bank income or expenses are supported. Edits cover amount and note. Undo requires the approval's revision to still be current. Later changes require manual review. Proposal history contains financial data and stays in the local database outside synced ledger exports. Keep the service account private. A client with general shell access to that account can bypass tool permissions, so isolate untrusted clients.

Test with npm test, python3 tests/mcp_review.py and Python Playwright tests/release.py after a production build.
