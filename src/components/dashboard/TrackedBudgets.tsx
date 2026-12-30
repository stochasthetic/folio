import { Link } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import type { BudgetTreeItem } from '@/lib/types'
import { usePrivacy } from '@/lib/privacy'

export function TrackedBudgets({ budgets }: { budgets: BudgetTreeItem[] }) {
  const { isMasked, formatAmount } = usePrivacy()
  const visible = budgets.filter((b) => b.showOnHome !== false)
  return (
    <section className="rounded-2xl border bg-card px-4 py-2">
      <Link to="/budgets" className="flex min-h-11 items-center justify-between text-sm font-semibold">
        Tracked budgets <span className="text-primary text-xs">Manage</span>
      </Link>
      {!visible.length && (
        <Link to="/budgets" className="block py-3 text-sm text-muted-foreground">
          Choose budgets to display
        </Link>
      )}
      {visible.map((b) => (
        <Link
          key={b.id}
          to={'/budgets?budget=' + encodeURIComponent(b.id)}
          className="block py-3 border-t text-sm"
        >
          <div className="flex items-center justify-between gap-2">
            <span>{b.name}</span>
            <strong className="ml-auto">{formatAmount(b.totalSpend)}</strong>
            <ChevronRight size={16} />
          </div>
          {!isMasked && (
            <div className="h-1.5 mt-2 rounded-full bg-muted">
              <div
                className={'h-full rounded-full ' + (b.remaining < 0 ? 'bg-destructive' : 'bg-primary')}
                style={{ width: Math.min(100, b.percentUsed) + '%' }}
              />
            </div>
          )}
          <div className="mt-1 text-xs text-muted-foreground">
            {formatAmount(Math.abs(b.remaining))} {b.remaining < 0 ? 'over' : 'left'} · {b.transactionCount}{' '}
            transactions
          </div>
        </Link>
      ))}
    </section>
  )
}
