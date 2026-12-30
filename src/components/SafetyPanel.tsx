import { language, useLanguage } from '@/lib/language'
import { ledger } from '@/lib/sync'
import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { FolioStore as store } from '@/lib/store'
import { useAccounts, useTransactions } from '@/lib/queries'
import { readBackup } from '@/lib/backup'
import { flushLedger } from '@/lib/sync'
import { Button } from './ui/button'
import { LockSettings } from './AppLock'

export function SafetyPanel() {
  const qc = useQueryClient()
  useLanguage()
  const { data: accounts = [] } = useAccounts()
  const { data: transactions = [] } = useTransactions()
  const [rates, setRates] = useState(store.getRates)
  const base = store.getDefaultCurrency()
  const currencies = [...new Set(store.getAccounts('all').map((a) => a.currency))].filter((x) => x !== base)
  const [verified, setVerified] = useState('')
  return (
    <section className="rounded-xl border bg-card p-5 space-y-4 text-sm">
      <h2 className="font-semibold">Protection & recovery</h2>
      <LockSettings />
      <label className="block text-xs">
        Mobile navigation, entry labels and dates
        <select
          value={language()}
          onChange={(e) => ledger.setItem('folio_language', e.target.value)}
          className="block mt-2 bg-muted rounded px-3 py-2"
        >
          <option value="en-IN">English (India)</option>
          <option value="hi-IN">हिन्दी</option>
          <option value="mr-IN">मराठी</option>
        </select>
      </label>
      <div className="flex flex-wrap gap-3 items-center">

        <label className="cursor-pointer border px-3 py-2 rounded-md">
          Verify a backup
          <input
            className="hidden"
            type="file"
            accept=".zip,.json,.txt"
            onChange={async (e) => {
              const f = e.target.files?.[0]
              if (!f) return
              try {
                const data = await readBackup(f)
                setVerified(
                  'Valid structure · ' +
                    data.transactions.length +
                    ' transactions · ' +
                    data.accounts.length +
                    ' accounts',
                )
              } catch {
                setVerified('Invalid or incompatible backup. No changes made.')
              }
            }}
          />
        </label>
      </div>
      <p role="status">{verified}</p>
      <p className="text-xs text-muted-foreground">
        Includes all profiles, media and imported source archives. Downloads are unencrypted. Store privately.
      </p>
      {currencies.length > 0 && (
        <div className="space-y-2">
          <h3>Conversion rates in {base}</h3>
          {currencies.map((code) => (
            <label key={code} className="block">
              1 {code} ={' '}
              <input
                type="number"
                className="bg-muted rounded p-2 w-28"
                step="any"
                min="0"
                value={rates[code] || ''}
                onChange={(e) => setRates({ ...rates, [code]: Number(e.target.value) })}
              />{' '}
              {base}
            </label>
          ))}
          <Button
            onClick={() => {
              if (currencies.some((c) => !(rates[c] > 0)))
                return alert('Set a positive rate for each currency.')
              store.setRates(rates)
              void qc.invalidateQueries()
            }}
          >
            Apply rates
          </Button>
          <p>These rates also apply to historical charts.</p>
        </div>
      )}
      <details>
        <summary className="cursor-pointer">Transaction history & recycle bin</summary>
        <p className="text-xs py-2">
          Last 200 individual changes. Restoring a previous version also adjusts the account balances.
        </p>
        {store
          .getAudit()
          .filter((e) => accounts.some((a) => a.id === (e.before || e.after)?.accountId))
          .map((e, i) => (
            <div key={i} className="border-t py-2 flex items-center justify-between gap-2">
              <div className="min-w-0 truncate">
                {e.action} · {(e.before || e.after)?.note} · {(e.before || e.after)?.amount}
                <div className="text-xs text-muted-foreground">{new Date(e.at).toLocaleString()}</div>
              </div>
              {e.before && (e.action !== 'Delete' || !transactions.some((t) => t.id === e.before!.id)) && (
                <Button
                  variant="outline"
                  onClick={async () => {
                    if (!confirm('Restore this version?')) return
                    try {
                      store.saveTransaction(e.before!)
                      await flushLedger()
                      await qc.invalidateQueries()
                    } catch (err) {
                      alert(String(err))
                    }
                  }}
                >
                  Restore
                </Button>
              )}
            </div>
          ))}
      </details>
    </section>
  )
}
