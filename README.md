# Folio

An offline-first personal finance app for desktop and mobile. Record purchases, split bills, scan receipts, plan budgets, track investments and see where your money goes. No account or AI subscription required.

[Open Folio](https://folio.stochasthetic.com/) · [Explore the tour](https://stochasthetic.com/folio/) · [Manual setup](#manual-setup) · [Private sync and recovery](server/README.md) · [MIT license](LICENSE)

The browser edition stores records on this device. Export a private ZIP from Settings before clearing site data or switching browsers. Self-host for sync.

![Folio reports with fictional data](docs/reports.webp)

## Set up with an AI agent

Copy the whole block into an agent that can use your local terminal. A chat-only assistant can walk you through it. [Plain text](docs/setup.txt)

```text
Set up Folio locally for me from https://github.com/stochasthetic/folio. Use a terminal on my computer. If you cannot run commands there, guide me one step at a time for my OS.

Check Git and Node.js 24.21+ with npm. Clone into a fresh folder, preserve any existing installs and data, and inspect README.md and package scripts. Use the included lockfile. Run npm ci, npm test, npm run build, then npm start. Keep it on http://127.0.0.1:4179 only. If occupied, stop and ask before changing the address. Verify the page loads and shows Folio, using a fresh browser profile if available. Report what you actually verified and any errors.

Keep this browser-only. Do not access financial files, import data, expose ports, connect external services or enable sync or AI. Show me how to reopen it at the same address, add a first account, install the PWA if supported, and export a private backup before clearing browser data.
```

## Manual setup

Install [Git](https://git-scm.com/) and [Node.js](https://nodejs.org/) 24.21 or newer with npm. Run in a terminal on your computer.

```sh
git clone https://github.com/stochasthetic/folio.git
cd folio
npm ci
npm test
npm run build
npm start
```

Open **http://127.0.0.1:4179** in a normal browser window. Choose Accounts → Add Account, set an opening balance and record a transaction. Use your browser’s Install or Add to Home Screen option where supported. After the first load, try reopening offline. Stop with Ctrl+C and run `npm start` from the same folder to serve it again.

**Protect your data.** This local preview stores records in IndexedDB for this exact browser profile and address. Changing the host or port opens different storage. Clearing site data can erase your ledger. Download a complete ZIP from Settings and keep it private, preferably on encrypted storage. Test recovery in a separate profile. Never upload exports or real screenshots to issues or AI chats.

For a phone or multiple devices, follow the [private hosting guide](server/README.md). A phone’s loopback address points to the phone itself. Use a dedicated private HTTPS host for remote access. Paired devices share one ledger. Family profiles filter views and do not isolate users. The local preview has no server backups, sync or model service.

## Development

Run `npm run dev` for development and `npm run lint` for linting. The static showcase lives in `docs/` and uses fictional records. Serve it separately with `python3 -m http.server 8000 --bind 127.0.0.1 --directory docs`.

With Python Playwright and both engines installed, run these checks from the project root against a fresh build. All create temporary data.

```sh
python tests/mobile.py
python tests/release.py
ENGINE=webkit python tests/mobile.py
python server/browser_test.py
```

## First migration

1. Keep the original exports. Use the phone's latest complete Paisa ZIP and the optional historical Wallet CSV. The Paisa JSON is an alternative to the ZIP. Do not also import its CSV.
2. Choose one device. If using sync, pair first and wait until current. Under Settings choose migration, select the files and preview. All parsing is local. Imports replace all profiles after confirmation. A safety copy downloads first.
3. Compare account types and balances against the source. Review each candidate date, note and amount before excluding a Wallet row. Unselected candidates remain in history. Wallet accounts have no known opening balance, so their history is excluded from current net worth.
4. Check the migration report. Original files are preserved inside backups and sync. Review scheduled dates before enabling auto-record. Historical split bills remain historical. Verify investment classification and cost basis. Some unsupported fields stay in the source archive only.
5. Check totals, recent transfers, categories, budgets and dates. Download a complete ZIP and verify it. Wait for the first successful server snapshot, verify independent recovery, then pair the remaining devices. Never reimport separately on each device.
6. Test offline entry and reconnection. Keep the old app until balances and restore tests agree. Clearing browser data before sync can lose unpublished changes.

## Daily use

- The mobile More menu changes the pinned shortcut. Quick entry can repeat an expense, parse a short English description or scan a receipt locally. Review the suggested amount before saving.
- Planner shows upcoming items, scheduled entries and estimates. Alerts run when the app can execute. Closed-app push and native widgets require additional platform support.
- Tools includes reconciliation, duplicate checks, and optional local-model questions about aggregate cashflow. Enable a local Ollama model explicitly on the server to use it.
- Device lock is a local interface guard. Use OS encryption and a screen lock. Manual ZIP and JSON exports contain plaintext. Protect them like the original financial records.
- The recycle bin tracks up to 200 individual transaction changes. Server snapshots and independent backups are the recovery path for older or bulk changes.
- Rates are manual and used for historical reporting. Financial projections are estimates. A new browser requires initial network access. Treat browser storage as a working copy.

## Browser-only deployment

Run `npm ci` and `npm run build:web`. Publish only `dist/` at the root of a dedicated HTTPS origin with SPA fallback. The included Pages headers and redirects target Stochasthetic. Adapt them for your own host. Never serve the private API on the public site. This edition disables pairing, sync, server backups and AI. Use Settings → Export & restore to save a private ZIP before changing browsers or clearing site data. The normal `npm run build` still supports private hosting.
