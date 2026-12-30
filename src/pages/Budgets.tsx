import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  Target,
  PlusCircle,
  CalendarClock,
  Trash2,
  FolderTree,
  ChevronDown,
  Plus,
  Edit2,
  Receipt,
} from 'lucide-react'
import {
  useSubscriptions,
  useMonthlyRecurringCommitment,
  useCategories,
  useDeleteSubscription,
  useDeleteBudget,
  useMoveSubscription,
  useBudgetTree,
} from '@/lib/queries'
import { usePrivacy } from '@/lib/privacy'
import { dateKey, budgetWindow, budgetTotals } from '@/lib/planning'
import { useQueryClient } from '@tanstack/react-query'
import { useUndo } from '@/lib/undo'
import { FolioStore } from '@/lib/store'
import { ConfirmModal } from '@/components/modals/ConfirmModal'
import { DynamicIcon } from '@/components/ui/dynamic-icon'
import { CollapsibleSection } from '@/components/ui/collapsible-section'
import { ReorderButtons } from '@/components/ui/reorder-buttons'
import { BudgetModal } from '@/components/modals/BudgetModal'
import { SubscriptionModal } from '@/components/modals/SubscriptionModal'
import { BudgetDetails } from '@/components/BudgetDetails'
import { CategoryDrillDown } from '@/components/analytics/CategoryDrillDown'
import type { Category, RecurringSubscription, Budget, BudgetTreeItem } from '@/lib/types'

function findBudgetNode(nodes: BudgetTreeItem[], id: string | null): BudgetTreeItem | null {
  if (!id) return null
  for (const node of nodes) {
    if (node.id === id) return node
    const found = findBudgetNode(node.children, id)
    if (found) return found
  }
  return null
}

