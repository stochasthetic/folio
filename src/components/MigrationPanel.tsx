import { useState, useSyncExternalStore } from 'react'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { FolioStore } from '@/lib/store'
import { downloadBackup, validateBackup } from '@/lib/backup'
import { flushLedger, ledger, snapshot, subscribe, syncInfo } from '@/lib/sync'
import { planMigration, finalizeMigration, type MigrationPlan } from '@/lib/migration/plan'
import { originalFile } from '@/lib/migration/source'

const file = z.object({ format: z.enum(['zip', 'json', 'csv']), gzipBase64: z.string() })
const archiveSchema = z.object({
  format: z.literal('paisa-v4'),
  source: file,
  wallet: file.optional(),
  sourceRows: z.number(),
  walletRows: z.number(),
  excludedWalletRows: z.array(z.string()),
  bills: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      currency: z.string(),
      total: z.number(),
      settled: z.boolean(),
      participants: z.array(
        z.object({
          name: z.string(),
          share: z.number(),
          paid: z.number(),
          payer: z.boolean(),
          settled: z.boolean(),
        }),
      ),
    }),
  ),
})

function download(name: string, bytes: Uint8Array) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([new Uint8Array(bytes)]))
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 30000)
}

function SourceHistory({ content }: { content: string }) {
  let archive
  try {
    archive = archiveSchema.parse(JSON.parse(content))
  } catch {
    return <p role="alert">Source archive unreadable. Keep your original files.</p>
  }
  const { source, wallet, bills } = archive
  return (
    <div className="space-y-2">
      <p>
        Imported {archive.sourceRows} Paisa and {archive.walletRows - archive.excludedWalletRows.length}{' '}
        Wallet entries. Original files contain private data.
      </p>
      <div className="flex flex-wrap gap-2">
        {[source, wallet].map(
          (f) =>
            f && (
              <Button
                key={f.format}
                variant="outline"
                onClick={() => {
                  try {
                    download(f.format === 'csv' ? 'wallet.csv' : 'paisa.' + f.format, originalFile(f))
                  } catch {
                    alert('Could not read this archive.')
                  }
                }}
              >
                Original {f.format === 'csv' ? 'Wallet' : 'Paisa'} {f.format.toUpperCase()}
              </Button>
            ),
        )}
      </div>
      {bills.length > 0 && (
        <details>
          <summary className="cursor-pointer py-2">Imported bill history ({bills.length})</summary>
          {bills.map((b) => (
            <div key={b.id} className="border-t py-2">
              <strong>
                {b.name} · {b.currency} {b.total} · {b.settled ? 'Settled' : 'Open'}
              </strong>
              {b.participants.map((p, i) => (
                <p key={i}>
                  {p.name} {p.payer ? '(payer)' : ''} · Share {p.share} · Paid {p.paid}{' '}
                  {p.settled ? '· Settled' : ''}
                </p>
              ))}
            </div>
          ))}
        </details>
      )}
    </div>
  )
}

