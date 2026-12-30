import { CategoryDrillDown } from '@/components/analytics/CategoryDrillDown'
import { BudgetModal } from '@/components/modals/BudgetModal'
import { Suspense, lazy, useCallback, useDeferredValue, useMemo, useState } from 'react'
import { Download, Printer, Receipt, RotateCcw, SlidersHorizontal, TrendingUp, X } from 'lucide-react'
import { FlowReport } from '@/components/reports/FlowReport'
import { ReportTimeframeBar } from '@/components/reports/ReportTimeframeBar'
import { ReportFilterMatrix } from '@/components/reports/ReportFilterMatrix'
import { ReportRankedTable } from '@/components/reports/ReportRankedTable'
import { describeActiveFilters } from '@/components/reports/reportModel'
import { AdaptiveSheet } from '@/components/ui/adaptive-sheet'
import { Button } from '@/components/ui/button'
import { CollapsibleSection } from '@/components/ui/collapsible-section'
import { FolioStore } from '@/lib/store'
import { useCurrency } from '@/lib/currency'
import { buildReportCsv } from '@/lib/csv/reportExport'
import { downloadFile } from '@/lib/backup'
import { inBaseCurrency, addDays, dateKey } from '@/lib/planning'
import { useTransactions, useCategories, useAccounts, useBudgets, useFamilyMembers } from '@/lib/queries'
import { usePrivacy } from '@/lib/privacy'
import {
  getPresetDateRange,
  reportRows,
  computeReportSummary,
  parsePeople,
  type ReportFilters,
} from '@/lib/analytics/engine'
import { cn } from '@/lib/utils'
import type { ReportTimeframePreset, Category, FilterDimension, Transaction } from '@/lib/types'

const FinancialReports = lazy(() =>
  import('@/components/reports/FinancialReports').then((m) => ({ default: m.FinancialReports })),
)
const ReportCashflowChart = lazy(() =>
  import('@/components/reports/ReportCashflowChart').then((m) => ({ default: m.ReportCashflowChart })),
)
const ReportDistributionDonut = lazy(() =>
  import('@/components/reports/ReportDistributionDonut').then((m) => ({
    default: m.ReportDistributionDonut,
  })),
)
const EMPTY_DIMENSION: FilterDimension<string> = { mode: 'include', selected: [] }

