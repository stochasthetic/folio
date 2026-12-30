import { useState } from 'react'
import { Receipt } from 'lucide-react'
import { useAccounts, useCategories, useSaveBudget, useTransactions } from '@/lib/queries'
import { budgetTransactions, budgetWindow, dateKey, inBaseCurrency } from '@/lib/planning'
import { usePrivacy } from '@/lib/privacy'
import { FolioStore } from '@/lib/store'
import { formatDate } from '@/lib/utils'
import { AdaptiveSheet } from '@/components/ui/adaptive-sheet'
import { DynamicIcon } from '@/components/ui/dynamic-icon'
import { LedgerIcon } from '@/components/ui/ledger-icon'
import { Switch } from '@/components/ui/switch'
import { TransactionModal } from '@/components/modals/TransactionModal'
import type { BudgetTreeItem, Transaction } from '@/lib/types'

const PAGE_SIZE = 30

interface BudgetDetailsProps {
  budget: BudgetTreeItem | null
  onClose: () => void
}

export function BudgetDetails({ budget, onClose }: BudgetDetailsProps) {
  const today = dateKey()
  const windowRange = budget ? budgetWindow(budget, today) : null

  return (
    <AdaptiveSheet
      open={!!budget}
      onClose={onClose}
      title={budget?.name || 'Budget details'}
      subtitle={
        budget && windowRange
          ? `${budget.period}${budget.isRolling ? ' · rolling' : ''} · ${windowRange.start} – ${windowRange.end}`
          : undefined
      }
      icon={
        budget ? (
          <DynamicIcon name={budget.icon} className="h-4 w-4" style={{ color: budget.color }} />
        ) : undefined
      }
    >
      {budget && <BudgetDetailsBody key={budget.id} budget={budget} today={today} />}
    </AdaptiveSheet>
  )
}

