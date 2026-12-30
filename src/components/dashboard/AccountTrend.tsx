import { useMemo } from 'react'
import type { Account, Transaction } from '@/lib/types'
import { dateKey, addDays } from '@/lib/planning'
import { usePrivacy } from '@/lib/privacy'

export function AccountTrend({ account, transactions }: { account: Account; transactions: Transaction[] }) {
  const { isMasked, formatAmount } = usePrivacy()
  const today = dateKey()
  const trend = useMemo(() => {
    const first = addDays(today, -29)
    const delta = new Map<string, number>()
    let count = 0
    for (const tx of transactions) {
      if (tx.date < first || tx.date > today) continue
      const amount =
        tx.accountId === account.id
          ? tx.type === 'income'
            ? tx.amount
            : -tx.amount
          : tx.transferToAccountId === account.id
            ? (tx.receivedAmount ?? tx.amount)
            : undefined
      if (amount === undefined) continue
      count++
      delta.set(tx.date, (delta.get(tx.date) || 0) + amount)
    }
    let sum = 0
    const series = [0, ...Array.from({ length: 30 }, (_, i) => (sum += delta.get(addDays(first, i)) || 0))]
    const lo = Math.min(...series),
      hi = Math.max(...series)
    const points = series
      .map((v, i) => i * 10 + ',' + (hi === lo ? 23 : 42 - (38 * (v - lo)) / (hi - lo)))
      .join(' ')
    return { count, sum, points }
  }, [account.id, today, transactions])
  if (account.archived || isMasked || !trend.count) return null
  return (
    <div className="mt-3">
      <svg
        className="h-12 w-full"
        role="img"
        aria-label="Cumulative net movement over 30 days"
        viewBox="0 0 300 46"
        preserveAspectRatio="none"
      >
        <polygon fill={account.color} opacity=".14" points={'0,46 ' + trend.points + ' 300,46'} />
        <polyline
          fill="none"
          stroke={account.color}
          strokeWidth="2.5"
          strokeLinejoin="round"
          points={trend.points}
        />
      </svg>
      <div className="flex justify-between text-xs text-muted-foreground mt-1">
        <span>30 days · {trend.count} entries</span>
        <span>
          {trend.sum > 0 ? '+' : ''}
          {formatAmount(trend.sum, account.currency)}
        </span>
      </div>
    </div>
  )
}
