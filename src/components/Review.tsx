import { useMemo, useState } from 'react'
import { useAccounts, useTransactions, useCategories } from '@/lib/queries'
import { AskAI } from './AskAI'
import { usePrivacy } from '@/lib/privacy'
import { Input } from './ui/input'

export function Review() {
  const { data: accounts = [] } = useAccounts(),
    { data: rows = [] } = useTransactions(),
    { data: categories = [] } = useCategories()
  const { formatAmount } = usePrivacy()
  const [id, select] = useState('')
  const [actual, setActual] = useState('')
  const account = accounts.find((a) => a.id === id)
  const warnings = useMemo(() => {
    const seen = new Set<string>()
    const flags = []
    const ids = new Set(accounts.map((a) => a.id)),
      cats = new Set(categories.map((c) => c.id))
    for (const t of rows) {
      const key = JSON.stringify([
        t.accountId,
        t.type,
        t.amount,
        t.date,
        t.note.trim().toLowerCase(),
        t.transferToAccountId,
      ])
      const issue = !ids.has(t.accountId)
        ? 'Unknown account'
        : t.type === 'transfer' && !ids.has(t.transferToAccountId || '')
          ? 'Check destination'
          : seen.has(key)
            ? 'Possible duplicate'
            : t.type !== 'transfer' && !cats.has(t.categoryId)
              ? 'Review category'
              : ''
      if (issue) flags.push({ issue, t })
      seen.add(key)
    }
    return flags
  }, [rows, accounts, categories])
  return (
    <div className="grid lg:grid-cols-2 gap-4 text-sm">
      <details className="p-4 bg-card rounded-xl border space-y-3 min-w-0">
        <summary className="cursor-pointer font-semibold">
          Reconcile balances · {warnings.length} entries to review
        </summary>
        <select
          aria-label="Account to reconcile"
          className="w-full bg-muted rounded p-2"
          value={id}
          onChange={(e) => {
            select(e.target.value)
            setActual('')
          }}
        >
          <option value="">Select account</option>
          {accounts.map((a) => (
            <option value={a.id} key={a.id}>
              {a.name}
            </option>
          ))}
        </select>
        {account && (
          <>
            <p>
              Ledger balance {formatAmount(account.balance, account.currency)}. Enter debt as a negative
              number.
            </p>
            <Input
              type="number"
              placeholder="Statement balance"
              value={actual}
              onChange={(e) => setActual(e.target.value)}
            />
            {actual && (
              <p>
                Difference {formatAmount(Number(actual) - account.balance, account.currency)} · Check missing
                entries in History before adjusting.
              </p>
            )}
          </>
        )}
        <div className="max-h-56 overflow-auto">
          {warnings.map(({ issue, t }) => (
            <p className="py-1 border-b break-words" key={t.id}>
              {issue} · {t.date} · {t.note} · {formatAmount(t.amount, t.currency)}
            </p>
          ))}
        </div>
      </details>
      <AskAI />
    </div>
  )
}