function BudgetDetailsBody({ budget, today }: { budget: BudgetTreeItem; today: string }) {
  const { data: allTxs = [] } = useTransactions()
  const { data: accounts = [] } = useAccounts()
  const { data: categories = [] } = useCategories()
  const saveBudget = useSaveBudget()
  const { formatAmount } = usePrivacy()

  const [allTime, setAllTime] = useState(false)
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE)
  const [editingTx, setEditingTx] = useState<Transaction | null>(null)

  const base = FolioStore.getDefaultCurrency()
  const rates = FolioStore.getRates()
  const { transactions: normalized, missing } = inBaseCurrency(allTxs, accounts, base, rates)

  const originals = new Map(allTxs.map((t) => [t.id, t]))
  const normalizedOriginals = new Map(normalized.map((t) => [t.id, t]))
  const matched = budgetTransactions(budget, normalized, today, allTime)
  const matchedTotal = matched.reduce((sum, t) => sum + t.amount, 0)
  const visible = matched.slice(0, visibleCount)
  const remainingCount = matched.length - visible.length

  const win = budgetWindow(budget, today)
  const hasChildren = budget.children && budget.children.length > 0
  const isOver = budget.status === 'over'
  const isWarn = budget.status === 'warning'
  const showOnHome = budget.showOnHome !== false

  const handleToggleShowOnHome = (checked: boolean) => {
    const original = FolioStore.getBudgetById(budget.id)
    if (!original) return
    saveBudget.mutate({ ...original, showOnHome: checked })
  }

  const handleScopeChange = (nextAllTime: boolean) => {
    if (nextAllTime === allTime) return
    setAllTime(nextAllTime)
    setVisibleCount(PAGE_SIZE)
  }

  return (
    <div className="space-y-4">
      {missing.length > 0 && (
        <p role="alert" className="text-xs font-mono text-amber-600 dark:text-amber-400">
          Missing rates for {missing.join(', ')}. Those entries are excluded.
        </p>
      )}

      {/* Summary */}
      <div className="rounded-xl border border-border bg-background p-4 space-y-3">
        <div className="flex items-baseline justify-between gap-3 font-mono text-xs">
          <div>
            <span className="text-[10px] uppercase text-muted-foreground block">
              {hasChildren ? 'Accumulated Total Spend' : 'Current Spend'}
            </span>
            <span className="text-lg font-bold text-foreground tnum">
              {formatAmount(budget.totalSpend, base)}
            </span>
            {hasChildren && budget.directSpend > 0 && (
              <span className="text-[10px] text-muted-foreground block">
                ({formatAmount(budget.directSpend, base)} direct)
              </span>
            )}
          </div>
          <div className="text-right">
            <span className="text-[10px] uppercase text-muted-foreground block">
              {budget.autoSumChildren ? 'Rollup Ceiling' : 'Limit'}
            </span>
            <span className="text-sm font-semibold text-muted-foreground tnum">
              {formatAmount(budget.effectiveLimit, base)}
            </span>
          </div>
        </div>

        {budget.effectiveLimit > 0 && (
          <div className="space-y-1">
            <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  isOver ? 'bg-red-500' : isWarn ? 'bg-amber-500' : 'bg-emerald-500'
                }`}
                style={{ width: `${Math.min(budget.percentUsed, 100)}%` }}
              />
            </div>
            <div className="flex justify-between text-[11px] font-mono">
              <span
                className={
                  isOver
                    ? 'text-red-500 font-bold'
                    : isWarn
                      ? 'text-amber-500 font-bold'
                      : 'text-muted-foreground'
                }
              >
                {budget.percentUsed}% used
              </span>
              <span className="text-muted-foreground">
                {budget.remaining >= 0
                  ? `${formatAmount(budget.remaining, base)} left`
                  : `${formatAmount(Math.abs(budget.remaining), base)} over`}
              </span>
            </div>
          </div>
        )}

        <div className="text-[11px] font-mono text-muted-foreground space-y-0.5">
          <p>
            {budget.period} · {budget.manual ? 'Manual' : 'Automatic'} · {budget.transactionCount} payments
          </p>
          {budget.isRolling && (
            <p>
              Base {formatAmount(budget.amount, base)} · Carried {formatAmount(budget.carry, base)}
            </p>
          )}
          {budget.notes && <p className="pt-1 text-foreground/80">{budget.notes}</p>}
        </div>
      </div>

      {/* Show on Home Toggle */}
      <label
        htmlFor={`budget-show-on-home-${budget.id}`}
        className="flex items-center justify-between gap-3 rounded-xl border border-border bg-background px-4 py-3 min-h-12 cursor-pointer"
      >
        <div className="min-w-0">
          <span className="block text-xs font-mono font-semibold text-foreground">Show on Home</span>
          <span className="block text-[11px] text-muted-foreground">
            Include this budget in your Home overview.
          </span>
        </div>
        <Switch
          id={`budget-show-on-home-${budget.id}`}
          checked={showOnHome}
          disabled={saveBudget.isPending}
          onCheckedChange={handleToggleShowOnHome}
        />
      </label>

      {/* Transactions Section */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <Receipt className="h-4 w-4 text-muted-foreground" />
            <h3 className="font-mono text-xs font-bold text-foreground uppercase tracking-wider">
              Transactions ({matched.length})
            </h3>
          </div>
          <span className="font-mono text-xs font-bold text-foreground tnum">
            {formatAmount(matchedTotal, base)}
          </span>
        </div>

        {/* Cycle / All-time toggle */}
        <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-muted/60 p-1">
          <button
            type="button"
            aria-pressed={!allTime}
            onClick={() => handleScopeChange(false)}
            className={`min-h-11 rounded-lg text-xs font-mono font-semibold transition-colors cursor-pointer ${
              !allTime
                ? 'bg-background text-foreground shadow-2xs'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            This cycle
          </button>
          <button
            type="button"
            aria-pressed={allTime}
            onClick={() => handleScopeChange(true)}
            className={`min-h-11 rounded-lg text-xs font-mono font-semibold transition-colors cursor-pointer ${
              allTime
                ? 'bg-background text-foreground shadow-2xs'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            All time
          </button>
        </div>

        {!allTime && (
          <p className="text-[11px] font-mono text-muted-foreground">
            Showing {formatDate(win.start)} – {formatDate(win.end)}
          </p>
        )}

        <div className="rounded-xl border border-border bg-background divide-y divide-border overflow-hidden">
          {visible.length === 0 ? (
            <div className="p-6 text-center text-xs font-mono text-muted-foreground">
              {allTime
                ? 'No matching transactions recorded yet.'
                : 'No matching transactions in this cycle.'}
            </div>
          ) : (
            visible.map((tx, index) => {
              const cat = categories.find((c) => c.id === tx.categoryId)
              const acc = accounts.find((a) => a.id === tx.accountId)
              const normOrig = normalizedOriginals.get(tx.id)
              const isPartialSplit = !!normOrig && Math.abs(tx.amount - normOrig.amount) > 0.005

              return (
                <button
                  key={`${tx.id}:${index}`}
                  type="button"
                  onClick={() => setEditingTx(originals.get(tx.id) ?? null)}
                  className="w-full p-3 min-h-12 flex items-center justify-between gap-3 text-left text-xs hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset transition-colors cursor-pointer"
                  title="Tap to edit transaction"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className="h-8 w-8 rounded-lg flex items-center justify-center shrink-0"
                      style={{ backgroundColor: `${cat?.color || '#3B82F6'}18` }}
                    >
                      <LedgerIcon
                        name={cat?.name || 'General'}
                        icon={cat?.icon}
                        color={cat?.color || '#3B82F6'}
                        size={16}
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-medium text-foreground truncate">
                          {tx.note || tx.payee || cat?.name || 'Untitled'}
                        </span>
                        {tx.note && tx.payee && (
                          <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-muted text-muted-foreground">
                            @{tx.payee}
                          </span>
                        )}
                        {isPartialSplit && (
                          <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-primary/10 text-primary font-medium">
                            Split
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] font-mono text-muted-foreground truncate mt-0.5">
                        {formatDate(tx.date)}
                        {tx.time ? ` · ${tx.time}` : ''}
                        {cat ? ` · ${cat.name}` : ''}
                        {acc ? ` · ${acc.name}` : ''}
                      </div>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <div
                      className={`font-mono font-bold tnum ${
                        tx.type === 'income'
                          ? 'text-[var(--color-income)]'
                          : tx.type === 'expense'
                            ? 'text-[var(--color-destructive)]'
                            : 'text-[var(--color-transfer)]'
                      }`}
                    >
                      {tx.type === 'income' ? '+' : tx.type === 'expense' ? '-' : '⇄'}
                      {formatAmount(tx.amount, base)}
                    </div>
                    {isPartialSplit && normOrig && (
                      <div className="text-[10px] font-mono text-muted-foreground tnum">
                        of {formatAmount(normOrig.amount, base)}
                      </div>
                    )}
                  </div>
                </button>
              )
            })
          )}
        </div>

        {remainingCount > 0 && (
          <button
            type="button"
            onClick={() => setVisibleCount((count) => count + PAGE_SIZE)}
            className="w-full min-h-11 rounded-xl border border-border bg-muted/40 hover:bg-muted text-xs font-mono font-semibold text-foreground transition-colors cursor-pointer"
          >
            Load more ({remainingCount} remaining)
          </button>
        )}
      </div>

      <TransactionModal open={!!editingTx} onClose={() => setEditingTx(null)} transaction={editingTx} />
    </div>
  )
}
