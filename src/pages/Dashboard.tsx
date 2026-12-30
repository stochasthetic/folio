import { useHomeOrder } from '@/components/dashboard/HomePreferences'
import { LedgerIcon } from '@/components/ui/ledger-icon'
import { ArrowLeftRight, RotateCcw, ChevronRight } from 'lucide-react'
import { useMemo, useState } from 'react'
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts'
import { TrendingUp, PlusCircle, Receipt, CalendarClock, Target, Paperclip } from 'lucide-react'
import { Link, useOutletContext } from 'react-router-dom'
import {
  useNetWorth,
  useCashflowTrends,
  useNetWorthHistory,
  useTransactions,
  useCategories,
  useBudgetTree,
  useSubscriptions,
  usePortfolioSummary,
  useOverviewWidgets,
} from '@/lib/queries'
import { formatDate } from '@/lib/utils'
import { FolioStore } from '@/lib/store'
import { budgetTotals, inBaseCurrency, occurrences, dateKey, addDays } from '@/lib/planning'
import { usePrivacy } from '@/lib/privacy'
import type { Transaction, TimeframeRange } from '@/lib/types'
import { DEFAULT_OVERVIEW_WIDGETS } from '@/lib/types'
import { TransactionModal } from '@/components/modals/TransactionModal'
import { CollapsibleSection } from '@/components/ui/collapsible-section'
import { Input } from '@/components/ui/input'
import { CalendarHeatmap } from '@/components/dashboard/CalendarHeatmap'
import { TrendProjectionCard } from '@/components/dashboard/TrendProjectionCard'
import { GoalsWidget } from '@/components/dashboard/GoalsWidget'
import { AchievementsWidget } from '@/components/dashboard/AchievementsWidget'
import { TrackedBudgets } from '@/components/dashboard/TrackedBudgets'
import {
  customHistory,
  timeframeBadgeLabel,
  type DashboardTimeframe,
} from '@/components/dashboard/customHistory'

const TIMEFRAME_OPTIONS: { id: DashboardTimeframe; label: string }[] = [
  { id: '1M', label: '1M' },
  { id: '3M', label: '3M' },
  { id: '6M', label: '6M' },
  { id: '1Y', label: '1Y' },
  { id: 'YTD', label: 'YTD' },
  { id: 'ALL', label: 'ALL' },
  { id: 'CUSTOM', label: 'Custom' },
]