function shortDate(d: string) {
  return new Date(d + 'T12:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
}

function ChartFallback({ heightClass = 'h-56' }: { heightClass?: string }) {
  return (
    <div
      className={cn(
        heightClass,
        'w-full rounded-lg bg-muted/35 animate-pulse flex items-center justify-center text-xs text-muted-foreground',
      )}
      aria-hidden="true"
    />
  )
}

export function Reports() {
  const { data: transactions = [] } = useTransactions()
  const { data: categories = [] } = useCategories()
  const { data: accounts = [] } = useAccounts()
  const { data: budgets = [] } = useBudgets()
  const { data: familyMembers = [] } = useFamilyMembers()
  const { defaultCurrency } = useCurrency()
  const { formatAmount, isMasked } = usePrivacy()

  const today = dateKey()
  const initialRange = useMemo(() => getPresetDateRange('this_month'), [])

  const [filters, setFilters] = useState<ReportFilters>({
    preset: 'this_month',
    startDate: initialRange.startDate,
    endDate: today,
    flowType: 'all',
    categories: { mode: 'include', selected: [] },
    accounts: { mode: 'include', selected: [] },
    tags: { mode: 'include', selected: [] },
    budgets: { mode: 'include', selected: [] },
    people: { mode: 'include', selected: [] },
  })

  const [filterSheetOpen, setFilterSheetOpen] = useState(false)
  const [drillDownCategory, setDrillDownCategory] = useState<Category | null>(null)
  const [budgetModalCatId, setBudgetModalCatId] = useState<string | undefined>()
  const [exportStatus, setExportStatus] = useState('')

  const rates = FolioStore.getRates()
  const ratesKey = JSON.stringify(rates)
  const stableRates = useMemo(() => JSON.parse(ratesKey) as Record<string, number>, [ratesKey])

  const accountById = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts])
  const categoryById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories])
  const budgetById = useMemo(() => new Map(budgets.map((b) => [b.id, b])), [budgets])

  const allTags = useMemo(() => {
    const set = new Set<string>()
    for (const t of transactions) {
      if (t.tags) {
        for (const tag of t.tags) set.add(tag)
      }
    }
    return Array.from(set).sort()
  }, [transactions])

  const allPeople = useMemo(() => {
    const map = new Map<string, string>()
    for (const t of transactions) {
      for (const person of parsePeople(t.payee)) {
        const key = person.toLowerCase()
        if (!map.has(key)) map.set(key, person)
      }
    }
    return [...map.values()].sort((a, b) => a.localeCompare(b))
  }, [transactions])

  const peopleFilter = filters.people ?? EMPTY_DIMENSION

  const activeFilterCount =
    filters.accounts.selected.length +
    filters.categories.selected.length +
    filters.budgets.selected.length +
    filters.tags.selected.length +
    peopleFilter.selected.length +
    (filters.flowType !== 'all' ? 1 : 0)

  const activeFilterBadges = useMemo(() => {
    const badges: { id: string; label: string; isExclude: boolean; onRemove: () => void }[] = []
    if (filters.flowType !== 'all') {
      badges.push({
        id: 'flow',
        label: `Flow: ${filters.flowType}`,
        isExclude: false,
        onRemove: () => {
          setExportStatus('')
          setFilters((prev) => ({ ...prev, flowType: 'all' }))
        },
      })
    }
    const pushDim = (
      key: 'accounts' | 'categories' | 'budgets' | 'tags' | 'people',
      title: string,
      dim: FilterDimension<string>,
      resolve: (id: string) => string,
    ) => {
      if (dim.selected.length === 0) return
      const names = dim.selected.slice(0, 2).map(resolve)
      const extra = dim.selected.length > 2 ? ` +${dim.selected.length - 2}` : ''
      badges.push({
        id: key,
        label: `${dim.mode === 'exclude' ? 'Excl.' : 'Incl.'} ${title}: ${names.join(', ')}${extra}`,
        isExclude: dim.mode === 'exclude',
        onRemove: () => {
          setExportStatus('')
          setFilters((prev) => ({
            ...prev,
            [key]: { mode: 'include', selected: [] },
          }))
        },
      })
    }

    pushDim('accounts', 'Accounts', filters.accounts, (id) => accountById.get(id)?.name || id)
    pushDim('categories', 'Categories', filters.categories, (id) => categoryById.get(id)?.name || id)
    pushDim('budgets', 'Budgets', filters.budgets, (id) => budgetById.get(id)?.name || id)
    pushDim('tags', 'Labels', filters.tags, (tag) => `#${tag}`)
    pushDim('people', 'People', peopleFilter, (name) => name)
    return badges
  }, [filters, peopleFilter, accountById, categoryById, budgetById])

  const activeFilterLabels = useMemo(
    () => describeActiveFilters(filters, categories, accounts, budgets),
    [filters, categories, accounts, budgets],
  )

  const handleUpdateFilters = useCallback((updated: ReportFilters) => {
    setExportStatus('')
    setFilters(updated)
  }, [])

  const handleResetFilters = useCallback(() => {
    setExportStatus('')
    setFilters((prev) => ({
      ...prev,
      flowType: 'all',
      categories: { mode: 'include', selected: [] },
      accounts: { mode: 'include', selected: [] },
      tags: { mode: 'include', selected: [] },
      budgets: { mode: 'include', selected: [] },
      people: { mode: 'include', selected: [] },
    }))
  }, [])

  const handleSelectPreset = useCallback(
    (preset: ReportTimeframePreset) => {
      setExportStatus('')
      if (preset === 'custom') {
        setFilters((prev) => ({ ...prev, preset: 'custom' }))
        return
      }
      const range = getPresetDateRange(preset)
      const nowKey = dateKey()
      setFilters((prev) => ({
        ...prev,
        preset,
        startDate:
          preset === 'all_time'
            ? transactions.reduce((first, t) => (t.date < first ? t.date : first), nowKey)
            : range.startDate,
        endDate: range.endDate > nowKey ? nowKey : range.endDate,
      }))
    },
    [transactions],
  )

  const handleChangeDates = useCallback((startDate: string, endDate: string) => {
    setExportStatus('')
    setFilters((prev) => ({
      ...prev,
      preset: 'custom',
      startDate,
      endDate,
    }))
  }, [])

  const handleChangeFlowType = useCallback((flowType: 'all' | 'expense' | 'income') => {
    setExportStatus('')
    setFilters((prev) => ({ ...prev, flowType }))
  }, [])

  const handleSelectCategory = useCallback(
    (catId: string) => {
      const cat = categoryById.get(catId)
      if (cat) setDrillDownCategory(cat)
    },
    [categoryById],
  )

  const { transactions: normalized, missing } = useMemo(
    () => inBaseCurrency(transactions, accounts, defaultCurrency, stableRates),
    [transactions, accounts, defaultCurrency, stableRates],
  )

  const validRange = Boolean(filters.startDate && filters.endDate && filters.endDate >= filters.startDate)

  const { days, priorStart, priorEnd, hasPrior } = useMemo(() => {
    const spanDays = (Date.parse(filters.endDate) - Date.parse(filters.startDate)) / 86400000 + 1
    const isCurrentMonth = filters.startDate === `${today.slice(0, 7)}-01` && filters.endDate === today
    const lastMonth = getPresetDateRange('last_month')
    const pStart = !Number.isFinite(spanDays)
      ? today
      : isCurrentMonth
        ? lastMonth.startDate
        : addDays(filters.startDate, -spanDays)
    const pEnd = !Number.isFinite(spanDays)
      ? today
      : isCurrentMonth
        ? `${lastMonth.startDate.slice(0, 8)}${String(
            Math.min(Number(today.slice(-2)), Number(lastMonth.endDate.slice(-2))),
          ).padStart(2, '0')}`
        : addDays(filters.startDate, -1)
    return {
      days: spanDays,
      priorStart: pStart,
      priorEnd: pEnd,
      hasPrior: spanDays > 0 && filters.preset !== 'all_time',
    }
  }, [filters.startDate, filters.endDate, filters.preset, today])

  // Single-pass date slicing keeps raw `splits` intact so engine functions never double-expand
  const { currentRangeTxs, priorRangeTxs } = useMemo(() => {
    if (filters.preset === 'all_time') {
      return { currentRangeTxs: validRange ? normalized : [], priorRangeTxs: [] as Transaction[] }
    }
    const current: Transaction[] = []
    const prior: Transaction[] = []
    for (const tx of normalized) {
      if (validRange && tx.date >= filters.startDate && tx.date <= filters.endDate) {
        current.push(tx)
      }
      if (hasPrior && tx.date >= priorStart && tx.date <= priorEnd) {
        prior.push(tx)
      }
    }
    return { currentRangeTxs: current, priorRangeTxs: prior }
  }, [
    normalized,
    validRange,
    hasPrior,
    filters.preset,
    filters.startDate,
    filters.endDate,
    priorStart,
    priorEnd,
  ])

  const summary = useMemo(
    () => computeReportSummary(currentRangeTxs, categories, accounts, filters),
    [currentRangeTxs, categories, accounts, filters],
  )

  const previous = useMemo(
    () =>
      hasPrior
        ? computeReportSummary(priorRangeTxs, categories, accounts, {
            ...filters,
            startDate: priorStart,
            endDate: priorEnd,
          })
        : undefined,
    [hasPrior, priorRangeTxs, categories, accounts, filters, priorStart, priorEnd],
  )

  const scoped = useMemo(
    () => (validRange ? reportRows(currentRangeTxs, filters) : []),
    [validRange, currentRangeTxs, filters],
  )

  const kind = filters.flowType === 'income' ? 'income' : 'expense'

  const { dailySize, txCount, peak } = useMemo(() => {
    const daily = new Map<string, number>()
    const ids = new Set<string>()
    for (const t of scoped) {
      if (t.type === kind) {
        daily.set(t.date, (daily.get(t.date) || 0) + t.amount)
        ids.add(t.id)
      }
    }
    let peakEntry: [string, number] | undefined
    for (const entry of daily) {
      if (!peakEntry || entry[1] > peakEntry[1]) peakEntry = entry
    }
    return { dailySize: daily.size, txCount: ids.size, peak: peakEntry }
  }, [scoped, kind])

  const total = kind === 'expense' ? summary.totalOutflow : summary.totalInflow

  const months = useMemo(() => {
    const [year, month] = today.split('-').map(Number)
    return Array.from({ length: 12 }, (_, i) => {
      const start = new Date(year, month - 1 - i, 1)
      return {
        label: start.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' }),
        start: dateKey(start),
        end: i === 0 ? today : dateKey(new Date(year, month - i, 0)),
      }
    })
  }, [today])

  // Defer heavy multi-report library recomputation while keeping header pills & KPIs instant
  const deferredFilters = useDeferredValue(filters)

  const handleExportCsv = useCallback(() => {
    if (!validRange) {
      setExportStatus('Choose a valid date range before exporting CSV.')
      return
    }
    try {
      const result = buildReportCsv({
        transactions,
        accounts,
        categories,
        budgets,
        familyMembers,
        filters,
        baseCurrency: defaultCurrency,
        rates: stableRates,
      })
      if (result.rowCount === 0) {
        setExportStatus('No matching transactions to export for this range and filters.')
        return
      }
      const file = new File([result.csv], result.filename, { type: 'text/csv;charset=utf-8' })
      downloadFile(file)
      const splitNote = result.splitRowCount > 0 ? ` (includes ${result.splitRowCount} split lines)` : ''
      const missingNote =
        result.missingCurrencies.length > 0
          ? ` · Missing FX rates for ${result.missingCurrencies.join(', ')}`
          : ''
      setExportStatus(
        `Exported ${result.rowCount} rows across ${result.transactionCount} transaction${result.transactionCount === 1 ? '' : 's'}${splitNote} to ${result.filename}${missingNote}.`,
      )
    } catch {
      setExportStatus('Could not create the CSV export. Please try again.')
    }
  }, [
    validRange,
    transactions,
    accounts,
    categories,
    budgets,
    familyMembers,
    filters,
    defaultCurrency,
    stableRates,
  ])

  const drillDownReport = useMemo(
    () => ({ rows: scoped, range: `${filters.startDate} – ${filters.endDate}` }),
    [scoped, filters.startDate, filters.endDate],
  )

  return (
    <div className="space-y-3 sm:space-y-4 max-w-7xl mx-auto w-full min-w-0 reports-view">
      {/* Header with filters and export choices */}
      <div className="flex flex-wrap justify-between items-center gap-2">
        <h1 className="font-semibold text-lg sm:text-xl tracking-tight shrink-0">Reports</h1>
        <div className="flex flex-wrap items-center justify-end gap-1.5 sm:gap-2 min-w-0 print:hidden">
          <button
            type="button"
            onClick={() => setFilterSheetOpen(true)}
            aria-label={
              activeFilterCount > 0
                ? `Open report filters (${activeFilterCount} active)`
                : 'Open report filters'
            }
            aria-expanded={filterSheetOpen}
            className={cn(
              'relative inline-flex items-center justify-center gap-1.5 rounded-xl border min-h-11 min-w-11 px-2.5 sm:px-3 text-xs sm:text-sm font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              activeFilterCount > 0
                ? 'border-primary bg-primary/10 text-primary'
                : 'border-border bg-card text-foreground hover:bg-muted',
            )}
          >
            <SlidersHorizontal className="h-4 w-4 shrink-0" />
            <span className="hidden sm:inline">Filters</span>
            {activeFilterCount > 0 && (
              <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-[11px] font-bold text-primary-foreground tnum">
                {activeFilterCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-border bg-card px-2.5 sm:px-3 min-h-11 text-xs sm:text-sm font-medium text-foreground hover:bg-muted whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Download className="hidden sm:inline h-4 w-4 shrink-0 text-primary" />
            <span>Save CSV</span>
          </button>
          <button
            type="button"
            className="inline-flex items-center justify-center gap-1.5 text-xs sm:text-sm font-medium text-primary px-2.5 sm:px-3 min-h-11 rounded-xl hover:bg-primary/10 whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            onClick={() => window.print()}
          >
            <Printer className="hidden sm:inline h-4 w-4 shrink-0" />
            <span>Save PDF</span>
          </button>
        </div>
      </div>

      {exportStatus && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-start justify-between gap-2 rounded-xl border border-border bg-card px-3 py-2 text-xs text-muted-foreground print:hidden"
        >
          <span className="min-w-0 break-words">{exportStatus}</span>
          <button
            type="button"
            onClick={() => setExportStatus('')}
            aria-label="Dismiss export status"
            className="shrink-0 rounded-md p-0.5 text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Month pills (edge-bleed scroll on mobile) */}
      <div
        className="flex gap-1.5 overflow-x-auto pb-1 -mx-3 px-3 sm:mx-0 sm:px-0 scroll-px-3 sm:scroll-px-0 print:hidden"
        aria-label="Report month"
      >
        {months.map((m, i) => (
          <button
            key={m.start}
            type="button"
            className="shrink-0 px-3 sm:px-4 min-h-11 rounded-2xl text-xs sm:text-sm font-medium bg-muted aria-pressed:bg-primary aria-pressed:text-primary-foreground cursor-pointer transition-colors"
            aria-pressed={filters.startDate === m.start && filters.endDate === m.end}
            onClick={() => {
              setExportStatus('')
              setFilters((f) => ({
                ...f,
                preset: i === 0 ? 'this_month' : i === 1 ? 'last_month' : 'custom',
                startDate: m.start,
                endDate: m.end,
              }))
            }}
          >
            {m.label}
          </button>
        ))}
      </div>

      {/* Active filter badges & quick reset */}
      {activeFilterBadges.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 print:hidden" aria-label="Active report filters">
          {activeFilterBadges.map((badge) => (
            <button
              key={badge.id}
              type="button"
              onClick={badge.onRemove}
              aria-label={`Remove filter: ${badge.label}`}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full border px-2.5 sm:px-3 min-h-9 text-xs font-medium transition-colors cursor-pointer max-w-full',
                badge.isExclude
                  ? 'border-expense/40 bg-expense/10 text-expense hover:bg-expense/20'
                  : 'border-primary/40 bg-primary/10 text-primary hover:bg-primary/20',
              )}
            >
              <span className="truncate max-w-[200px] sm:max-w-[260px]">{badge.label}</span>
              <X className="h-3.5 w-3.5 shrink-0" />
            </button>
          ))}
          <button
            type="button"
            onClick={handleResetFilters}
            className="inline-flex items-center gap-1 rounded-full px-3 min-h-9 text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset</span>
          </button>
        </div>
      )}

      {missing.length > 0 && (
        <p role="alert" className="text-xs sm:text-sm break-words">
          Set rates for {missing.join(', ')} to include these transactions.
        </p>
      )}

      {/* Timeframe summary disclosure */}
      <details className="rounded-2xl bg-card border border-border overflow-hidden">
        <summary className="flex justify-between items-center gap-2 px-3 py-2.5 sm:px-4 min-h-11 text-xs sm:text-sm cursor-pointer">
          <span className="min-w-0 truncate tnum">
            {filters.startDate} – {filters.endDate}
          </span>
          <span className="text-primary shrink-0 whitespace-nowrap font-medium">
            {filters.flowType === 'all' ? 'All flows' : filters.flowType} ▾
          </span>
        </summary>
        <div className="p-2 pt-0 sm:p-3 sm:pt-0">
          <ReportTimeframeBar
            preset={filters.preset}
            onSelectPreset={handleSelectPreset}
            startDate={filters.startDate}
            endDate={filters.endDate}
            onChangeDates={handleChangeDates}
            flowType={filters.flowType}
            onChangeFlowType={handleChangeFlowType}
          />
        </div>
      </details>

      {!validRange && (
        <p role="alert" className="text-xs sm:text-sm">
          Choose a complete date range with the end on or after the start.
        </p>
      )}

      <section className="space-y-3 min-w-0">
        {filters.flowType === 'all' && (
          <div className="flex items-baseline justify-between gap-2 text-base font-semibold min-w-0">
            <span className="shrink-0">Net balance</span>
            <span className="min-w-0 break-words text-right tnum">{formatAmount(summary.netSurplus)}</span>
          </div>
        )}
        <div
          className={cn('grid gap-2 sm:gap-3', filters.flowType === 'all' ? 'grid-cols-2' : 'grid-cols-1')}
        >
          {(['income', 'expense'] as const).map((k) => {
            const v = k === 'income' ? summary.totalInflow : summary.totalOutflow
            const prior = k === 'income' ? previous?.totalInflow : previous?.totalOutflow
            return filters.flowType !== 'all' && filters.flowType !== k ? null : (
              <div
                key={k}
                className={cn(
                  'min-w-0 rounded-2xl p-2.5 sm:p-4',
                  k === 'income' ? 'bg-emerald-500/10' : 'bg-rose-500/10',
                )}
              >
                <div className="capitalize text-xs sm:text-sm">{k}</div>
                <strong
                  className={cn(
                    'block text-[clamp(14px,4vw,21px)] py-0.5 sm:py-1 break-words tnum',
                    k === 'income' ? 'text-emerald-500' : 'text-rose-500',
                  )}
                >
                  {formatAmount(v)}
                </strong>
                {prior !== undefined && (
                  <span className="block text-[11px] sm:text-xs text-muted-foreground break-words tnum">
                    Was {formatAmount(prior)}
                  </span>
                )}
              </div>
            )
          })}
        </div>
        {previous && (
          <p className="text-xs text-muted-foreground break-words">
            Compared with {shortDate(priorStart)} – {shortDate(priorEnd)} {priorEnd.slice(0, 4)}
          </p>
        )}
        <h2 className="font-semibold text-sm sm:text-base">
          {kind === 'income' ? 'Income' : 'Spending'} insights · {txCount} transactions
        </h2>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2 sm:gap-2.5">
          {[
            ['Daily average', days > 0 ? formatAmount(total / days) : '—'],
            ['Per transaction', txCount ? formatAmount(total / txCount) : '—'],
            [peak ? 'Peak · ' + shortDate(peak[0]) : 'Peak day', peak ? formatAmount(peak[1]) : '—'],
            filters.flowType === 'all'
              ? ['Savings rate', isMasked ? '•••' : summary.totalInflow ? summary.savingsRate + '%' : '—']
              : ['Active days', dailySize],
          ].map(([label, value]) => (
            <div className="min-w-0 bg-card border border-border/50 p-2.5 sm:p-3 rounded-xl" key={label}>
              <div className="text-[11px] sm:text-xs text-muted-foreground leading-tight break-words">
                {label}
              </div>
              <strong className="block text-sm break-words tnum mt-0.5">{value}</strong>
            </div>
          ))}
        </div>
      </section>

      {/* Visualizations Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 min-w-0">
        <div className="min-w-0 order-2 lg:order-1 lg:col-span-2 rounded-xl border border-border bg-card p-3 sm:p-5">
          <CollapsibleSection
            id="reports-cashflow-chart"
            title="Cash flow"
            icon={<TrendingUp className="h-4 w-4 text-primary" />}
            defaultOpen={true}
          >
            <div className="pt-2">
              <Suspense fallback={<ChartFallback heightClass="h-56" />}>
                <ReportCashflowChart data={summary.timeSeriesData} />
              </Suspense>
            </div>
          </CollapsibleSection>
        </div>

        <div className="min-w-0 order-1 lg:order-2 rounded-xl border border-border bg-card p-3 sm:p-4">
          <CollapsibleSection
            id="reports-distribution-donut"
            title={kind === 'expense' ? 'Spending by category' : 'Income by category'}
            icon={<Receipt className="h-4 w-4 text-primary" />}
            defaultOpen={true}
          >
            <div className="pt-2">
              <Suspense fallback={<ChartFallback heightClass="h-64" />}>
                <ReportDistributionDonut
                  categories={summary.categoryBreakdown}
                  tags={summary.tagBreakdown}
                  mode="category"
                  totalVolume={filters.flowType === 'income' ? summary.totalInflow : summary.totalOutflow}
                />
              </Suspense>
            </div>
          </CollapsibleSection>
        </div>
      </div>

      {/* Selectable Printable Report Library (lazy-loaded & deferred filter updates) */}
      <Suspense fallback={<ChartFallback heightClass="h-48" />}>
        <div inert={filters !== deferredFilters} aria-busy={filters !== deferredFilters}>
          <FinancialReports
            filters={deferredFilters}
            transactions={normalized}
            accounts={accounts}
            categories={categories}
            budgets={budgets}
          />
        </div>
      </Suspense>

      <FlowReport
        filters={filters}
        summary={summary}
        transactions={validRange ? currentRangeTxs : []}
        accounts={accounts}
        previous={previous}
        missing={missing}
        activeFilterLabels={activeFilterLabels}
      />

      {/* Ranked Analytical Table */}
      <div className="min-w-0 rounded-xl border border-border bg-card p-3 sm:p-5">
        <CollapsibleSection
          id="reports-ranked-table"
          title="Category details"
          subtitle="Select a category to see transactions."
          icon={<Receipt className="h-4 w-4 text-primary" />}
          defaultOpen={true}
        >
          <div className="pt-2">
            <ReportRankedTable
              categories={summary.categoryBreakdown}
              tags={summary.tagBreakdown}
              onSelectCategory={handleSelectCategory}
            />
          </div>
        </CollapsibleSection>
      </div>

      {/* Generous Mobile & Desktop Filter Sheet */}
      <AdaptiveSheet
        open={filterSheetOpen}
        onClose={() => setFilterSheetOpen(false)}
        title="Report filters"
        subtitle={
          activeFilterCount > 0
            ? `${activeFilterCount} active filter${activeFilterCount === 1 ? '' : 's'} applied`
            : 'Filter by date, flow, accounts, categories, budgets, labels, or people'
        }
        icon={<SlidersHorizontal className="h-4 w-4" />}
        onSave={() => setFilterSheetOpen(false)}
        saveLabel={activeFilterCount > 0 ? `Done (${activeFilterCount})` : 'Done'}
        stickySave={true}
      >
        {filterSheetOpen && (
          <div className="space-y-5">
            {activeFilterCount > 0 && (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-border bg-muted/35 p-3">
                <span className="text-xs font-medium text-foreground">
                  {activeFilterCount} active filter{activeFilterCount === 1 ? '' : 's'}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleResetFilters}
                  className="min-h-11 rounded-xl px-3 gap-1.5"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Reset all</span>
                </Button>
              </div>
            )}

            <div className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Date range & flow
              </h3>
              <ReportTimeframeBar
                preset={filters.preset}
                onSelectPreset={handleSelectPreset}
                startDate={filters.startDate}
                endDate={filters.endDate}
                onChangeDates={handleChangeDates}
                flowType={filters.flowType}
                onChangeFlowType={handleChangeFlowType}
              />
            </div>

            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Include or exclude
                </h3>
                <span className="text-[11px] text-muted-foreground">People match comma-separated payees</span>
              </div>
              <ReportFilterMatrix
                filters={filters}
                onChangeFilters={handleUpdateFilters}
                categories={categories}
                accounts={accounts}
                budgets={budgets}
                allTags={allTags}
                allPeople={allPeople}
                embedded={true}
              />
            </div>
          </div>
        )}
      </AdaptiveSheet>

      {/* Category Drill-Down Drawer (lazy-mounted only when open) */}
      {drillDownCategory && (
        <Suspense fallback={null}>
          <CategoryDrillDown
            report={drillDownReport}
            category={drillDownCategory}
            onClose={() => setDrillDownCategory(null)}
            onOpenBudgetModal={(catId) => {
              setDrillDownCategory(null)
              setBudgetModalCatId(catId)
            }}
          />
        </Suspense>
      )}

      {/* Budget Modal (lazy-mounted only when open) */}
      {budgetModalCatId && (
        <Suspense fallback={null}>
          <BudgetModal
            open={true}
            onClose={() => setBudgetModalCatId(undefined)}
            initialCategoryId={budgetModalCatId}
          />
        </Suspense>
      )}
    </div>
  )
}
