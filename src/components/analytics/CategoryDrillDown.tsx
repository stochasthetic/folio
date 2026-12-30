import { useState } from 'react'
import { createPortal } from 'react-dom'
import { X, Receipt, Target } from 'lucide-react'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts'
import { useTransactions, useBudgets } from '@/lib/queries'
import { formatDate } from '@/lib/utils'

import { usePrivacy } from '@/lib/privacy'
import type { Category, Transaction } from '@/lib/types'
import { TransactionModal } from '@/components/modals/TransactionModal'

interface Props {
  report?: { rows: Transaction[]; range: string }
  category: Category | null
  onClose: () => void
  onOpenBudgetModal: (catId: string) => void
}

export function CategoryDrillDown({ report, category, onClose, onOpenBudgetModal }: Props) {
  const { data: allTxs = [] } = useTransactions()
  const { data: budgets = [] } = useBudgets()
  const [editingTx, setEditingTx] = useState<Transaction | null>(null)

  const { formatAmount, isMasked } = usePrivacy()
  if (!category) return null

  const categoryTxs = (report?.rows ?? allTxs).filter((t) => t.categoryId === category.id)
  const originals = new Map(allTxs.map((t) => [t.id, t]))
  const total = categoryTxs.reduce((sum, t) => sum + t.amount, 0)
  const budget = budgets.find((b) => b.categoryId === category.id)

  // Current month spend
  const now = new Date()
  const currentMonthPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
  const thisMonthTxs = categoryTxs.filter((t) => t.date.startsWith(currentMonthPrefix))
  const thisMonthSpend = thisMonthTxs.reduce((sum, t) => sum + t.amount, 0)

  const historyData = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - 5 + i, 1)
    const prefix = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0')
    return {
      month: d.toLocaleDateString('en-IN', { month: 'short' }),
      amount: categoryTxs.filter((t) => t.date.startsWith(prefix)).reduce((sum, t) => sum + t.amount, 0),
    }
  })

  const pct = budget ? Math.min(Math.round((thisMonthSpend / budget.amount) * 100), 100) : 0

  return createPortal(
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
      className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-xs"
    >
      <div className="w-full max-w-xl h-full bg-card border-l border-border p-6 shadow-2xl overflow-y-auto flex flex-col justify-between">
        <div>
          {/* Header */}
          <div className="flex items-center justify-between pb-4 border-b border-border">
            <div className="flex items-center gap-3">
              <span className="h-4 w-4 rounded-full" style={{ backgroundColor: category.color }} />
              <div>
                <h2 className="font-mono text-lg font-bold text-foreground">{category.name}</h2>
                <span className="text-[11px] font-mono text-muted-foreground uppercase">
                  Category Intelligence
                </span>
              </div>
            </div>
            <button
              onClick={onClose}
              className="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {report ? (
            <div className="my-4 p-4 rounded-2xl bg-background">
              <p className="text-xs text-muted-foreground">{report.range}</p>
              <strong className="text-xl">{formatAmount(total)}</strong>
            </div>
          ) : (
            <>
              {/* Quick Stats Grid */}
              <div className="grid grid-cols-2 gap-3 my-5">
                <div className="rounded-lg bg-background p-3 border border-border">
                  <span className="text-[10px] font-mono text-muted-foreground uppercase">
                    Spent This Month
                  </span>
                  <div className="text-xl font-mono font-bold text-foreground tnum mt-0.5">
                    {formatAmount(thisMonthSpend)}
                  </div>
                  <span className="text-[11px] text-muted-foreground font-mono">
                    {thisMonthTxs.length} transactions
                  </span>
                </div>

                <div className="rounded-lg bg-background p-3 border border-border">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-mono text-muted-foreground uppercase">
                      Monthly Limit
                    </span>
                    <button
                      onClick={() => onOpenBudgetModal(category.id)}
                      className="text-[10px] font-mono text-primary hover:underline"
                    >
                      Edit
                    </button>
                  </div>
                  <div className="text-xl font-mono font-bold text-foreground tnum mt-0.5">
                    {budget ? formatAmount(budget.amount) : 'No limit'}
                  </div>
                  <span className="text-[11px] text-muted-foreground font-mono">
                    {budget ? `${pct}% used` : 'Tap to set limit'}
                  </span>
                </div>
              </div>

              {/* Mini Bar Chart */}
              <div className="rounded-lg border border-border bg-background p-4 mb-6">
                <h3 className="font-mono text-xs font-semibold text-foreground mb-3 uppercase tracking-wider">
                  6-Month Spend Trend
                </h3>
                <div className="h-44 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={historyData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                      <XAxis dataKey="month" stroke="#64748B" fontSize={11} tickLine={false} />
                      <YAxis
                        stroke="#64748B"
                        fontSize={11}
                        tickLine={false}
                        tickFormatter={(v) =>
                          isMasked ? '•••' : new Intl.NumberFormat('en-IN', { notation: 'compact' }).format(v)
                        }
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#111827',
                          borderColor: 'rgba(255,255,255,0.1)',
                          borderRadius: '6px',
                          fontSize: '11px',
                          fontFamily: 'monospace',
                        }}
                        formatter={(v) => [formatAmount(Number(v) || 0), 'Spend']}
                      />
                      <Bar dataKey="amount" fill={category.color || '#3B82F6'} radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </>
          )}
          {/* Historical Transactions List */}
          <div>
            <div className="flex items-center gap-2 mb-3">
              <Receipt className="h-4 w-4 text-muted-foreground" />
              <h3 className="font-mono text-xs font-bold text-foreground uppercase tracking-wider">
                {report ? 'Matching entries' : 'All transactions'} ({categoryTxs.length})
              </h3>
            </div>

            <div className="rounded-lg border border-border bg-background divide-y divide-border overflow-hidden">
              {categoryTxs.length === 0 ? (
                <div className="p-6 text-center text-xs font-mono text-muted-foreground">
                  No recorded transactions in this category yet.
                </div>
              ) : (
                categoryTxs.map((t, index) => (
                  <div
                    key={t.id + ':' + index}
                    onClick={() => setEditingTx(originals.get(t.id) ?? null)}
                    className="p-3 flex items-center justify-between text-xs hover:bg-muted/40 transition-colors cursor-pointer"
                    title="Click to view or edit transaction"
                  >
                    <div>
                      <div className="font-medium text-foreground">{t.note || 'Untitled'}</div>
                      <div className="text-[11px] font-mono text-muted-foreground">{formatDate(t.date)}</div>
                    </div>
                    <div
                      className={`font-mono font-bold tnum ${
                        t.type === 'income'
                          ? 'text-[var(--color-income)]'
                          : t.type === 'expense'
                            ? 'text-[var(--color-destructive)]'
                            : 'text-[var(--color-transfer)]'
                      }`}
                    >
                      {t.type === 'income' ? '+' : t.type === 'expense' ? '-' : '⇄'}
                      {formatAmount(t.amount, report ? undefined : t.currency)}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {category.type === 'expense' && (
          <div className="pt-4 border-t border-border mt-6 flex justify-end">
            <button
              onClick={() => onOpenBudgetModal(category.id)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-primary text-primary-foreground font-mono text-xs font-semibold hover:opacity-90"
            >
              <Target className="h-3.5 w-3.5" />
              <span>{budget ? 'Adjust Budget' : 'Set New Budget'}</span>
            </button>
          </div>
        )}
      </div>

      {/* Edit Transaction Modal */}
      <TransactionModal open={!!editingTx} onClose={() => setEditingTx(null)} transaction={editingTx} />
    </div>,
    document.body,
  )
}