export function Dashboard() {
  const { onOpenNewTransaction } = useOutletContext<{ onOpenNewTransaction: () => void }>()
  const [timeframe, setTimeframe] = useState<DashboardTimeframe>('6M')
  const [customStart, setCustomStart] = useState(() => addDays(dateKey(), -29))
  const [customEnd, setCustomEnd] = useState(() => dateKey())
  const isCustom = timeframe === 'CUSTOM'
  const presetRange: TimeframeRange = isCustom ? '6M' : timeframe
  const { data: nw } = useNetWorth()
  const { data: presetCashflow = [] } = useCashflowTrends(presetRange)
  const { data: presetNwHistory = [] } = useNetWorthHistory(presetRange)
  const { data: widgets = DEFAULT_OVERVIEW_WIDGETS } = useOverviewWidgets()
  const { data: transactions = [] } = useTransactions()
  const { data: categories = [] } = useCategories()
  const { data: budgetTree = [] } = useBudgetTree()
  const { data: subscriptions = [] } = useSubscriptions()
  const { data: portfolioSummary } = usePortfolioSummary()
  const order = useHomeOrder()
  const [repeat, setRepeat] = useState<Transaction | null>(null)
  const [editingTx, setEditingTx] = useState<Transaction | null>(null)
  const { formatAmount, isMasked } = usePrivacy()
  const compact = new Intl.NumberFormat('en-IN', {
    notation: 'compact',
    style: 'currency',
    currency: FolioStore.getDefaultCurrency(),
    maximumFractionDigits: 1,
  })

  const { active, totalAllocated, totalSpent, totalMonthlyBudget, overlaps } = budgetTotals(budgetTree)
  const overBudgetCats = active.filter((b) => b.status === 'over')
  const accounts = FolioStore.getAccounts().filter((a) => !a.archived)
  const base = FolioStore.getDefaultCurrency(),
    rates = FolioStore.getRates()
  const customResult = useMemo(() => {
    if (!isCustom) return null
    return customHistory(customStart, customEnd, FolioStore.getAccounts(), transactions, base, rates)
  }, [isCustom, customStart, customEnd, transactions, nw, base, rates])
  const cashflow = isCustom && customResult ? customResult.points : presetCashflow
  const nwHistory = isCustom && customResult ? customResult.points : presetNwHistory
  const rangeBadge = timeframeBadgeLabel(timeframe, customStart, customEnd, formatDate)
  const cashflowSubtitle =
    isCustom && customResult && !customResult.error
      ? `${customResult.granularity[0].toUpperCase()}${customResult.granularity.slice(1)} cash flow and retained surplus`
      : 'Monthly cash flow and retained surplus'
  const liquidCash = accounts
    .filter((a) => !a.excluded && (a.type === 'cash' || a.type === 'bank'))
    .reduce((n, a) => n + a.balance * (a.currency === base ? 1 : rates[a.currency] || 0), 0)
  const normalized = inBaseCurrency(transactions, FolioStore.getAccounts(), base, rates).transactions
  const nextUpcomingSub = subscriptions
    .filter(
      (x) => x.active && (!x.type || x.type === 'expense') && accounts.some((a) => a.id === x.accountId),
    )
    .map((s) => ({
      ...s,
      nextDueDate: occurrences(s, addDays(dateKey(), 366))[0],
      currency: accounts.find((a) => a.id === s.accountId)?.currency,
    }))
    .filter((s) => s.nextDueDate)
    .sort((a, b) => a.nextDueDate.localeCompare(b.nextDueDate))[0]
  const recentTxs = [...transactions]
    .sort((a, b) => (b.date + (b.time || '')).localeCompare(a.date + (a.time || '')))
    .slice(0, 6)

  const today = dateKey()
  const month = today.slice(0, 7)
  const previousDay = addDays(today, -1)
  const yesterday = transactions.filter(
    (t) => t.date === previousDay && t.type !== 'transfer' && accounts.some((a) => a.id === t.accountId),
  )
  const thirty = addDays(today, -29)
  const recent = normalized.filter((t) => t.date >= thirty && t.date <= today)
  const current = normalized.filter((t) => t.date.startsWith(month) && t.date <= today)
  const total = (rows: Transaction[], kind: string) =>
    rows.reduce((sum, t) => sum + (t.type === kind ? t.amount : 0), 0)
  const income = total(current, 'income'),
    spent = total(current, 'expense')
  const weekStart = addDays(today, -((new Date(today + 'T12:00').getDay() + 6) % 7))
  const week = Array.from({ length: 7 }, (_, i) => {
    const date = addDays(weekStart, i)
    return {
      date,
      amount: total(
        recent.filter((t) => t.date === date),
        'expense',
      ),
    }
  })
  const peak = Math.max(1, ...week.map((d) => d.amount))
  const categorySpend = new Map<string, number>()
  for (const tx of current)
    if (tx.type === 'expense')
      for (const line of tx.splits?.length ? tx.splits : [tx]) {
        categorySpend.set(line.categoryId, (categorySpend.get(line.categoryId) || 0) + line.amount)
      }
  const ranking = [...categorySpend].sort((a, b) => b[1] - a[1]).slice(0, 4)
  const amount = (n: number) => (isMasked ? '••••' : compact.format(n))
  const panel = 'block min-w-0 rounded-2xl border bg-card p-4 hover:border-primary/50'
  const strip = 'flex gap-2 overflow-x-auto snap-x pb-1'
  const title = (label: string) => (
    <h2 className="flex items-center justify-between gap-2 font-semibold text-sm mb-2">
      {label}
      <ChevronRight className="text-muted-foreground" size={16} />
    </h2>
  )
  const flows = [
    { name: 'Income', show: widgets.showIncome, value: income, color: 'text-[var(--color-income)]' },
    { name: 'Expenses', show: widgets.showExpense, value: spent, color: 'text-[var(--color-destructive)]' },
    { name: 'Net flow', show: widgets.showNet, value: income - spent, color: 'text-foreground' },
  ].filter((x) => x.show)
  const cards = {
    kpiCards: (
      <section className="space-y-2">
        <Link to="/accounts" className={panel + ' bg-linear-to-br from-primary/20 to-card'}>
          {title('Net worth')}
          <div
            className={
              'font-semibold tracking-tight tnum break-words ' +
              (widgets.compactHome ? 'text-xl' : 'text-3xl')
            }
          >
            {formatAmount(nw?.netWorth || 0)}
          </div>
          {!widgets.compactHome && (
            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
              <span>Assets {formatAmount(nw?.totalAssets || 0)}</span>
              <span>Liabilities {formatAmount(nw?.totalLiabilities || 0)}</span>
            </div>
          )}
        </Link>
        {flows.length > 0 && (
          <Link to="/reports" className="block rounded-2xl bg-card border px-3 py-3">
            <div className="text-xs text-muted-foreground flex justify-between mb-2">
              {new Date().toLocaleString('en-IN', { month: 'long', year: 'numeric' })}
              <span>
                {income > 0 && !isMasked ? Math.round(((income - spent) * 100) / income) + '% saved' : ''}
              </span>
            </div>
            <div className="flex divide-x">
              {flows.map((f) => (
                <div key={f.name} className="px-2 first:pl-0 last:pr-0 flex-1 min-w-0">
                  <p className="text-xs text-muted-foreground">{f.name}</p>
                  <strong className={'text-base tnum ' + f.color}>{amount(f.value)}</strong>
                </div>
              ))}
            </div>
          </Link>
        )}
      </section>
    ),
    repeatYesterday: yesterday.length > 0 && (
      <section>
        <h2 className="text-sm font-semibold mb-2">Repeat from yesterday</h2>
        <div className={strip}>
          {yesterday.map((t) => (
            <button
              type="button"
              key={t.id}
              className="snap-start flex items-center text-left gap-3 p-3 min-w-44 max-w-60 shrink-0 bg-card border rounded-2xl"
              onClick={() => setRepeat(t)}
            >
              <RotateCcw size={18} className="text-primary shrink-0" />
              <span className="min-w-0 text-sm">
                <span className="block truncate">
                  {t.note || categories.find((c) => c.id === t.categoryId)?.name || 'Payment'}
                </span>
                <small className="block text-muted-foreground truncate">
                  {accounts.find((a) => a.id === t.accountId)?.name}
                </small>
                <strong>{formatAmount(t.amount, t.currency)}</strong>
              </span>
            </button>
          ))}
        </div>
      </section>
    ),
    lastMonthFlow: (
      <Link to="/reports" className={panel}>
        {title('Last 30 days')}
        <div className={widgets.stackHome ? 'space-y-2' : 'grid grid-cols-2 gap-3'}>
          {(['income', 'expense'] as const).map((kind) => (
            <div key={kind} className={widgets.stackHome ? 'flex justify-between' : ''}>
              <p className="text-xs text-muted-foreground">{kind === 'income' ? 'Received' : 'Spent'}</p>
              <strong className="tnum text-sm [overflow-wrap:anywhere]">
                {formatAmount(total(recent, kind))}
              </strong>
            </div>
          ))}
        </div>
      </Link>
    ),
    weeklyHabits: (
      <Link to="/reports" className={panel}>
        {title('Spending habits')}
        <div className="flex justify-between items-baseline text-sm mb-3">
          <span>This week</span>
          <strong>{formatAmount(week.reduce((s, d) => s + d.amount, 0))}</strong>
        </div>
        {!widgets.compactHome && !isMasked && (
          <div className="flex gap-2 items-end">
            {week.map((d, i) => (
              <div
                key={d.date}
                className="flex-1 text-center text-xs text-muted-foreground"
                title={d.date + ' · ' + formatAmount(d.amount)}
              >
                <div
                  className={
                    'rounded-lg mb-1 ' +
                    (d.date === today ? 'bg-primary' : d.amount ? 'bg-primary/45' : 'bg-muted')
                  }
                  style={{ height: Math.max(4, (d.amount * 56) / peak) }}
                />
                {['M', 'T', 'W', 'T', 'F', 'S', 'S'][i]}
              </div>
            ))}
          </div>
        )}
      </Link>
    ),
    accountStrip: (
      <section>
        <Link to="/accounts" className="block pt-2">
          {title('Accounts')}
        </Link>
        <div className={widgets.stackHome ? 'space-y-1' : strip}>
          {accounts.map((a) => (
            <Link
              to="/accounts"
              key={a.id}
              className={
                'flex items-center gap-3 rounded-2xl border bg-card p-3 snap-start shrink-0 ' +
                (widgets.stackHome ? '' : 'min-w-44 max-w-60')
              }
            >
              <LedgerIcon name={a.name} kind={a.type} color={a.color} icon={a.icon} />
              <div className="min-w-0 text-sm">
                <p className="truncate text-muted-foreground">{a.name}</p>
                <strong>{formatAmount(a.balance, a.currency)}</strong>
              </div>
            </Link>
          ))}
        </div>
      </section>
    ),
    trackedBudgets: <TrackedBudgets budgets={active} />,
    reportLinks: (
      <Link to="/reports" className={panel}>
        {title('Top categories this month')}
        {ranking.length === 0 && 'No expenses yet'}
        {ranking.map(([id, value]) => {
          const c = categories.find((c) => c.id === id)
          return (
            <div key={id} className="mt-3 text-sm">
              <div className="flex justify-between gap-2">
                <span className="truncate">{c?.name || 'Uncategorized'}</span>
                <strong>{formatAmount(value)}</strong>
              </div>
              {!isMasked && (
                <div
                  className="h-1.5 mt-1 rounded-full"
                  style={{
                    backgroundColor: c?.color || 'var(--primary)',
                    width: (spent ? (100 * value) / spent : 0) + '%',
                  }}
                />
              )}
            </div>
          )
        })}
      </Link>
    ),
    recentTransactions: (
      <CollapsibleSection
        id="dashboard-recent"
        title="Recent"
        icon={<Receipt className="h-4 w-4 text-primary" />}
        badge={
          <span className="text-[10px] bg-muted px-1.5 py-0.5 rounded font-mono text-muted-foreground">
            {transactions.length}
          </span>
        }
        action={
          <Link
            to="/transactions"
            className="inline-flex items-center min-h-11 text-sm text-primary hover:underline"
          >
            View all →
          </Link>
        }
        defaultOpen={true}
      >
        <div className="rounded-xl border border-border bg-card overflow-hidden divide-y divide-border">
          {recentTxs.map((tx) => {
            const cat = categories.find((c) => c.id === tx.categoryId)
            const transfer = tx.type === 'transfer'

            return (
              <button
                type="button"
                key={tx.id}
                onClick={() => setEditingTx(tx)}
                className="p-3 w-full text-left flex items-center justify-between gap-2 hover:bg-muted/40 transition-colors cursor-pointer"
                title="Click to view or edit transaction"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className="rounded-2xl size-10 shrink-0 grid place-items-center bg-muted"
                    style={{
                      backgroundColor:
                        'color-mix(in srgb, ' + (cat?.color || 'var(--primary)') + ' 15%, var(--card))',
                    }}
                  >
                    {transfer ? (
                      <ArrowLeftRight size={19} />
                    ) : (
                      <LedgerIcon
                        name={cat?.name || ''}
                        icon={cat?.icon}
                        size={19}
                        color={cat?.color || '#64748b'}
                      />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-foreground truncate flex items-center gap-1.5">
                      <span className="truncate">{tx.note || cat?.name || 'Transaction'}</span>
                      {tx.attachments && tx.attachments.length > 0 && (
                        <span className="inline-flex items-center gap-0.5 text-[9px] bg-primary/15 text-primary px-1 py-0.2 rounded font-mono shrink-0">
                          <Paperclip className="h-2.5 w-2.5" />
                          <span>{tx.attachments.length}</span>
                        </span>
                      )}
                    </p>
                    <div className="flex items-center gap-2 mt-0.5 text-[11px] text-muted-foreground font-mono">
                      <span className="truncate">{transfer ? 'Transfer' : cat?.name || 'General'}</span>
                      <span>•</span>
                      <span>
                        {formatDate(tx.date)}
                        {tx.time ? ` ${tx.time}` : ''}
                      </span>
                    </div>
                  </div>
                </div>

                <div
                  className={`font-mono text-xs font-bold tnum shrink-0 ${
                    tx.type === 'income'
                      ? 'text-[var(--color-income)]'
                      : tx.type === 'expense'
                        ? 'text-[var(--color-destructive)]'
                        : 'text-[var(--color-transfer)]'
                  }`}
                >
                  {tx.type === 'income' ? '+' : tx.type === 'expense' ? '-' : '⇄'}
                  {formatAmount(tx.amount, tx.currency)}
                </div>
              </button>
            )
          })}
        </div>
      </CollapsibleSection>
    ),
    calendarHeatmap: <CalendarHeatmap transactions={normalized} />,
    insightsAlerts: (
      <CollapsibleSection id="dashboard-insights" title="Insights & bills" defaultOpen={true}>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Portfolio Returns Strip */}
          <Link
            to="/investments"
            className="rounded-xl border border-border bg-card p-4 hover:border-foreground/30 transition-all flex items-center justify-between shadow-2xs group"
          >
            <div className="flex items-center gap-3">
              <div className="h-8 w-8 rounded-lg bg-purple-500/10 text-purple-500 flex items-center justify-center">
                <TrendingUp className="h-4 w-4" />
              </div>
              <div>
                <div className="font-mono text-xs font-bold text-foreground group-hover:text-primary transition-colors">
                  Portfolio P&L
                </div>
                <p className="text-[11px] text-muted-foreground mt-0.5 font-mono">
                  {portfolioSummary ? (
                    <span>
                      {formatAmount(portfolioSummary.totalPortfolioValue)} (
                      <strong
                        className={
                          portfolioSummary.totalUnrealizedPnL >= 0
                            ? 'text-[var(--color-income)]'
                            : 'text-[var(--color-destructive)]'
                        }
                      >
                        {portfolioSummary.totalUnrealizedPnL >= 0 ? '+' : ''}
                        {portfolioSummary.totalReturnPercent.toFixed(1)}%
                      </strong>
                      )
                    </span>
                  ) : (
                    <span>No positions</span>
                  )}
                </p>
              </div>
            </div>
            <span className="font-mono text-xs text-primary font-medium group-hover:underline">
              Holdings →
            </span>
          </Link>
          <Link
            to="/budgets"
            className="rounded-xl border border-border bg-card p-4 hover:border-foreground/30 transition-all flex items-center justify-between shadow-2xs group"
          >
            <div className="flex items-center gap-3">
              <div className="h-8 w-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                <Target className="h-4 w-4" />
              </div>
              <div>
                <div className="font-mono text-xs font-bold text-foreground group-hover:text-primary transition-colors">
                  Budget Guardrails
                </div>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  {overBudgetCats.length > 0 ? (
                    <span className="text-red-500 font-semibold">
                      {overBudgetCats.length} budget(s) at limit
                    </span>
                  ) : (
                    <span>
                      {formatAmount(totalSpent)} spent{' '}
                      {overlaps
                        ? 'across overlapping limits'
                        : 'of ' + formatAmount(totalAllocated) + ' budget'}
                    </span>
                  )}
                </p>
              </div>
            </div>
            <span className="font-mono text-xs text-primary font-medium group-hover:underline">Manage →</span>
          </Link>

          {/* Upcoming Subscriptions Strip */}
          <Link
            to="/budgets"
            className="rounded-xl border border-border bg-card p-4 hover:border-foreground/30 transition-all flex items-center justify-between shadow-2xs group"
          >
            <div className="flex items-center gap-3">
              <div className="h-8 w-8 rounded-lg bg-blue-500/10 text-blue-500 flex items-center justify-center">
                <CalendarClock className="h-4 w-4" />
              </div>
              <div>
                <div className="font-mono text-xs font-bold text-foreground group-hover:text-primary transition-colors">
                  Next Scheduled Bill
                </div>
                <p className="text-[11px] text-muted-foreground mt-0.5 font-mono">
                  {nextUpcomingSub ? (
                    <span>
                      {nextUpcomingSub.name}:{' '}
                      <strong className="text-foreground">
                        {formatAmount(nextUpcomingSub.amount, nextUpcomingSub.currency)}
                      </strong>{' '}
                      on {nextUpcomingSub.nextDueDate}
                    </span>
                  ) : (
                    <span>No bills due soon</span>
                  )}
                </p>
              </div>
            </div>
            <span className="font-mono text-xs text-primary font-medium group-hover:underline">
              Calendar →
            </span>
          </Link>
        </div>
      </CollapsibleSection>
    ),
    financialGoals: <GoalsWidget />,
    trendProjections: (
      <TrendProjectionCard
        transactions={normalized}
        totalMonthlyBudget={
          !overlaps &&
          active.length === 1 &&
          active[0].allExpenses &&
          !active[0].manual &&
          !active[0].accountIds?.length &&
          !active[0].excludedCategoryIds?.length
            ? totalMonthlyBudget
            : 0
        }
        liquidCash={liquidCash}
      />
    ),
    durationCharts: (
      <CollapsibleSection id="dashboard-charts" title="Cash flow & net worth" defaultOpen={true}>
        <div className="space-y-4">
          <div className="flex flex-col gap-2">
            <div className="grid grid-cols-4 sm:grid-cols-7 gap-1 bg-muted/60 p-1 rounded-xl border max-w-full">
              {TIMEFRAME_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setTimeframe(opt.id)}
                  aria-pressed={timeframe === opt.id}
                  className={`min-w-11 min-h-11 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    timeframe === opt.id
                      ? 'bg-primary text-primary-foreground font-bold shadow-xs'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {isCustom && (
              <div className="grid grid-cols-2 gap-2 text-xs">
                <label className="min-w-0">
                  From
                  <Input
                    type="date"
                    aria-label="Start date"
                    value={customStart}
                    max={customEnd || undefined}
                    onChange={(e) => setCustomStart(e.target.value)}
                    className="mt-1 h-11 w-full min-w-0 px-2 text-sm [color-scheme:light_dark]"
                  />
                </label>
                <label className="min-w-0">
                  To
                  <Input
                    type="date"
                    aria-label="End date"
                    value={customEnd}
                    min={customStart || undefined}
                    onChange={(e) => setCustomEnd(e.target.value)}
                    className="mt-1 h-11 w-full min-w-0 px-2 text-sm [color-scheme:light_dark]"
                  />
                </label>
                <div className="col-span-2">
                  {customResult?.error ? (
                    <span className="text-xs text-[var(--color-destructive)]">{customResult.error}</span>
                  ) : (
                    customResult && (
                      <span className="text-[11px] text-muted-foreground capitalize">
                        Grouped by {customResult.granularity}
                      </span>
                    )
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Net Worth Trajectory Area Chart */}
            <div className="rounded-xl border border-border bg-card p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <div>
                  <h3 className="font-mono text-sm font-bold text-foreground">Net Worth Progression</h3>
                  <p className="text-[11px] text-muted-foreground">Historical asset value trajectory</p>
                </div>
                <span className="font-mono text-[10px] bg-muted px-2 py-0.5 rounded text-muted-foreground uppercase">
                  {rangeBadge}
                </span>
              </div>

              <div className="h-64 w-full">
                {isCustom && customResult?.error ? (
                  <div className="flex h-full items-center justify-center text-xs text-muted-foreground font-mono text-center px-4">
                    {customResult.error}
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={nwHistory}>
                      <defs>
                        <linearGradient id="colorNw" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#3B82F6" stopOpacity={0.35} />
                          <stop offset="95%" stopColor="#3B82F6" stopOpacity={0.0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                      <XAxis dataKey="date" stroke="#64748B" fontSize={11} tickLine={false} />
                      <YAxis
                        stroke="#64748B"
                        fontSize={11}
                        tickLine={false}
                        tickFormatter={(v) => (isMasked ? '•••' : compact.format(v))}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#111827',
                          borderColor: 'rgba(255,255,255,0.1)',
                          borderRadius: '8px',
                          fontSize: '12px',
                          fontFamily: 'monospace',
                        }}
                        formatter={(val) => [formatAmount(Number(val) || 0), 'Net Worth']}
                      />
                      <Area
                        type="monotone"
                        dataKey="netWorth"
                        stroke="#3B82F6"
                        strokeWidth={2.5}
                        fillOpacity={1}
                        fill="url(#colorNw)"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>

            {/* Monthly Cashflow Comparison Bar Chart */}
            <div className="rounded-xl border border-border bg-card p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <div>
                  <h3 className="font-mono text-sm font-bold text-foreground">Income vs Expenses</h3>
                  <p className="text-[11px] text-muted-foreground">{cashflowSubtitle}</p>
                </div>
                <div className="flex items-center gap-3 text-[11px] font-mono">
                  <span className="flex items-center gap-1 text-[var(--color-income)]">
                    <span className="h-2 w-2 rounded-full bg-[var(--color-income)]" /> In
                  </span>
                  <span className="flex items-center gap-1 text-[var(--color-expense)]">
                    <span className="h-2 w-2 rounded-full bg-[var(--color-expense)]" /> Out
                  </span>
                </div>
              </div>

              <div className="h-64 w-full">
                {isCustom && customResult?.error ? (
                  <div className="flex h-full items-center justify-center text-xs text-muted-foreground font-mono text-center px-4">
                    {customResult.error}
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={cashflow}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                      <XAxis dataKey="month" stroke="#64748B" fontSize={11} tickLine={false} />
                      <YAxis
                        stroke="#64748B"
                        fontSize={11}
                        tickLine={false}
                        tickFormatter={(v) => (isMasked ? '•••' : compact.format(v))}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#111827',
                          borderColor: 'rgba(255,255,255,0.1)',
                          borderRadius: '8px',
                          fontSize: '12px',
                          fontFamily: 'monospace',
                        }}
                        formatter={(val, name) => [
                          formatAmount(Number(val) || 0),
                          name === 'income' ? 'Income' : 'Expenses',
                        ]}
                      />
                      <Bar dataKey="income" fill="#10B981" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="expenses" fill="#EF4444" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>
          </div>
        </div>
      </CollapsibleSection>
    ),
    achievements: <AchievementsWidget />,
  }
  return (
    <div className="space-y-4 animate-fade-in">
      {nw?.missing.length ? (
        <Link className="block p-3 border rounded-xl text-sm" to="/settings">
          Totals omit {nw.missing.join(', ')}. Set conversion rates in Settings.
        </Link>
      ) : null}
      {!transactions.length && (
        <div className="rounded-xl border bg-card p-4 text-sm">
          Start with{' '}
          <Link className="text-primary underline" to="/accounts">
            an account
          </Link>{' '}
          or{' '}
          <Link className="text-primary underline" to="/settings">
            import a backup
          </Link>
          .
        </div>
      )}
      {/* Compact Action Bar */}
      <div className="hidden md:flex items-center justify-between gap-2 pb-1">
        <span className="font-mono text-xs font-bold text-muted-foreground uppercase tracking-wider">
          Overview
        </span>
        <button
          onClick={onOpenNewTransaction}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-primary text-primary-foreground font-mono text-xs font-semibold hover:opacity-90 shadow-xs cursor-pointer"
        >
          <PlusCircle className="h-3.5 w-3.5" />
          <span>Record Transaction</span>
        </button>
      </div>

      <div className={widgets.stackHome ? 'space-y-4' : 'grid md:grid-cols-2 gap-3 items-start'}>
        {order.map(
          (key) =>
            widgets[key] &&
            cards[key] && (
              <div
                key={key}
                data-home={key}
                className={
                  'min-w-0 ' +
                  (['lastMonthFlow', 'weeklyHabits', 'reportLinks', 'trackedBudgets'].includes(key)
                    ? ''
                    : 'md:col-span-2')
                }
              >
                {cards[key]}
              </div>
            ),
        )}
        {!order.some((k) => widgets[k] && cards[k]) && (
          <p>Open Customize Home in the top bar to show your cards.</p>
        )}
      </div>
      {/* Edit Transaction Modal */}
      <TransactionModal
        open={!!editingTx || !!repeat}
        repeat={repeat}
        onClose={() => {
          setEditingTx(null)
          setRepeat(null)
        }}
        transaction={editingTx}
      />
    </div>
  )
}