function BudgetTreeNode({
  node,
  onAddSub,
  onEdit,
  onDelete,
  onDrillDown,
  onViewTransactions,
  collapsedMap,
  onToggleCollapse,
  formatCurrency,
}: {
  node: BudgetTreeItem
  onAddSub: (parentId: string) => void
  onEdit: (budget: Budget) => void
  onDelete: (budget: Budget) => void
  onDrillDown: (catId?: string) => void
  onViewTransactions: (budget: BudgetTreeItem) => void
  collapsedMap: Record<string, boolean>
  onToggleCollapse: (id: string) => void
  formatCurrency: (amount: number, cur?: string) => string
}) {
  const hasChildren = node.children && node.children.length > 0
  const isCollapsed = collapsedMap[node.id] || false
  const isOver = node.status === 'over'
  const isWarn = node.status === 'warning'

  return (
    <div
      className={`space-y-2.5 ${node.depth > 0 ? 'ml-3 sm:ml-6 pl-2.5 sm:pl-4 border-l-2 border-border/70 relative' : ''}`}
    >
      <div
        className={`group rounded-xl border p-4 transition-all flex flex-col justify-between shadow-2xs relative ${
          node.depth === 0
            ? 'bg-card border-border hover:border-foreground/30 shadow-xs'
            : node.depth === 1
              ? 'bg-card/80 border-border/80 hover:border-primary/40'
              : 'bg-muted/30 border-border/60 hover:border-primary/40'
        }`}
      >
        <div>
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2.5 min-w-0">
              {hasChildren && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    onToggleCollapse(node.id)
                  }}
                  className="p-1 rounded hover:bg-muted text-muted-foreground hover:text-foreground cursor-pointer"
                  title={isCollapsed ? 'Expand sub-budgets' : 'Collapse sub-budgets'}
                >
                  <ChevronDown
                    className={`h-4 w-4 transition-transform ${isCollapsed ? '-rotate-90' : ''}`}
                  />
                </button>
              )}

              <div
                className="h-8 w-8 rounded-lg flex items-center justify-center shrink-0 shadow-xs"
                style={{ backgroundColor: `${node.color}15`, color: node.color }}
              >
                <DynamicIcon name={node.icon} className="h-4 w-4" style={{ color: node.color }} />
              </div>

              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <h3 className="font-mono text-sm font-bold text-foreground truncate">
                    {node.categoryId ? (
                      <button
                        className="hover:underline cursor-pointer"
                        onClick={() => onDrillDown(node.categoryId!)}
                      >
                        {node.name}
                      </button>
                    ) : (
                      node.name
                    )}
                  </h3>
                  <span className="text-[9px] font-mono px-1.5 py-0.2 rounded uppercase font-semibold bg-muted text-muted-foreground">
                    {node.period} {node.isRolling && '· rolling'} · {budgetWindow(node).start} –{' '}
                    {budgetWindow(node).end}
                  </span>
                  {hasChildren && (
                    <span className="text-[9px] font-mono px-1.5 py-0.2 rounded uppercase font-bold bg-primary/10 text-primary">
                      {node.children.length} sub-budget{node.children.length > 1 ? 's' : ''}
                    </span>
                  )}
                  {node.autoSumChildren && (
                    <span className="text-[9px] font-mono px-1.5 py-0.2 rounded uppercase font-semibold bg-amber-500/10 text-amber-500">
                      Auto-Sum
                    </span>
                  )}
                  {node.showOnHome === false && (
                    <span className="text-[9px] font-mono px-1.5 py-0.2 rounded uppercase font-semibold bg-muted text-muted-foreground">
                      Hidden on Home
                    </span>
                  )}
                </div>

                {node.path.length > 1 && (
                  <p className="text-[10px] font-mono text-muted-foreground truncate">
                    {node.path.slice(0, -1).join(' ↳ ')}
                  </p>
                )}
              </div>
            </div>

            {/* Quick Actions on every node */}
            <div className="flex items-center gap-1.5 ml-auto">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  onAddSub(node.id)
                }}
                className="px-2 py-1 rounded bg-muted/70 hover:bg-muted text-foreground text-[10px] font-mono font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                title={`Add sub-budget inside ${node.name}`}
              >
                <Plus className="h-3 w-3 text-primary" />
                <span>Sub</span>
              </button>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  onEdit(node)
                }}
                className="size-11 grid place-items-center rounded text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
                title="Edit budget"
              >
                <Edit2 className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  onDelete(node)
                }}
                className="size-11 grid place-items-center rounded text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors cursor-pointer"
                title="Delete budget"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Amounts Row */}
          <div className="mt-3 flex items-baseline justify-between font-mono text-xs">
            <div>
              <span className="text-[10px] uppercase text-muted-foreground block">
                {hasChildren ? 'Accumulated Total Spend' : 'Current Spend'}
              </span>
              <span className="text-base font-bold text-foreground tnum">
                {formatCurrency(node.totalSpend)}
              </span>
              {hasChildren && node.directSpend > 0 && (
                <span className="text-[10px] text-muted-foreground block">
                  ({formatCurrency(node.directSpend)} direct)
                </span>
              )}
            </div>

            <div className="text-right">
              <span className="text-[10px] uppercase text-muted-foreground block">
                {node.autoSumChildren ? 'Rollup Ceiling' : 'Limit'}
              </span>
              <span className="text-sm font-semibold text-muted-foreground tnum">
                {formatCurrency(node.effectiveLimit)}
              </span>
            </div>
          </div>

          <div className="mt-2 text-xs text-muted-foreground">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span>
                {node.period} · {node.manual ? 'Manual' : 'Automatic'} · {node.transactionCount} payments
              </span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  onViewTransactions(node)
                }}
                className="inline-flex min-h-11 md:min-h-8 items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-mono font-semibold text-primary hover:bg-primary/10 transition-colors cursor-pointer shrink-0"
                title={`View transactions for ${node.name}`}
              >
                <Receipt className="h-3.5 w-3.5" />
                <span>View transactions</span>
              </button>
            </div>
            {node.isRolling && (
              <p>
                Base {formatCurrency(node.amount)} · Carried {formatCurrency(node.carry)}
              </p>
            )}
            {!node.effectiveLimit && node.totalSpend > 0 && (
              <p className="text-destructive">{formatCurrency(node.totalSpend)} over the available limit</p>
            )}
          </div>
          {/* Progress Bar */}
          {node.effectiveLimit > 0 && (
            <div className="mt-2.5 space-y-1">
              <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${
                    isOver ? 'bg-red-500' : isWarn ? 'bg-amber-500' : 'bg-emerald-500'
                  }`}
                  style={{ width: `${Math.min(node.percentUsed, 100)}%` }}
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
                  {node.percentUsed}% used
                </span>
                <span className="text-muted-foreground">
                  {node.remaining >= 0
                    ? `${formatCurrency(node.remaining)} left`
                    : `${formatCurrency(Math.abs(node.remaining))} over`}
                </span>
              </div>
            </div>
          )}

          {node.notes && <p className="mt-2 text-[11px] text-muted-foreground font-mono">{node.notes}</p>}
        </div>
      </div>

      {/* Recursive Children Rendering */}
      {hasChildren && !isCollapsed && (
        <div className="space-y-2.5">
          {node.children.map((child) => (
            <BudgetTreeNode
              key={child.id}
              node={child}
              onAddSub={onAddSub}
              onEdit={onEdit}
              onDelete={onDelete}
              onDrillDown={onDrillDown}
              onViewTransactions={onViewTransactions}
              collapsedMap={collapsedMap}
              onToggleCollapse={onToggleCollapse}
              formatCurrency={formatCurrency}
            />
          ))}
        </div>
      )}
    </div>
  )
}

export function Budgets() {
  const { data: budgetTree = [] } = useBudgetTree()

  const { data: schedules = [] } = useSubscriptions()
  const accounts = FolioStore.getAccounts()
  const subscriptions = schedules.filter((s) => accounts.some((a) => a.id === s.accountId))
  const { data: monthlyCommitment = 0 } = useMonthlyRecurringCommitment()
  const { data: categories = [] } = useCategories()
  const deleteSub = useDeleteSubscription()
  const { formatAmount: formatCurrency } = usePrivacy()
  const missing = FolioStore.getNetWorthSummary().missing
  const deleteBudget = useDeleteBudget()
  const moveSub = useMoveSubscription()

  const [budgetModalOpen, setBudgetModalOpen] = useState(false)
  const [subModalOpen, setSubModalOpen] = useState(false)
  const [editingSub, setEditingSub] = useState<RecurringSubscription | null>(null)
  const [editingBudget, setEditingBudget] = useState<Budget | null>(null)
  const [targetParentId, setTargetParentId] = useState<string | null>(null)
  const [deletingBudget, setDeletingBudget] = useState<Budget | null>(null)
  const [collapsedMap, setCollapsedMap] = useState<Record<string, boolean>>({})
  const [drillDownCategory, setDrillDownCategory] = useState<Category | null>(null)
  const [deletingSub, setDeletingSub] = useState<RecurringSubscription | null>(null)
  const [searchParams, setSearchParams] = useSearchParams()
  const selectedBudget = findBudgetNode(budgetTree, searchParams.get('budget'))

  const handleViewTransactions = (node: BudgetTreeItem) => {
    const next = new URLSearchParams(searchParams)
    next.set('budget', node.id)
    setSearchParams(next, { replace: true })
  }

  const handleCloseBudgetDetails = () => {
    if (window.location.pathname !== '/budgets') return
    const current = new URLSearchParams(window.location.search)
    if (!current.has('budget')) return
    current.delete('budget')
    setSearchParams(current, { replace: true })
  }

  const toggleCollapse = (id: string) => setCollapsedMap((p) => ({ ...p, [id]: !p[id] }))
  const { showUndo } = useUndo()
  const qc = useQueryClient()

  const handleConfirmDeleteSub = () => {
    if (!deletingSub) return
    const backup = { ...deletingSub }
    deleteSub.mutate(deletingSub.id, {
      onSuccess: () => {
        showUndo(`Deleted subscription "${backup.name}"`, () => {
          FolioStore.saveSubscription(backup)
          qc.invalidateQueries({ queryKey: ['subscriptions'] })
        })
      },
    })
  }
  // Aggregates
  // Root Aggregates across all trees
  const { active, totalAllocated, totalSpent, overlaps, available } = budgetTotals(budgetTree)
  const totalPct = totalAllocated > 0 ? Math.round((totalSpent / totalAllocated) * 100) : 0

  const handleOpenBudgetForCat = (_catId?: string) => {
    setEditingBudget(null)
    setTargetParentId(null)
    setBudgetModalOpen(true)
  }

  const handleOpenDrillDown = (catId: string) => {
    const cat = categories.find((c) => c.id === catId)
    if (cat) setDrillDownCategory(cat)
  }

  return (
    <div className="space-y-4 animate-fade-in">
      {missing.length > 0 && (
        <p role="alert">Missing rates for {missing.join(', ')}. Those entries are excluded.</p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
        <span className="font-mono text-xs font-bold text-muted-foreground uppercase tracking-wider">
          Budgets
        </span>
        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              setEditingBudget(null)
              setTargetParentId(null)
              setBudgetModalOpen(true)
            }}
            className="inline-flex items-center min-h-11 gap-1.5 px-3 py-1.5 rounded-xl border border-border bg-card font-mono text-xs font-semibold hover:bg-muted transition-colors cursor-pointer"
          >
            <FolderTree className="h-3.5 w-3.5 text-primary" />
            <span>Add budget</span>
          </button>
          <button
            onClick={() => setSubModalOpen(true)}
            className="inline-flex items-center min-h-11 gap-1.5 px-3 py-1.5 rounded-xl bg-primary text-primary-foreground font-mono text-xs font-semibold hover:opacity-90 shadow-xs cursor-pointer"
          >
            <PlusCircle className="h-3.5 w-3.5" />
            <span>Add Subscription</span>
          </button>
        </div>
      </div>
      {/* KPI Top Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-center justify-between text-xs font-mono text-muted-foreground">
            <span>ACTIVE LIMITS</span>
            <Target className="h-4 w-4 text-primary" />
          </div>
          <div className="mt-2 text-lg [overflow-wrap:anywhere] font-mono font-bold text-foreground tnum">
            {formatCurrency(totalAllocated)}
          </div>
          <div className="mt-1 text-[11px] text-muted-foreground font-mono">After rollover</div>
        </div>

        <div className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-center justify-between text-xs font-mono text-muted-foreground">
            <span>IN BUDGETS</span>
            <span
              className={`h-2.5 w-2.5 rounded-full ${
                totalPct >= 100 ? 'bg-red-500' : totalPct >= 80 ? 'bg-amber-500' : 'bg-emerald-500'
              }`}
            />
          </div>
          <div className="mt-2 text-lg [overflow-wrap:anywhere] font-mono font-bold text-foreground tnum">
            {formatCurrency(totalSpent)}
          </div>
          <div className="mt-1 text-[11px] font-mono text-muted-foreground">
            {overlaps ? 'Unique spending' : 'Assigned expenses'}
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-center justify-between text-xs font-mono text-muted-foreground">
            <span>AVAILABLE</span>
          </div>
          <div className="mt-2 text-lg [overflow-wrap:anywhere] font-mono font-bold text-[var(--color-income)] tnum">
            {overlaps ? 'See limits' : formatCurrency(available)}
          </div>
          <div className="mt-1 text-[11px] text-muted-foreground font-mono">
            {overlaps ? 'Overlapping budgets' : 'Unused in each budget'}
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-center justify-between text-xs font-mono text-muted-foreground">
            <span>FIXED RECURRING</span>
            <CalendarClock className="h-4 w-4 text-blue-500" />
          </div>
          <div className="mt-2 text-lg [overflow-wrap:anywhere] font-mono font-bold text-foreground tnum">
            {formatCurrency(monthlyCommitment)}/mo
          </div>
          <div className="mt-1 text-[11px] text-muted-foreground font-mono">
            {subscriptions.filter((s) => s.active && (!s.pausedUntil || s.pausedUntil <= dateKey())).length}{' '}
            active schedules
          </div>
        </div>
      </div>

      {active.length > 0 && (
        <section className="rounded-2xl bg-card border p-4 text-sm space-y-2">
          <h2 className="font-semibold">Spending by budget</h2>
          {active.map((b) => (
            <div key={b.id} className="flex justify-between gap-3">
              <span>{b.name}</span>
              <span className="tnum">{formatCurrency(b.totalSpend)}</span>
            </div>
          ))}
          <p className="text-xs text-muted-foreground">
            {overlaps
              ? 'Shared expenses count once in the total.'
              : 'Only expenses in these budgets count here. Overspending in one does not reduce another’s allowance.'}
          </p>
        </section>
      )}
      {/* Your budgets Tree */}
      <CollapsibleSection id="budgets-tree" title="Your budgets" defaultOpen={true}>
        <div className="space-y-4 pt-1">
          {budgetTree.length === 0 ? (
            <div className="p-8 text-center text-xs font-mono text-muted-foreground border border-dashed border-border rounded-lg">
              Tap Add budget to set a spending limit.
            </div>
          ) : (
            <div className="space-y-4">
              {budgetTree.map((root) => (
                <BudgetTreeNode
                  key={root.id}
                  node={root}
                  onAddSub={(parentId) => {
                    setEditingBudget(null)
                    setTargetParentId(parentId)
                    setBudgetModalOpen(true)
                  }}
                  onEdit={(b) => {
                    setEditingBudget(FolioStore.getBudgetById(b.id))
                    setTargetParentId(null)
                    setBudgetModalOpen(true)
                  }}
                  onDelete={(b) => setDeletingBudget(FolioStore.getBudgetById(b.id))}
                  onDrillDown={(catId) => {
                    if (catId) handleOpenDrillDown(catId)
                  }}
                  onViewTransactions={handleViewTransactions}
                  collapsedMap={collapsedMap}
                  onToggleCollapse={toggleCollapse}
                  formatCurrency={formatCurrency}
                />
              ))}
            </div>
          )}
        </div>
      </CollapsibleSection>

      {/* Recurring Subscriptions & Fixed Obligations */}
      <CollapsibleSection
        id="budgets-subscriptions"
        title="Recurring Subscriptions & Bills"
        badge={
          <span className="text-[10px] bg-muted px-1.5 py-0.5 rounded font-mono text-muted-foreground">
            {subscriptions.length}
          </span>
        }
        icon={<CalendarClock className="h-4 w-4 text-blue-500" />}
        defaultOpen={true}
        action={
          <button
            onClick={() => setSubModalOpen(true)}
            className="text-xs font-mono text-primary hover:underline cursor-pointer"
          >
            + Add New
          </button>
        }
      >
        <div className="rounded-xl border border-border bg-card overflow-hidden">
          {/* Desktop Table View (>= 768px) */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-border bg-muted/40 font-mono text-[11px] text-muted-foreground uppercase tracking-wider">
                  <th className="py-3 px-4">Service</th>
                  <th className="py-3 px-4">Billing Day</th>
                  <th className="py-3 px-4">Next Due Date</th>
                  <th className="py-3 px-4">Cadence</th>
                  <th className="py-3 px-4 text-right">Cost</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border text-xs">
                {subscriptions.map((sub, idx) => (
                  <tr
                    key={sub.id}
                    onClick={() => setEditingSub(sub)}
                    className="hover:bg-muted/40 transition-colors cursor-pointer"
                    title="Click to view or edit subscription"
                  >
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-2">
                        <DynamicIcon
                          name={sub.icon || 'CalendarClock'}
                          className="h-4 w-4 shrink-0"
                          style={{ color: sub.color || '#3B82F6' }}
                        />
                        <div>
                          <div className="font-semibold text-foreground">
                            {sub.name} {!sub.active ? '· paused' : sub.autoRecord ? '· auto' : ''}
                          </div>
                          {sub.notes && (
                            <div className="text-[11px] text-muted-foreground mt-0.5">{sub.notes}</div>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 font-mono text-muted-foreground">{sub.type || 'expense'}</td>
                    <td className="py-3.5 px-4 font-mono text-foreground">{sub.nextDueDate}</td>
                    <td className="py-3.5 px-4 font-mono text-muted-foreground capitalize">
                      {sub.frequency === 'custom' && sub.customInterval
                        ? `Every ${sub.customInterval} ${sub.customUnit}`
                        : sub.frequency}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono font-bold text-foreground tnum">
                      {formatCurrency(sub.amount, accounts.find((a) => a.id === sub.accountId)?.currency)}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <ReorderButtons
                          onMoveUp={() => moveSub.mutate({ id: sub.id, direction: 'up' })}
                          onMoveDown={() => moveSub.mutate({ id: sub.id, direction: 'down' })}
                          canMoveUp={idx > 0}
                          canMoveDown={idx < subscriptions.length - 1}
                        />
                        <button
                          onClick={(e) => {
                            e.stopPropagation()
                            setDeletingSub(sub)
                          }}
                          className="size-11 grid place-items-center rounded text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
                          title="Delete Subscription"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile High-Density Subscription List (Zero horizontal scroll) */}
          <div className="md:hidden divide-y divide-border">
            {subscriptions.map((sub, idx) => (
              <div
                key={sub.id}
                onClick={() => setEditingSub(sub)}
                className="p-3.5 space-y-1.5 hover:bg-muted/40 transition-colors cursor-pointer"
                title="Tap to edit subscription"
              >
                {/* Line 1: Service Name & Cost */}
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <DynamicIcon
                      name={sub.icon || 'CalendarClock'}
                      className="h-4 w-4 shrink-0"
                      style={{ color: sub.color || '#3B82F6' }}
                    />
                    <div>
                      <div className="font-semibold text-xs text-foreground line-clamp-1">
                        {sub.name} {!sub.active ? '· paused' : sub.autoRecord ? '· auto' : ''}
                      </div>
                      {sub.notes && (
                        <div className="text-[11px] text-muted-foreground mt-0.5">{sub.notes}</div>
                      )}
                    </div>
                  </div>
                  <div className="font-mono text-xs font-bold text-foreground tnum shrink-0">
                    {formatCurrency(sub.amount, accounts.find((a) => a.id === sub.accountId)?.currency)}
                  </div>
                </div>

                {/* Line 2: Next due date • Cadence • Delete action */}
                <div className="flex items-center justify-between text-[11px] text-muted-foreground font-mono pt-1">
                  <div className="flex items-center gap-1.5">
                    <span>Due: {sub.nextDueDate}</span>
                    <span>•</span>
                    <span className="capitalize">
                      {sub.frequency === 'custom' && sub.customInterval
                        ? `Every ${sub.customInterval} ${sub.customUnit}`
                        : sub.frequency}
                    </span>
                    <span>•</span>
                    <span>{sub.type || 'expense'}</span>
                  </div>

                  <div className="flex items-center gap-1">
                    <ReorderButtons
                      onMoveUp={() => moveSub.mutate({ id: sub.id, direction: 'up' })}
                      onMoveDown={() => moveSub.mutate({ id: sub.id, direction: 'down' })}
                      canMoveUp={idx > 0}
                      canMoveDown={idx < subscriptions.length - 1}
                    />
                    <button
                      onClick={(e) => {
                        e.stopPropagation()
                        setDeletingSub(sub)
                      }}
                      className="p-1 -mr-1 rounded text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
                      title="Delete subscription"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </CollapsibleSection>

      {/* Modals & DrillDown */}
      <BudgetModal
        open={budgetModalOpen || !!editingBudget}
        onClose={() => {
          setBudgetModalOpen(false)
          setEditingBudget(null)
          setTargetParentId(null)
        }}
        budget={editingBudget}
        initialParentId={targetParentId}
      />
      <SubscriptionModal
        open={subModalOpen || !!editingSub}
        onClose={() => {
          setSubModalOpen(false)
          setEditingSub(null)
        }}
        subscription={editingSub}
      />
      <BudgetDetails budget={selectedBudget} onClose={handleCloseBudgetDetails} />
      <CategoryDrillDown
        category={drillDownCategory}
        onClose={() => setDrillDownCategory(null)}
        onOpenBudgetModal={(catId) => {
          setDrillDownCategory(null)
          handleOpenBudgetForCat(catId)
        }}
      />

      {/* Confirm Delete Dialog for Subscriptions */}
      <ConfirmModal
        open={!!deletingSub}
        onClose={() => setDeletingSub(null)}
        onConfirm={handleConfirmDeleteSub}
        title={`Delete Subscription "${deletingSub?.name}"?`}
        description={`Are you sure you want to delete ${deletingSub?.name} (${formatCurrency(deletingSub?.amount || 0)})? You can undo this action.`}
      />

      {/* Confirm Delete Dialog for Budget */}
      <ConfirmModal
        open={!!deletingBudget}
        onClose={() => setDeletingBudget(null)}
        onConfirm={() => {
          if (!deletingBudget) return
          const backup = { ...deletingBudget }
          deleteBudget.mutate(deletingBudget.id, {
            onSuccess: () => {
              showUndo(`Deleted budget "${backup.name || 'Untitled'}"`, () => {
                FolioStore.saveBudget(backup)
                qc.invalidateQueries({ queryKey: ['budgets'] })
                qc.invalidateQueries({ queryKey: ['budget-tree'] })
                qc.invalidateQueries({ queryKey: ['budget-summaries'] })
              })
            },
          })
        }}
        title={`Delete Budget "${deletingBudget?.name || 'Untitled'}"?`}
        description={`Are you sure you want to delete this budget (${formatCurrency(deletingBudget?.amount || 0)})? Any sub-budgets will be reassigned to its parent.`}
      />
    </div>
  )
}