function Review({ plan }: { plan: MigrationPlan }) {
  const [decisions, setDecisions] = useState<Record<string, string>>({})
  const [types, setTypes] = useState<Record<string, string>>({})
  const [ack, setAck] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const { matches, archive, draft, warnings } = plan
  const { liquid, assets, snapshot: reference, balances, currency, sameCurrency } = archive.reconciliation
  const exact =
    sameCurrency &&
    reference &&
    Math.abs(reference.liquid - liquid) < 0.005 &&
    Math.abs(reference.assets - assets) < 0.005
  const excluded = Object.keys(decisions).filter((key) => decisions[key] === 'skip')
  const count = archive.sourceRows + archive.walletRows - excluded.length
  const reviewed = matches.every((m) => decisions[m.walletRow.id])
  const { linked, busy, fatal, conflict } = syncInfo()
  const money = (n: number, code = currency) =>
    code + ' ' + n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  const accountName = (id: string) => draft.accounts.find((a) => a.id === id)?.name
  async function importData() {
    if (
      !confirm(
        'Replace all Folio profiles and records with ' +
          count +
          ' entries? ' +
          (linked ? 'This will synchronize to your other devices. ' : '') +
          'A safety copy of your current ledger will download first.',
      )
    )
      return
    setSaving(true)
    try {
      const data = finalizeMigration(plan, excluded, types)
      validateBackup(data)
      const before = FolioStore.exportFullBackup()
      downloadBackup(before)
      FolioStore.restoreBackup({
        ...data,
        preferences: before.preferences,
        overviewWidgets: before.overviewWidgets,
      })
      await flushLedger()
      location.reload()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Migration failed.')
      setSaving(false)
    }
  }
  return (
    <div className="space-y-4 border-t pt-4">
      <p className="font-medium">
        Checksum verified · {archive.sourceRows} Paisa + {archive.walletRows} Wallet rows
      </p>
      <p>
        {balances.length} Paisa accounts · {draft.transactions.filter((t) => t.type === 'transfer').length}{' '}
        transfers · {draft.budgets.length} budgets · {draft.goals?.length} goals · {draft.templates?.length}{' '}
        templates · {archive.images} images
      </p>
      <div className="space-y-1 rounded-xl bg-muted p-3">
        <p>
          Liquid balance {money(liquid)} · Other assets {money(assets)}
        </p>
        {reference ? (
          <p
            className={
              exact ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'
            }
          >
            {exact ? 'Matches Paisa snapshot' : 'Check differences against Paisa'} (
            {reference.month.slice(0, 7)}) · {money(reference.liquid)} liquid · {money(reference.assets)}{' '}
            assets
          </p>
        ) : (
          <p>No matching snapshot. Compare the balances with Paisa.</p>
        )}
        <details>
          <summary className="cursor-pointer py-2">
            Review account types and opening → closing balances
          </summary>
          {balances.map((a) => (
            <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 border-t py-2">
              <div>
                <strong>{a.name}</strong>
                <div className="text-xs">
                  {money(a.opening, a.currency)} → {money(a.closing, a.currency)}
                </div>
              </div>
              <select
                aria-label={'Type for ' + a.name}
                className="rounded-lg border bg-card p-2"
                value={types[a.id] || a.type}
                onChange={(e) => setTypes({ ...types, [a.id]: e.target.value })}
              >
                {draft.accountTypes?.map((type) => (
                  <option key={type.id} value={type.id}>
                    {type.label}
                  </option>
                ))}
              </select>
            </div>
          ))}
        </details>
      </div>
      <ul className="list-disc space-y-1 pl-4 text-muted-foreground">
        {archive.walletRows > 0 && (
          <li>
            Wallet accounts are archived and excluded from net worth. One-sided transfers use a historical
            counterparty.
          </li>
        )}
        {warnings.map((w) => (
          <li key={w}>{w}</li>
        ))}
      </ul>
      {matches.length > 0 && (
        <div className="space-y-2">
          <h4 className="font-semibold">
            Review possible duplicates ({Object.keys(decisions).length}/{matches.length})
          </h4>
          <p>
            Same date, direction, currency and amount. Paisa always stays. Choose what to do with each Wallet
            row.
          </p>
          {matches.map(({ walletRow: w, candidates }) => (
            <div key={w.id} className="space-y-1 rounded-xl border p-3">
              <strong>
                {w.date} · {w.type} · {money(w.amount, 'INR')}
              </strong>
              <p>
                {accountName(w.accountId)} · {w.note}
              </p>
              {candidates.map((t) => (
                <p key={t.id}>
                  Paisa · {accountName(t.accountId)} · {t.note}
                </p>
              ))}
              <div className="flex flex-wrap gap-2 pt-1">
                {['keep', 'skip'].map((value) => (
                  <Button
                    key={value}
                    aria-pressed={decisions[w.id] === value}
                    variant={decisions[w.id] === value ? 'default' : 'outline'}
                    onClick={() => setDecisions({ ...decisions, [w.id]: value })}
                  >
                    {value === 'keep' ? 'Keep both' : 'Skip Wallet row'}
                  </Button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
      <p className="font-semibold">
        {count.toLocaleString()} entries · {excluded.length} skipped
      </p>
      <label className="flex items-start gap-2">
        <input type="checkbox" className="mt-1" checked={ack} onChange={(e) => setAck(e.target.checked)} />I
        checked the balances and understand this replaces all profiles. Original files will be included in
        backups{linked ? ' and server sync' : ''}.
      </label>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="outline"
          onClick={() =>
            download(
              'folio-migration-report.json',
              new TextEncoder().encode(
                JSON.stringify(
                  {
                    ...archive.reconciliation,
                    accountTypes: types,
                    warnings,
                    decisions,
                    rows: count,
                    possibleDuplicates: matches,
                  },
                  null,
                  2,
                ),
              ),
            )
          }
        >
          Download report
        </Button>
        <Button
          disabled={!reviewed || !ack || saving || busy || !!fatal || !!conflict}
          onClick={() => void importData()}
        >
          {saving ? 'Saving…' : 'Replace ledger'}
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
    </div>
  )
}

export function MigrationPanel() {
  useSyncExternalStore(subscribe, snapshot)
  const content = ledger.getItem('folio_migration')
  const [paisa, setPaisa] = useState<File>()
  const [wallet, setWallet] = useState<File>()
  const [plan, setPlan] = useState<MigrationPlan>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function preview() {
    if (!paisa) return
    setBusy(true)
    setError('')
    setPlan(undefined)
    try {
      const result = await planMigration(paisa, wallet)
      validateBackup(finalizeMigration(result, []))
      setPlan(result)
    } catch (err) {
      setError(
        err instanceof SyntaxError
          ? 'Unreadable JSON. Choose an original Paisa export.'
          : err instanceof Error
            ? err.message
            : 'Could not open export.',
      )
    } finally {
      setBusy(false)
    }
  }
  return (
    <details
      id="migration"
      className="min-w-0 rounded-2xl border bg-card p-4 text-sm [overflow-wrap:anywhere]"
    >
      <summary className="cursor-pointer font-semibold">Migrate from Paisa &amp; Wallet</summary>
      <div className="mt-4 space-y-4">
        {content && content !== 'null' && <SourceHistory content={content} />}
        <p className="text-muted-foreground">
          Preview locally before replacing your ledger. Use the Paisa v4 ZIP for photos. Keep your original
          files in a safe place.
        </p>
        <div className="grid min-w-0 gap-3 sm:grid-cols-2">
          {['Paisa ZIP or JSON', 'Wallet CSV (optional)'].map((label, i) => (
            <label key={label} className="min-w-0 space-y-1">
              {label}
              <input
                type="file"
                accept={i ? '.csv' : '.zip,.json'}
                className="block w-full min-w-0 rounded-lg border p-2 text-xs file:mr-2 file:font-semibold"
                disabled={busy}
                onChange={(e) => {
                  setPlan(undefined)
                  setError('')
                  ;(i ? setWallet : setPaisa)(e.target.files?.[0])
                }}
              />
            </label>
          ))}
        </div>
        <Button disabled={!paisa || busy} onClick={() => void preview()}>
          {busy ? 'Checking files…' : 'Preview migration'}
        </Button>
        {error && (
          <p className="text-destructive" role="alert">
            {error}
          </p>
        )}
        {plan && <Review plan={plan} />}
      </div>
    </details>
  )
}
