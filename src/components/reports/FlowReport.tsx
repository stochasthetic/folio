import { useState } from 'react'
import { createPortal } from 'react-dom'
import { reportRows, type ReportFilters } from '@/lib/analytics/engine'
import { usePrivacy } from '@/lib/privacy'
import type { Account, ReportPeriodSummary, Transaction } from '@/lib/types'

interface Props {
  transactions: Transaction[]
  accounts: Account[]
  filters: ReportFilters
  summary: ReportPeriodSummary
  previous?: ReportPeriodSummary
  missing: string[]
  activeFilterLabels?: string[]
}

export function FlowReport({
  transactions,
  accounts,
  filters,
  summary,
  previous,
  missing,
  activeFilterLabels = [],
}: Props) {
  const { formatAmount: fmt } = usePrivacy()
  const [dimension, setDimension] = useState('Account')
  const groups = new Map<string, number>()
  const kind = filters.flowType === 'income' ? 'income' : 'expense'
  const total = kind === 'expense' ? summary.totalOutflow : summary.totalInflow
  const prior = kind === 'expense' ? previous?.totalOutflow : previous?.totalInflow
  for (const row of reportRows(transactions, filters)) {
    if (row.type !== kind) continue
    const name =
      dimension === 'Person'
        ? row.payee
        : dimension === 'Place'
          ? row.place
          : accounts.find((a) => a.id === row.accountId)?.name
    const key = name?.trim() || 'Unspecified'
    groups.set(key, (groups.get(key) || 0) + row.amount)
  }
  const rows = [...groups].sort((a, b) => b[1] - a[1])
  const paths = rows.slice(0, 5)
  if (rows.length > 5) paths.push(['All other', rows.slice(5).reduce((n, r) => n + r[1], 0)])
  const title = kind === 'expense' ? 'Spending' : 'Income'
  const caption = prior != null ? fmt(total - prior) + ' change from preceding interval' : ''
  const chart = total > 0 && (
    <div className="flex items-center gap-2 py-3 text-xs">
      <span className="w-1/4 break-all">
        <strong>{title}</strong>
        <br />
        {fmt(total)}
      </span>
      <svg
        viewBox={'0 0 100 ' + paths.length * 40}
        preserveAspectRatio="none"
        className="w-1/4"
        style={{ height: paths.length * 40 }}
        aria-label={title + ' by ' + dimension.toLowerCase()}
        role="img"
      >
        {paths.map(([, value], i) => (
          <path
            key={i}
            d={
              'M 0 ' +
              paths.length * 20 +
              ' C 50 ' +
              paths.length * 20 +
              ' 50 ' +
              (20 + i * 40) +
              ' 100 ' +
              (20 + i * 40)
            }
            stroke="currentColor"
            className="text-primary"
            strokeWidth={Math.max(1, (value / total) * 32)}
            fill="none"
            opacity=".72"
          />
        ))}
      </svg>
      <div className="min-w-0 grow">
        {paths.map(([label, v], i) => (
          <div key={i} className="h-10 flex flex-wrap content-center justify-between gap-x-1">
            <span className="truncate">{label}</span>
            <strong>{fmt(v)}</strong>
          </div>
        ))}
      </div>
    </div>
  )
  const table = (list: [string, number][]) => (
    <table className="w-full text-xs">
      <tbody>
        {list.map(([label, amount]) => (
          <tr className="border-b border-border" key={label}>
            <td className="py-2 break-all">{label}</td>
            <td className="text-right">{fmt(amount)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
  return (
    <section className="rounded-xl border border-border bg-card p-4">
      <div className="flex items-center flex-wrap gap-3 justify-between">
        <h2 className="font-semibold text-sm">{title} flow</h2>
        <select
          className="rounded-xl border bg-background px-4 min-h-11 text-sm"
          aria-label="Group flows by"
          value={dimension}
          onChange={(e) => setDimension(e.target.value)}
        >
          {['Person', 'Place', 'Account'].map((label) => (
            <option key={label}>{label}</option>
          ))}
        </select>
      </div>
      {chart || <p className="text-sm text-muted-foreground">No matching entries.</p>}
      <p className="text-xs text-muted-foreground">{caption}</p>
      {rows.length > 5 && (
        <details className="mt-3">
          <summary className="cursor-pointer text-xs">All {rows.length} groups</summary>
          {table(rows)}
        </details>
      )}
      {createPortal(
        <>
          <style>
            {
              '@media print { body:not(.folio-printing-library-report) > *:not(.folio-paper){display:none !important} body, .folio-paper{display:block !important; background:white !important;color:black !important} .folio-paper tr{break-inside:avoid} }'
            }
          </style>
          <article className="folio-paper hidden space-y-4">
            <h1 className="font-bold text-xl">
              Folio · {filters.startDate} – {filters.endDate}
            </h1>
            <p>
              Filtered {filters.flowType} · {summary.transactionCount} records
            </p>
            {activeFilterLabels.length > 0 && <p>Active filters: {activeFilterLabels.join(' · ')}</p>}
            {missing.length > 0 && <p>Missing rates, excluded currencies {missing.join(', ')}</p>}
            <p>
              Inflow {fmt(summary.totalInflow)} · Outflow {fmt(summary.totalOutflow)} · Net{' '}
              {fmt(summary.netSurplus)}
            </p>
            <h2>
              {title} by {dimension.toLowerCase()}
            </h2>
            {chart}
            <p>{caption}</p>
            {table(rows)}
            <h2>{title} by category</h2>
            {table(summary.categoryBreakdown.map((c) => [c.categoryName, c.totalAmount]))}
          </article>
        </>,
        document.body,
      )}
    </section>
  )
}
