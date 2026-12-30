import { useMemo, useState } from 'react'
import {
  BarChart,
  Bar,
  ComposedChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ResponsiveContainer,
} from 'recharts'
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  ArrowLeftRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
} from 'lucide-react'
import { usePrivacy } from '@/lib/privacy'
import { useCurrency } from '@/lib/currency'
import { cn } from '@/lib/utils'
import {
  formatShortDate,
  type AccountStatementModel,
  type BudgetPerformanceModel,
  type CashFlowModel,
  type CategoryBreakdownModel,
  type GoalProgressModel,
  type MonthlySummaryModel,
} from './reportModel'

function KpiCard({
  label,
  value,
  sub,
  tone = 'default',
  printable,
}: {
  label: string
  value: string
  sub?: string
  tone?: 'default' | 'income' | 'expense' | 'transfer' | 'warning'
  printable?: boolean
}) {
  const toneClass = printable
    ? 'text-slate-900'
    : tone === 'income'
      ? 'text-income'
      : tone === 'expense'
        ? 'text-expense'
        : tone === 'transfer'
          ? 'text-transfer'
          : tone === 'warning'
            ? 'text-amber-500'
            : 'text-foreground'

  return (
    <div
      className={cn(
        'rounded-xl border p-2.5 sm:p-3.5 min-w-0 print-avoid-break',
        printable ? 'border-slate-300 bg-white' : 'border-border bg-muted/25',
      )}
    >
      <div className={cn('text-[11px] sm:text-xs font-medium', printable ? 'text-slate-600' : 'text-muted-foreground')}>
        {label}
      </div>
      <div className={cn('mt-1 text-sm sm:text-lg font-semibold tnum break-words leading-tight', toneClass)}>{value}</div>
      {sub && (
        <div className={cn('mt-0.5 text-[10px] sm:text-[11px] leading-snug', printable ? 'text-slate-500' : 'text-muted-foreground')}>
          {sub}
        </div>
      )}
    </div>
  )
}

function ScopeBanner({
  children,
  tone = 'info',
  printable,
}: {
  children: React.ReactNode
  tone?: 'info' | 'warning'
  printable?: boolean
}) {
  const style = printable
    ? tone === 'warning'
      ? 'border-amber-400 bg-amber-50 text-amber-950'
      : 'border-slate-300 bg-slate-50 text-slate-700'
    : tone === 'warning'
      ? 'border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-300'
      : 'border-border bg-muted/35 text-muted-foreground'
  return (
    <div className={cn('flex items-start gap-2 rounded-xl border px-3 py-2 sm:px-3.5 sm:py-2.5 text-xs print-avoid-break', style)}>
      {tone === 'warning' && <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />}
      <div className="min-w-0 leading-relaxed">{children}</div>
    </div>
  )
}

function EmptyState({ message, printable }: { message: string; printable?: boolean }) {
  return (
    <div
      className={cn(
        'rounded-xl border border-dashed px-3 py-6 sm:px-4 sm:py-8 text-center text-sm',
        printable ? 'border-slate-300 text-slate-600' : 'border-border text-muted-foreground',
      )}
    >
      {message}
    </div>
  )
}

function usePagination<T>(
  items: T[],
  defaultPageSize: number,
  resetKey: string,
  disabled = false,
) {
  const [state, setState] = useState<{ key: string; page: number }>({ key: resetKey, page: 1 })
  const [pageSize, setPageSize] = useState(defaultPageSize)

  const rawPage = state.key === resetKey ? state.page : 1
  const totalPages = Math.max(1, Math.ceil(items.length / pageSize))
  const page = Math.min(Math.max(1, rawPage), totalPages)
  const startIdx = disabled ? 0 : (page - 1) * pageSize
  const endIdx = disabled ? items.length : Math.min(items.length, startIdx + pageSize)

  const pageItems = useMemo(
    () => (disabled ? items : items.slice(startIdx, endIdx)),
    [disabled, items, startIdx, endIdx],
  )

  const setPage = (next: number) => {
    setState({ key: resetKey, page: Math.min(Math.max(1, next), totalPages) })
  }

  const updatePageSize = (nextSize: number) => {
    setPageSize(nextSize)
    setState({ key: resetKey, page: 1 })
  }

  return {
    page,
    setPage,
    pageSize,
    setPageSize: updatePageSize,
    totalPages,
    startIdx,
    endIdx,
    pageItems,
    isPaginated: !disabled && items.length > pageSize,
  }
}

function PaginationBar({
  total,
  startIdx,
  endIdx,
  page,
  totalPages,
  onPageChange,
  pageSize,
  pageSizeOptions,
  onPageSizeChange,
  label = 'rows',
}: {
  total: number
  startIdx: number
  endIdx: number
  page: number
  totalPages: number
  onPageChange: (page: number) => void
  pageSize?: number
  pageSizeOptions?: number[]
  onPageSizeChange?: (size: number) => void
  label?: string
}) {
  if (total === 0) return null
  const showControls = totalPages > 1
  const showSizePicker = Boolean(pageSizeOptions && onPageSizeChange && pageSize && total > Math.min(...pageSizeOptions))
  if (!showControls && !showSizePicker) return null

  return (
    <nav
      aria-label={`Pagination for ${label}`}
      className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-muted/20 px-2.5 py-2 sm:px-3 text-xs text-muted-foreground print:hidden"
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="tnum">
          Showing <strong className="text-foreground">{startIdx + 1}–{endIdx}</strong> of{' '}
          <strong className="text-foreground">{total}</strong> {label}
        </span>
        {showSizePicker && pageSizeOptions && onPageSizeChange && pageSize && (
          <label className="inline-flex items-center gap-1.5">
            <span className="sr-only">Rows per page</span>
            <select
              value={pageSize}
              onChange={(e) => onPageSizeChange(Number(e.target.value))}
              className="min-h-9 rounded-lg border border-input bg-background px-2 text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {pageSizeOptions.map((opt) => (
                <option key={opt} value={opt}>
                  {opt} / page
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      {showControls && (
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => onPageChange(page - 1)}
            aria-label={`Previous ${label} page`}
            className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-lg border border-border bg-background px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Prev</span>
          </button>
          <span className="px-1.5 text-xs tnum whitespace-nowrap">
            {page} / {totalPages}
          </span>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => onPageChange(page + 1)}
            aria-label={`Next ${label} page`}
            className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-lg border border-border bg-background px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            <span className="hidden sm:inline">Next</span>
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </nav>
  )
}

function PreviewLimitBanner({
  shown,
  total,
  label,
  onShowAll,
}: {
  shown: number
  total: number
  label: string
  onShowAll: () => void
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-400 bg-amber-50 px-3 py-2 text-xs text-amber-950 print:hidden">
      <span>
        Preview shows the first <strong>{shown}</strong> of <strong>{total}</strong> {label} to keep this dialog fast.
        Print / Save PDF and CSV export include all <strong>{total}</strong>.
      </span>
      <button
        type="button"
        onClick={onShowAll}
        className="min-h-9 rounded-lg border border-amber-600 bg-white px-2.5 text-xs font-medium text-amber-900 hover:bg-amber-100 cursor-pointer shrink-0"
      >
        Show all {total}
      </button>
    </div>
  )
}

function StatusPill({
  label,
  tone,
  printable,
}: {
  label: string
  tone: 'good' | 'warn' | 'bad' | 'neutral'
  printable?: boolean
}) {
  const styles = printable
    ? {
        good: 'border-emerald-700 text-emerald-800 bg-emerald-50',
        warn: 'border-amber-700 text-amber-900 bg-amber-50',
        bad: 'border-rose-700 text-rose-800 bg-rose-50',
        neutral: 'border-slate-400 text-slate-700 bg-slate-50',
      }
    : {
        good: 'border-income/30 bg-income/10 text-income',
        warn: 'border-amber-500/30 bg-amber-500/10 text-amber-500',
        bad: 'border-expense/30 bg-expense/10 text-expense',
        neutral: 'border-border bg-muted text-muted-foreground',
      }
  return (
    <span className={cn('inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap', styles[tone])}>
      {label}
    </span>
  )
}

function useCompactTick() {
  const { defaultCurrency } = useCurrency()
  const { isMasked } = usePrivacy()
  const fmt = new Intl.NumberFormat(defaultCurrency === 'INR' ? 'en-IN' : 'en-US', {
    notation: 'compact',
    style: 'currency',
    currency: defaultCurrency,
    maximumFractionDigits: 1,
  })
  return (v: number) => (isMasked ? '•••' : fmt.format(v))
}

export function MonthlySummaryView({
  model,
  printable,
  previewLimit,
}: {
  model: MonthlySummaryModel
  printable?: boolean
  previewLimit?: number
}) {
  const { formatAmount, isMasked } = usePrivacy()
  const formatTick = useCompactTick()
  const [showAllPreview, setShowAllPreview] = useState(false)
  const resetKey = `${model.rows.length}:${model.rows[0]?.monthKey || ''}:${model.rows[model.rows.length - 1]?.monthKey || ''}`
  const paging = usePagination(model.rows, 24, resetKey, Boolean(printable))
  const isPreviewTrimmed = Boolean(printable && previewLimit && !showAllPreview && model.rows.length > previewLimit)
  const visibleRows = printable
    ? isPreviewTrimmed
      ? model.rows.slice(0, previewLimit)
      : model.rows
    : paging.pageItems

  return (
    <div className="space-y-3 sm:space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-2.5 print-kpi-grid">
        <KpiCard
          label="Total income"
          value={formatAmount(model.totalIncome)}
          sub={model.activeMonths ? `${formatAmount(model.avgMonthlyIncome)} / mo avg` : undefined}
          tone="income"
          printable={printable}
        />
        <KpiCard
          label="Total expenses"
          value={formatAmount(model.totalExpense)}
          sub={model.activeMonths ? `${formatAmount(model.avgMonthlyExpense)} / mo avg` : undefined}
          tone="expense"
          printable={printable}
        />
        <KpiCard
          label="Net surplus"
          value={formatAmount(model.netSurplus)}
          sub={`${model.txCount} unique transactions`}
          tone={model.netSurplus >= 0 ? 'income' : 'expense'}
          printable={printable}
        />
        <KpiCard
          label="Savings rate"
          value={isMasked ? '•••' : model.savingsRate === null ? '—' : `${model.savingsRate}%`}
          sub={`${model.activeMonths} active ${model.activeMonths === 1 ? 'month' : 'months'}`}
          printable={printable}
        />
      </div>

      {model.rows.length === 0 ? (
        <EmptyState message="No income or expense entries match the selected filters and date range." printable={printable} />
      ) : (
        <>
          {!printable && model.chartRows.length > 0 && (
            <div className="rounded-xl border border-border bg-muted/15 p-2.5 sm:p-3.5">
              <div className="text-xs font-medium text-muted-foreground mb-2">Monthly income vs expenses</div>
              <div className="h-52 sm:h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={model.chartRows} barGap={2}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                    <XAxis dataKey="label" stroke="var(--muted-foreground)" fontSize={11} tickLine={false} minTickGap={16} />
                    <YAxis stroke="var(--muted-foreground)" fontSize={11} tickLine={false} tickFormatter={formatTick} width={54} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'var(--popover)',
                        borderColor: 'var(--border)',
                        borderRadius: '8px',
                        color: 'var(--popover-foreground)',
                        fontSize: '12px',
                      }}
                      formatter={(val, name) => [
                        formatAmount(Number(val) || 0),
                        name === 'income' ? 'Income' : 'Expense',
                      ]}
                    />
                    <Bar dataKey="income" fill="var(--income)" radius={[3, 3, 0, 0]} name="income" />
                    <Bar dataKey="expense" fill="var(--expense)" radius={[3, 3, 0, 0]} name="expense" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {isPreviewTrimmed && (
            <PreviewLimitBanner
              shown={visibleRows.length}
              total={model.rows.length}
              label="months"
              onShowAll={() => setShowAllPreview(true)}
            />
          )}

          <div
            className={cn(
              'rounded-xl border overflow-hidden',
              printable ? 'border-slate-300' : 'border-border',
            )}
          >
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr
                    className={cn(
                      'border-b text-[11px] uppercase tracking-wider',
                      printable
                        ? 'border-slate-300 bg-slate-100 text-slate-700'
                        : 'border-border bg-muted/40 text-muted-foreground',
                    )}
                  >
                    <th className="py-2 px-2.5 sm:py-2.5 sm:px-3">Month</th>
                    <th className="py-2 px-2.5 sm:py-2.5 sm:px-3 text-right">Income</th>
                    <th className="py-2 px-2.5 sm:py-2.5 sm:px-3 text-right">Expenses</th>
                    <th className="py-2 px-2.5 sm:py-2.5 sm:px-3 text-right">Net</th>
                    <th className="py-2 px-2.5 sm:py-2.5 sm:px-3 text-right">MoM Δ</th>
                    <th className="py-2 px-2.5 sm:py-2.5 sm:px-3 text-right">Rate</th>
                    <th className="py-2 px-2.5 sm:py-2.5 sm:px-3">Top category</th>
                    <th className="py-2 px-2.5 sm:py-2.5 sm:px-3 text-right">Tx</th>
                  </tr>
                </thead>
                <tbody className={cn('divide-y', printable ? 'divide-slate-200' : 'divide-border')}>
                  {visibleRows.map((row) => (
                    <tr key={row.monthKey} className="print-avoid-break">
                      <td className={cn('py-2 px-2.5 sm:py-2.5 sm:px-3 font-medium whitespace-nowrap', printable ? 'text-slate-900' : 'text-foreground')}>
                        {row.label}
                      </td>
                      <td className={cn('py-2 px-2.5 sm:py-2.5 sm:px-3 text-right tnum whitespace-nowrap', printable ? 'text-slate-800' : 'text-income')}>
                        {formatAmount(row.income)}
                      </td>
                      <td className={cn('py-2 px-2.5 sm:py-2.5 sm:px-3 text-right tnum whitespace-nowrap', printable ? 'text-slate-800' : 'text-expense')}>
                        {formatAmount(row.expense)}
                      </td>
                      <td
                        className={cn(
                          'py-2 px-2.5 sm:py-2.5 sm:px-3 text-right font-semibold tnum whitespace-nowrap',
                          printable
                            ? 'text-slate-900'
                            : row.net >= 0
                              ? 'text-income'
                              : 'text-expense',
                        )}
                      >
                        {formatAmount(row.net)}
                      </td>
                      <td
                        className={cn(
                          'py-2 px-2.5 sm:py-2.5 sm:px-3 text-right tnum whitespace-nowrap',
                          printable ? 'text-slate-600' : 'text-muted-foreground',
                        )}
                      >
                        {row.deltaNet === null
                          ? '—'
                          : isMasked
                            ? '•••'
                            : `${row.deltaNet >= 0 ? '+' : ''}${formatAmount(row.deltaNet)}`}
                      </td>
                      <td className={cn('py-2 px-2.5 sm:py-2.5 sm:px-3 text-right tnum whitespace-nowrap', printable ? 'text-slate-700' : 'text-foreground')}>
                        {isMasked ? '•••' : row.savingsRate === null ? '—' : `${row.savingsRate}%`}
                      </td>
                      <td className="py-2 px-2.5 sm:py-2.5 sm:px-3 whitespace-nowrap print-wrap">
                        <span className="inline-flex items-center gap-1.5">
                          <span
                            className="h-2 w-2 rounded-full shrink-0"
                            style={{ backgroundColor: row.topCategoryColor }}
                          />
                          <span className={printable ? 'text-slate-800' : 'text-foreground'}>{row.topCategory}</span>
                        </span>
                      </td>
                      <td className={cn('py-2 px-2.5 sm:py-2.5 sm:px-3 text-right tnum', printable ? 'text-slate-600' : 'text-muted-foreground')}>
                        {row.txCount}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!printable && (
              <PaginationBar
                total={model.rows.length}
                startIdx={paging.startIdx}
                endIdx={paging.endIdx}
                page={paging.page}
                totalPages={paging.totalPages}
                onPageChange={paging.setPage}
                pageSize={paging.pageSize}
                pageSizeOptions={[24, 50, 100]}
                onPageSizeChange={paging.setPageSize}
                label="months"
              />
            )}
          </div>
        </>
      )}
    </div>
  )
}

export function CategoryBreakdownView({
  model,
  allowFlowSwitch,
  onChangeFlow,
  printable,
  previewLimit,
}: {
  model: CategoryBreakdownModel
  allowFlowSwitch: boolean
  onChangeFlow: (flow: 'expense' | 'income') => void
  printable?: boolean
  previewLimit?: number
}) {
  const { formatAmount, isMasked } = usePrivacy()
  const flowLabel = model.flow === 'income' ? 'Income' : 'Spending'
  const [showAllPreview, setShowAllPreview] = useState(false)
  const resetKey = `${model.flow}:${model.items.length}:${model.total}`
  const itemPaging = usePagination(model.items, 25, resetKey, Boolean(printable))
  const tagPaging = usePagination(model.tags, 12, `${resetKey}:${model.tags.length}`, Boolean(printable))

  const isPreviewTrimmed = Boolean(printable && previewLimit && !showAllPreview && model.items.length > previewLimit)
  const visibleItems = printable
    ? isPreviewTrimmed
      ? model.items.slice(0, previewLimit)
      : model.items
    : itemPaging.pageItems
  const visibleTags = printable ? model.tags : tagPaging.pageItems

  return (
    <div className="space-y-3 sm:space-y-4">
      {!printable && allowFlowSwitch && (
        <div className="flex items-center gap-1.5 rounded-xl bg-muted/60 p-1 w-fit border border-border" role="group" aria-label="Breakdown flow type">
          {(['expense', 'income'] as const).map((k) => (
            <button
              key={k}
              type="button"
              aria-pressed={model.flow === k}
              onClick={() => onChangeFlow(k)}
              className="min-h-11 rounded-lg px-4 text-sm font-medium capitalize transition-colors cursor-pointer aria-pressed:bg-card aria-pressed:text-foreground aria-pressed:shadow-xs text-muted-foreground hover:text-foreground"
            >
              {k === 'expense' ? 'Expenses' : 'Income'}
            </button>
          ))}
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-2.5 print-kpi-grid">
        <KpiCard
          label={`Total ${flowLabel.toLowerCase()}`}
          value={formatAmount(model.total)}
          tone={model.flow === 'income' ? 'income' : 'expense'}
          printable={printable}
        />
        <KpiCard
          label="Active categories"
          value={String(model.items.length)}
          sub={`${model.txCount} unique transactions`}
          printable={printable}
        />
        <KpiCard
          label="Top category"
          value={model.topCategory?.categoryName || '—'}
          sub={model.topCategory ? formatAmount(model.topCategory.total) : undefined}
          printable={printable}
        />
        <KpiCard
          label="Top share"
          value={isMasked ? '•••' : model.topCategory ? `${model.topCategory.percentOfTotal.toFixed(1)}%` : '—'}
          sub={model.topCategory ? `${model.topCategory.txCount} transactions` : undefined}
          printable={printable}
        />
      </div>

      {model.items.length === 0 ? (
        <EmptyState message={`No ${model.flow} records match the active filters and date range.`} printable={printable} />
      ) : (
        <>
          {isPreviewTrimmed && (
            <PreviewLimitBanner
              shown={visibleItems.length}
              total={model.items.length}
              label="categories"
              onShowAll={() => setShowAllPreview(true)}
            />
          )}

          <div className={cn('rounded-xl border overflow-hidden', printable ? 'border-slate-300' : 'border-border')}>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr
                    className={cn(
                      'border-b text-[11px] uppercase tracking-wider',
                      printable
                        ? 'border-slate-300 bg-slate-100 text-slate-700'
                        : 'border-border bg-muted/40 text-muted-foreground',
                    )}
                  >
                    <th className="py-2 px-2.5 sm:py-2.5 sm:px-3 w-10">#</th>
                    <th className="py-2 px-2.5 sm:py-2.5 sm:px-3">Category</th>
                    <th className="py-2 px-2.5 sm:py-2.5 sm:px-3 text-right">Amount</th>
                    <th className="py-2 px-2.5 sm:py-2.5 sm:px-3 text-right">Share</th>
                    <th className="py-2 px-2.5 sm:py-2.5 sm:px-3 text-right">Tx</th>
                    <th className="py-2 px-2.5 sm:py-2.5 sm:px-3 text-right">Avg</th>
                    <th className="py-2 px-2.5 sm:py-2.5 sm:px-3 text-right">Largest</th>
                    <th className="py-2 px-2.5 sm:py-2.5 sm:px-3 w-28">Distribution</th>
                  </tr>
                </thead>
                <tbody className={cn('divide-y', printable ? 'divide-slate-200' : 'divide-border')}>
                  {visibleItems.map((item, idx) => (
                    <tr key={item.categoryId} className="print-avoid-break">
                      <td className={cn('py-2 px-2.5 sm:py-2.5 sm:px-3 tnum', printable ? 'text-slate-600' : 'text-muted-foreground')}>
                        {(printable ? 0 : itemPaging.startIdx) + idx + 1}
                      </td>
                      <td className="py-2 px-2.5 sm:py-2.5 sm:px-3 print-wrap">
                        <div className="flex items-center gap-2">
                          <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                          <div className="min-w-0">
                            <div className={cn('font-medium', printable ? 'text-slate-900' : 'text-foreground')}>
                              {item.categoryName}
                            </div>
                            {item.parentName && (
                              <div className={cn('text-[10px]', printable ? 'text-slate-500' : 'text-muted-foreground')}>
                                {item.parentName}
                              </div>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className={cn('py-2 px-2.5 sm:py-2.5 sm:px-3 text-right font-semibold tnum whitespace-nowrap', printable ? 'text-slate-900' : 'text-foreground')}>
                        {formatAmount(item.total)}
                      </td>
                      <td className={cn('py-2 px-2.5 sm:py-2.5 sm:px-3 text-right tnum whitespace-nowrap', printable ? 'text-slate-700' : 'text-primary')}>
                        {isMasked ? '•••' : `${item.percentOfTotal.toFixed(1)}%`}
                      </td>
                      <td className={cn('py-2 px-2.5 sm:py-2.5 sm:px-3 text-right tnum', printable ? 'text-slate-600' : 'text-muted-foreground')}>
                        {item.txCount}
                      </td>
                      <td className={cn('py-2 px-2.5 sm:py-2.5 sm:px-3 text-right tnum whitespace-nowrap', printable ? 'text-slate-700' : 'text-muted-foreground')}>
                        {formatAmount(item.average)}
                      </td>
                      <td className={cn('py-2 px-2.5 sm:py-2.5 sm:px-3 text-right tnum whitespace-nowrap', printable ? 'text-slate-700' : 'text-muted-foreground')}>
                        {formatAmount(item.largest)}
                      </td>
                      <td className="py-2 px-2.5 sm:py-2.5 sm:px-3">
                        <div className={cn('h-2 w-full rounded-full overflow-hidden', printable ? 'bg-slate-200' : 'bg-muted')}>
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${isMasked ? 0 : Math.min(100, Math.max(2, item.percentOfTotal))}%`,
                              backgroundColor: item.color,
                            }}
                          />
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!printable && (
              <PaginationBar
                total={model.items.length}
                startIdx={itemPaging.startIdx}
                endIdx={itemPaging.endIdx}
                page={itemPaging.page}
                totalPages={itemPaging.totalPages}
                onPageChange={itemPaging.setPage}
                pageSize={itemPaging.pageSize}
                pageSizeOptions={[25, 50, 100]}
                onPageSizeChange={itemPaging.setPageSize}
                label="categories"
              />
            )}
          </div>

          {model.tags.length > 0 && (
            <div className="space-y-2">
              <h4 className={cn('text-xs font-semibold uppercase tracking-wider', printable ? 'text-slate-700' : 'text-muted-foreground')}>
                Label breakdown ({model.tags.length})
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {visibleTags.map((tag) => (
                  <div
                    key={tag.tag}
                    className={cn(
                      'flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs print-avoid-break',
                      printable ? 'border-slate-300 bg-white text-slate-900' : 'border-border bg-muted/20 text-foreground',
                    )}
                  >
                    <span className="truncate font-medium">#{tag.tag}</span>
                    <span className="tnum shrink-0">
                      <strong>{formatAmount(tag.total)}</strong>
                      <span className={cn('ml-1.5', printable ? 'text-slate-500' : 'text-muted-foreground')}>
                        {isMasked ? '•••' : `${tag.percentOfTotal.toFixed(1)}%`}
                      </span>
                    </span>
                  </div>
                ))}
              </div>
              {!printable && model.tags.length > 12 && (
                <div className="rounded-xl border border-border overflow-hidden">
                  <PaginationBar
                    total={model.tags.length}
                    startIdx={tagPaging.startIdx}
                    endIdx={tagPaging.endIdx}
                    page={tagPaging.page}
                    totalPages={tagPaging.totalPages}
                    onPageChange={tagPaging.setPage}
                    label="labels"
                  />
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  )
}

export function BudgetPerformanceView({
  model,
  printable,
  previewLimit,
}: {
  model: BudgetPerformanceModel
  printable?: boolean
  previewLimit?: number
}) {
  const { formatAmount, isMasked } = usePrivacy()
  const [showAllPreview, setShowAllPreview] = useState(false)
  const resetKey = `${model.anchorDate}:${model.rows.length}:${model.totalSpent}`
  const paging = usePagination(model.rows, 25, resetKey, Boolean(printable))
  const isPreviewTrimmed = Boolean(printable && previewLimit && !showAllPreview && model.rows.length > previewLimit)
  const visibleRows = printable
    ? isPreviewTrimmed
      ? model.rows.slice(0, previewLimit)
      : model.rows
    : paging.pageItems

  return (
    <div className="space-y-3 sm:space-y-4">
      <ScopeBanner printable={printable}>
        <strong>Budget scope:</strong> Each budget is evaluated on its own active cycle window anchored to{' '}
        <strong>{formatShortDate(model.anchorDate)}</strong> across all base-currency expense transactions provided to
        reports. Report date range, category, label, people, and flow filters do not alter budget spend;{' '}
        {model.budgetFilterApplied
          ? 'the report budget filter is narrowing which budget rows are shown.'
          : 'all configured budgets are included.'}{' '}
        Transfers and income are excluded.
      </ScopeBanner>

      {model.overlaps && (
        <ScopeBanner tone="warning" printable={printable}>
          {model.budgetFilterApplied
            ? 'Filtered budget totals sum the displayed rows directly; overlapping or parent/child budgets may count the same expense more than once.'
            : 'Some root budgets overlap. Headline totals deduplicate root expenses so transactions are counted once.'}
        </ScopeBanner>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-2.5 print-kpi-grid">
        <KpiCard
          label="Total budgeted"
          value={formatAmount(model.totalAllocated)}
          sub={`${model.rows.length} budget${model.rows.length === 1 ? '' : 's'} shown`}
          printable={printable}
        />
        <KpiCard
          label="Total spent"
          value={formatAmount(model.totalSpent)}
          sub={isMasked ? '•••' : model.overallPercent !== null ? `${model.overallPercent}% utilized` : 'No limit set'}
          tone={model.overallPercent !== null && model.overallPercent >= 100 ? 'expense' : 'default'}
          printable={printable}
        />
        <KpiCard
          label="Available"
          value={model.overlaps?"See limits":formatAmount(model.totalRemaining)}
          tone={model.totalRemaining < 0 ? 'expense' : 'income'}
          printable={printable}
        />
        <KpiCard
          label="Status summary"
          value={`${model.overBudgetCount} over · ${model.warningCount} warn`}
          sub={`${model.underCount} on track`}
          tone={model.overBudgetCount > 0 ? 'expense' : model.warningCount > 0 ? 'warning' : 'income'}
          printable={printable}
        />
      </div>

      {model.rows.length === 0 ? (
        <EmptyState message="No budgets match the current selection. Create a budget to track performance here." printable={printable} />
      ) : (
        <>
          {isPreviewTrimmed && (
            <PreviewLimitBanner
              shown={visibleRows.length}
              total={model.rows.length}
              label="budgets"
              onShowAll={() => setShowAllPreview(true)}
            />
          )}
          <div className={cn('rounded-xl border overflow-hidden', printable ? 'border-slate-300' : 'border-border')}>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr
                    className={cn(
                      'border-b text-[11px] uppercase tracking-wider',
                      printable
                        ? 'border-slate-300 bg-slate-100 text-slate-700'
                        : 'border-border bg-muted/40 text-muted-foreground',
                    )}
                  >
                    <th className="py-2 px-2.5 sm:py-2.5 sm:px-3">Budget</th>
                    <th className="py-2 px-2.5 sm:py-2.5 sm:px-3">Cycle window</th>
                    <th className="py-2 px-2.5 sm:py-2.5 sm:px-3 text-right">Spent</th>
                    <th className="py-2 px-2.5 sm:py-2.5 sm:px-3 text-right">Limit</th>
                    <th className="py-2 px-2.5 sm:py-2.5 sm:px-3 text-right">Remaining</th>
                    <th className="py-2 px-2.5 sm:py-2.5 sm:px-3 w-32">Utilization</th>
                    <th className="py-2 px-2.5 sm:py-2.5 sm:px-3">Status</th>
                  </tr>
                </thead>
                <tbody className={cn('divide-y', printable ? 'divide-slate-200' : 'divide-border')}>
                  {visibleRows.map(({ item, depth, windowStart, windowEnd }) => {
                    const tone =
                      item.status === 'over'
                        ? 'bad'
                        : item.status === 'warning'
                          ? 'warn'
                          : item.status === 'under'
                            ? 'good'
                            : 'neutral'
                    const label =
                      item.status === 'over'
                        ? 'Over'
                        : item.status === 'warning'
                          ? 'Warning'
                          : item.status === 'under'
                            ? 'Under'
                            : 'No limit'
                    return (
                      <tr key={item.id} className="print-avoid-break">
                        <td className="py-2 px-2.5 sm:py-2.5 sm:px-3 print-wrap">
                          <div className="flex items-center gap-2" style={{ paddingLeft: `${Math.min(depth, 3) * 14}px` }}>
                            <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                            <div className="min-w-0">
                              <div className={cn('font-medium', printable ? 'text-slate-900' : 'text-foreground')}>
                                {item.name}
                              </div>
                              <div className={cn('text-[10px] capitalize', printable ? 'text-slate-500' : 'text-muted-foreground')}>
                                {item.period}
                                {item.isRolling ? ' · Rollover' : ''}
                                {item.transactionCount > 0 ? ` · ${item.transactionCount} tx` : ''}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className={cn('py-2 px-2.5 sm:py-2.5 sm:px-3 whitespace-nowrap text-[11px] print-wrap', printable ? 'text-slate-600' : 'text-muted-foreground')}>
                          {formatShortDate(windowStart)} – {formatShortDate(windowEnd)}
                        </td>
                        <td className={cn('py-2 px-2.5 sm:py-2.5 sm:px-3 text-right font-semibold tnum whitespace-nowrap', printable ? 'text-slate-900' : 'text-foreground')}>
                          {formatAmount(item.totalSpend)}
                        </td>
                        <td className={cn('py-2 px-2.5 sm:py-2.5 sm:px-3 text-right tnum whitespace-nowrap', printable ? 'text-slate-700' : 'text-muted-foreground')}>
                          {formatAmount(item.effectiveLimit)}
                        </td>
                        <td
                          className={cn(
                            'py-2 px-2.5 sm:py-2.5 sm:px-3 text-right tnum whitespace-nowrap',
                            printable
                              ? 'text-slate-800'
                              : item.remaining < 0
                                ? 'text-expense'
                                : 'text-income',
                          )}
                        >
                          {formatAmount(item.remaining)}
                        </td>
                        <td className="py-2 px-2.5 sm:py-2.5 sm:px-3">
                          <div className="flex items-center gap-2">
                            <div className={cn('h-2 flex-1 rounded-full overflow-hidden', printable ? 'bg-slate-200' : 'bg-muted')}>
                              <div
                                className="h-full rounded-full"
                                style={{
                                  width: `${isMasked ? 0 : Math.min(100, item.percentUsed)}%`,
                                  backgroundColor:
                                    item.status === 'over'
                                      ? 'var(--expense)'
                                      : item.status === 'warning'
                                        ? '#F59E0B'
                                        : item.color,
                                }}
                              />
                            </div>
                            <span className={cn('text-[11px] tnum w-10 text-right', printable ? 'text-slate-700' : 'text-muted-foreground')}>
                              {isMasked ? '•••' : `${item.percentUsed}%`}
                            </span>
                          </div>
                        </td>
                        <td className="py-2 px-2.5 sm:py-2.5 sm:px-3">
                          <StatusPill label={label} tone={tone} printable={printable} />
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            {!printable && (
              <PaginationBar
                total={model.rows.length}
                startIdx={paging.startIdx}
                endIdx={paging.endIdx}
                page={paging.page}
                totalPages={paging.totalPages}
                onPageChange={paging.setPage}
                pageSize={paging.pageSize}
                pageSizeOptions={[25, 50, 100]}
                onPageSizeChange={paging.setPageSize}
                label="budgets"
              />
            )}
          </div>
        </>
      )}
    </div>
  )
}

export function CashFlowAnalysisView({
  model,
  printable,
  sourceDim: controlledSourceDim,
  onChangeSourceDim,
  previewLimit,
}: {
  model: CashFlowModel
  printable?: boolean
  sourceDim?: 'account' | 'payee' | 'place'
  onChangeSourceDim?: (dim: 'account' | 'payee' | 'place') => void
  previewLimit?: number
}) {
  const { formatAmount, isMasked } = usePrivacy()
  const formatTick = useCompactTick()
  const [localSourceDim, setLocalSourceDim] = useState<'account' | 'payee' | 'place'>('account')
  const [showAllPreview, setShowAllPreview] = useState(false)
  const sourceDim = controlledSourceDim ?? localSourceDim
  const setSourceDim = onChangeSourceDim ?? setLocalSourceDim

  const activeSources =
    sourceDim === 'account' ? model.byAccount : sourceDim === 'payee' ? model.byPayee : model.byPlace

  const sourcePaging = usePagination(
    activeSources,
    12,
    `${sourceDim}:${activeSources.length}:${model.totalOutflow}:${model.totalInflow}`,
    Boolean(printable),
  )

  const isSeriesTrimmed = Boolean(printable && previewLimit && !showAllPreview && model.series.length > previewLimit)
  const visibleSeries = isSeriesTrimmed ? model.series.slice(0, previewLimit) : model.series
  const visibleSources = printable ? activeSources : sourcePaging.pageItems

  return (
    <div className="space-y-3 sm:space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-2.5 print-kpi-grid">
        <KpiCard
          label="Total inflow"
          value={formatAmount(model.totalInflow)}
          sub={`${formatAmount(model.avgDailyInflow)} / day avg`}
          tone="income"
          printable={printable}
        />
        <KpiCard
          label="Total outflow"
          value={formatAmount(model.totalOutflow)}
          sub={`${formatAmount(model.avgDailyOutflow)} / day avg`}
          tone="expense"
          printable={printable}
        />
        <KpiCard
          label="Net cash flow"
          value={formatAmount(model.netCashFlow)}
          sub={`${model.positivePeriods} positive · ${model.negativePeriods} negative ${model.granularity === 'daily' ? 'days' : 'months'}`}
          tone={model.netCashFlow >= 0 ? 'income' : 'expense'}
          printable={printable}
        />
        <KpiCard
          label="Coverage ratio"
          value={
            isMasked
              ? '•••'
              : model.incomeExpenseRatio === null
                ? '—'
                : `${model.incomeExpenseRatio.toFixed(2)}×`
          }
          sub={isMasked ? '•••' : model.savingsRate === null ? 'Savings rate —' : `Savings rate ${model.savingsRate}%`}
          printable={printable}
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-2.5">
        <div className={cn('rounded-xl border p-2.5 sm:p-3.5 text-xs print-avoid-break', printable ? 'border-slate-300 bg-white' : 'border-border bg-muted/20')}>
          <div className={printable ? 'text-slate-600' : 'text-muted-foreground'}>Largest inflow</div>
          {model.largestInflow ? (
            <div className="mt-1 flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
              <span className={cn('font-medium truncate max-w-full', printable ? 'text-slate-900' : 'text-foreground')}>
                {model.largestInflow.label} · {formatShortDate(model.largestInflow.date)}
              </span>
              <strong className={cn('tnum shrink-0', printable ? 'text-slate-900' : 'text-income')}>
                {formatAmount(model.largestInflow.amount)}
              </strong>
            </div>
          ) : (
            <div className={cn('mt-1', printable ? 'text-slate-500' : 'text-muted-foreground')}>No inflows in period</div>
          )}
        </div>
        <div className={cn('rounded-xl border p-2.5 sm:p-3.5 text-xs print-avoid-break', printable ? 'border-slate-300 bg-white' : 'border-border bg-muted/20')}>
          <div className={printable ? 'text-slate-600' : 'text-muted-foreground'}>Largest outflow</div>
          {model.largestOutflow ? (
            <div className="mt-1 flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
              <span className={cn('font-medium truncate max-w-full', printable ? 'text-slate-900' : 'text-foreground')}>
                {model.largestOutflow.label} · {formatShortDate(model.largestOutflow.date)}
              </span>
              <strong className={cn('tnum shrink-0', printable ? 'text-slate-900' : 'text-expense')}>
                {formatAmount(model.largestOutflow.amount)}
              </strong>
            </div>
          ) : (
            <div className={cn('mt-1', printable ? 'text-slate-500' : 'text-muted-foreground')}>No outflows in period</div>
          )}
        </div>
      </div>

      {model.series.length === 0 ? (
        <EmptyState message="No cash flow activity matches the selected filters and date range." printable={printable} />
      ) : (
        <>
          {!printable && (
            <div className="rounded-xl border border-border bg-muted/15 p-2.5 sm:p-3.5">
              <div className="text-xs font-medium text-muted-foreground mb-2">
                {model.granularity === 'daily' ? 'Daily' : 'Monthly'} inflow, outflow & cumulative net
              </div>
              <div className="h-56 sm:h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={model.series} barGap={1}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                    <XAxis dataKey="label" minTickGap={18} stroke="var(--muted-foreground)" fontSize={11} tickLine={false} />
                    <YAxis stroke="var(--muted-foreground)" fontSize={11} tickLine={false} tickFormatter={formatTick} width={54} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'var(--popover)',
                        borderColor: 'var(--border)',
                        borderRadius: '8px',
                        color: 'var(--popover-foreground)',
                        fontSize: '12px',
                      }}
                      formatter={(val, name) => [
                        formatAmount(Number(val) || 0),
                        name === 'inflow' ? 'Inflow' : name === 'outflow' ? 'Outflow' : 'Cumulative net',
                      ]}
                    />
                    <Bar dataKey="inflow" fill="var(--income)" radius={[2, 2, 0, 0]} name="inflow" />
                    <Bar dataKey="outflow" fill="var(--expense)" radius={[2, 2, 0, 0]} name="outflow" />
                    <Line
                      type="monotone"
                      dataKey="cumulativeNet"
                      stroke="var(--primary)"
                      strokeWidth={2}
                      dot={model.series.length <= 24}
                      name="cumulativeNet"
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {printable && (
            <>
              {isSeriesTrimmed && (
                <PreviewLimitBanner
                  shown={visibleSeries.length}
                  total={model.series.length}
                  label="periods"
                  onShowAll={() => setShowAllPreview(true)}
                />
              )}
              <div className="rounded-xl border border-slate-300 overflow-hidden">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-300 bg-slate-100 text-[11px] uppercase tracking-wider text-slate-700">
                      <th className="py-2 px-3">{model.granularity === 'daily' ? 'Date' : 'Month'}</th>
                      <th className="py-2 px-3 text-right">Inflow</th>
                      <th className="py-2 px-3 text-right">Outflow</th>
                      <th className="py-2 px-3 text-right">Net</th>
                      <th className="py-2 px-3 text-right">Cumulative</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {visibleSeries.map((pt) => (
                      <tr key={pt.key} className="print-avoid-break">
                        <td className="py-2 px-3 text-slate-900">{pt.label}</td>
                        <td className="py-2 px-3 text-right tnum text-slate-800">{formatAmount(pt.inflow)}</td>
                        <td className="py-2 px-3 text-right tnum text-slate-800">{formatAmount(pt.outflow)}</td>
                        <td className="py-2 px-3 text-right tnum font-medium text-slate-900">{formatAmount(pt.net)}</td>
                        <td className="py-2 px-3 text-right tnum text-slate-700">{formatAmount(pt.cumulativeNet)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}

          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className={cn('text-xs font-semibold uppercase tracking-wider', printable ? 'text-slate-700' : 'text-muted-foreground')}>
                Top {model.flowBasis === 'income' ? 'income' : 'outflow'} sources by {sourceDim} ({activeSources.length})
              </h4>
              {!printable && (
                <div className="flex gap-1 rounded-xl bg-muted/60 p-1 border border-border" role="group" aria-label="Cash flow grouping">
                  {(['account', 'payee', 'place'] as const).map((dim) => (
                    <button
                      key={dim}
                      type="button"
                      aria-pressed={sourceDim === dim}
                      onClick={() => setSourceDim(dim)}
                      className="min-h-11 rounded-lg px-3 text-xs font-medium capitalize cursor-pointer aria-pressed:bg-card aria-pressed:text-foreground text-muted-foreground"
                    >
                      {dim}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className={cn('rounded-xl border overflow-hidden', printable ? 'border-slate-300' : 'border-border')}>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr
                      className={cn(
                        'border-b text-[11px] uppercase tracking-wider',
                        printable
                          ? 'border-slate-300 bg-slate-100 text-slate-700'
                          : 'border-border bg-muted/40 text-muted-foreground',
                      )}
                    >
                      <th className="py-2 px-2.5 sm:px-3 capitalize">{sourceDim}</th>
                      <th className="py-2 px-2.5 sm:px-3 text-right">Tx</th>
                      <th className="py-2 px-2.5 sm:px-3 text-right">Amount</th>
                      <th className="py-2 px-2.5 sm:px-3 text-right w-16">Share</th>
                    </tr>
                  </thead>
                  <tbody className={cn('divide-y', printable ? 'divide-slate-200' : 'divide-border')}>
                    {visibleSources.map((row) => (
                      <tr key={row.label} className="print-avoid-break">
                        <td className={cn('py-2 px-2.5 sm:px-3 font-medium print-wrap', printable ? 'text-slate-900' : 'text-foreground')}>
                          {row.label}
                        </td>
                        <td className={cn('py-2 px-2.5 sm:px-3 text-right tnum whitespace-nowrap', printable ? 'text-slate-600' : 'text-muted-foreground')}>
                          {row.txCount} tx
                        </td>
                        <td className={cn('py-2 px-2.5 sm:px-3 text-right tnum font-semibold whitespace-nowrap', printable ? 'text-slate-900' : 'text-foreground')}>
                          {formatAmount(row.amount)}
                        </td>
                        <td className={cn('py-2 px-2.5 sm:px-3 text-right tnum w-16 whitespace-nowrap', printable ? 'text-slate-600' : 'text-primary')}>
                          {isMasked ? '•••' : `${row.percent.toFixed(1)}%`}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {!printable && (
                <PaginationBar
                  total={activeSources.length}
                  startIdx={sourcePaging.startIdx}
                  endIdx={sourcePaging.endIdx}
                  page={sourcePaging.page}
                  totalPages={sourcePaging.totalPages}
                  onPageChange={sourcePaging.setPage}
                  pageSize={sourcePaging.pageSize}
                  pageSizeOptions={[12, 25, 50]}
                  onPageSizeChange={sourcePaging.setPageSize}
                  label="sources"
                />
              )}
            </div>
          </div>
        </>
      )}
    </div>
  )
}

export function GoalProgressView({
  model,
  printable,
  previewLimit,
}: {
  model: GoalProgressModel
  printable?: boolean
  previewLimit?: number
}) {
  const { formatAmount, isMasked } = usePrivacy()
  const [showAllPreview, setShowAllPreview] = useState(false)
  const resetKey = `${model.items.length}:${model.totalSaved}:${model.totalTarget}`
  const paging = usePagination(model.items, 25, resetKey, Boolean(printable))
  const isPreviewTrimmed = Boolean(printable && previewLimit && !showAllPreview && model.items.length > previewLimit)
  const visibleItems = printable
    ? isPreviewTrimmed
      ? model.items.slice(0, previewLimit)
      : model.items
    : paging.pageItems

  return (
    <div className="space-y-3 sm:space-y-4">
      <ScopeBanner printable={printable}>
        <strong>Goal scope:</strong> Snapshot of current saved progress across active goals for the current profile
        view. Report date range, category, label, people, account, and flow filters do not alter goals. Goals linked to
        an account reflect that account&apos;s live balance.
      </ScopeBanner>

      {model.missingCurrencies.length > 0 && (
        <ScopeBanner tone="warning" printable={printable}>
          Exchange rates are missing for <strong>{model.missingCurrencies.join(', ')}</strong>. Combined totals exclude
          those goals; each row below shows its native currency balance.
        </ScopeBanner>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-2.5 print-kpi-grid">
        <KpiCard
          label="Total saved"
          value={formatAmount(model.totalSaved)}
          sub={model.missingCurrencies.length > 0 ? 'Excludes missing FX rates' : undefined}
          tone="income"
          printable={printable}
        />
        <KpiCard
          label="Total target"
          value={formatAmount(model.totalTarget)}
          sub={`${model.items.length} goal${model.items.length === 1 ? '' : 's'}`}
          printable={printable}
        />
        <KpiCard
          label="Overall progress"
          value={isMasked ? '•••' : model.overallPercent === null ? '—' : `${model.overallPercent}%`}
          sub={`${formatAmount(model.totalRemaining)} remaining`}
          printable={printable}
        />
        <KpiCard
          label="Status"
          value={`${model.achievedCount} achieved`}
          sub={`${model.activeCount} active · ${model.pastDueCount} past due`}
          tone={model.pastDueCount > 0 ? 'warning' : 'default'}
          printable={printable}
        />
      </div>

      {model.items.length === 0 ? (
        <EmptyState message="No financial goals configured yet." printable={printable} />
      ) : (
        <>
          {isPreviewTrimmed && (
            <PreviewLimitBanner
              shown={visibleItems.length}
              total={model.items.length}
              label="goals"
              onShowAll={() => setShowAllPreview(true)}
            />
          )}
          <div className={cn('rounded-xl border overflow-hidden', printable ? 'border-slate-300' : 'border-border')}>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr
                    className={cn(
                      'border-b text-[11px] uppercase tracking-wider',
                      printable
                        ? 'border-slate-300 bg-slate-100 text-slate-700'
                        : 'border-border bg-muted/40 text-muted-foreground',
                    )}
                  >
                    <th className="py-2 px-2.5 sm:py-2.5 sm:px-3">Goal</th>
                    <th className="py-2 px-2.5 sm:py-2.5 sm:px-3 text-right">Saved</th>
                    <th className="py-2 px-2.5 sm:py-2.5 sm:px-3 text-right">Target</th>
                    <th className="py-2 px-2.5 sm:py-2.5 sm:px-3 w-32">Progress</th>
                    <th className="py-2 px-2.5 sm:py-2.5 sm:px-3">Target date</th>
                    <th className="py-2 px-2.5 sm:py-2.5 sm:px-3 text-right">Pace / mo</th>
                    <th className="py-2 px-2.5 sm:py-2.5 sm:px-3">Status</th>
                  </tr>
                </thead>
                <tbody className={cn('divide-y', printable ? 'divide-slate-200' : 'divide-border')}>
                  {visibleItems.map((item) => {
                    const tone =
                      item.status === 'achieved'
                        ? 'good'
                        : item.status === 'past_due'
                          ? 'bad'
                          : item.status === 'unfunded'
                            ? 'neutral'
                            : 'warn'
                    const label =
                      item.status === 'achieved'
                        ? 'Achieved'
                        : item.status === 'past_due'
                          ? 'Past due'
                          : item.status === 'unfunded'
                            ? 'Unfunded'
                            : 'In progress'
                    return (
                      <tr key={item.goal.id} className="print-avoid-break">
                        <td className="py-2 px-2.5 sm:py-2.5 sm:px-3 print-wrap">
                          <div className="flex items-center gap-2">
                            <span
                              className="h-2.5 w-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: item.goal.color || 'var(--primary)' }}
                            />
                            <div className="min-w-0">
                              <div className={cn('font-medium', printable ? 'text-slate-900' : 'text-foreground')}>
                                {item.goal.title}
                              </div>
                              <div className={cn('text-[10px] capitalize', printable ? 'text-slate-500' : 'text-muted-foreground')}>
                                {item.goal.category.replace('_', ' ')}
                                {item.linkedAccountName ? ` · Linked: ${item.linkedAccountName}` : ''}
                                {item.missingRate ? ` · No FX rate (${item.currency})` : ''}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className={cn('py-2 px-2.5 sm:py-2.5 sm:px-3 text-right font-semibold tnum whitespace-nowrap', printable ? 'text-slate-900' : 'text-foreground')}>
                          {formatAmount(item.goal.currentAmount, item.currency)}
                        </td>
                        <td className={cn('py-2 px-2.5 sm:py-2.5 sm:px-3 text-right tnum whitespace-nowrap', printable ? 'text-slate-700' : 'text-muted-foreground')}>
                          {formatAmount(item.goal.targetAmount, item.currency)}
                        </td>
                        <td className="py-2 px-2.5 sm:py-2.5 sm:px-3">
                          <div className="flex items-center gap-2">
                            <div className={cn('h-2 flex-1 rounded-full overflow-hidden', printable ? 'bg-slate-200' : 'bg-muted')}>
                              <div
                                className="h-full rounded-full"
                                style={{
                                  width: `${isMasked ? 0 : item.percent}%`,
                                  backgroundColor:
                                    item.status === 'achieved' ? 'var(--income)' : item.goal.color || 'var(--primary)',
                                }}
                              />
                            </div>
                            <span className={cn('text-[11px] tnum w-9 text-right', printable ? 'text-slate-700' : 'text-muted-foreground')}>
                              {isMasked ? '•••' : `${item.percent}%`}
                            </span>
                          </div>
                        </td>
                        <td className={cn('py-2 px-2.5 sm:py-2.5 sm:px-3 whitespace-nowrap text-[11px] print-wrap', printable ? 'text-slate-700' : 'text-muted-foreground')}>
                          <div className="inline-flex items-center gap-1">
                            {item.status === 'achieved' ? (
                              <CheckCircle2 className="h-3.5 w-3.5 text-income" />
                            ) : (
                              <Clock className="h-3.5 w-3.5" />
                            )}
                            <span>{formatShortDate(item.goal.targetDate)}</span>
                          </div>
                          {item.status !== 'achieved' && item.daysRemaining !== null && (
                            <div className="text-[10px]">
                              {item.daysRemaining >= 0
                                ? `${item.daysRemaining}d left`
                                : `${Math.abs(item.daysRemaining)}d overdue`}
                            </div>
                          )}
                        </td>
                        <td className={cn('py-2 px-2.5 sm:py-2.5 sm:px-3 text-right tnum whitespace-nowrap', printable ? 'text-slate-700' : 'text-foreground')}>
                          {item.requiredMonthlyPace !== null
                            ? formatAmount(item.requiredMonthlyPace, item.currency)
                            : '—'}
                        </td>
                        <td className="py-2 px-2.5 sm:py-2.5 sm:px-3">
                          <StatusPill label={label} tone={tone} printable={printable} />
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            {!printable && (
              <PaginationBar
                total={model.items.length}
                startIdx={paging.startIdx}
                endIdx={paging.endIdx}
                page={paging.page}
                totalPages={paging.totalPages}
                onPageChange={paging.setPage}
                pageSize={paging.pageSize}
                pageSizeOptions={[25, 50, 100]}
                onPageSizeChange={paging.setPageSize}
                label="goals"
              />
            )}
          </div>
        </>
      )}
    </div>
  )
}

export function AccountStatementView({
  model,
  selectedAccountId,
  onSelectAccount,
  printable,
  previewLimit,
}: {
  model: AccountStatementModel
  selectedAccountId: string
  onSelectAccount: (accountId: string) => void
  printable?: boolean
  previewLimit?: number
}) {
  const { formatAmount } = usePrivacy()
  const [showAllPreview, setShowAllPreview] = useState(false)
  const resetKey = `${model.selectedAccount?.id || 'all'}:${model.lines.length}:${model.netChange}:${model.lines[0]?.id || ''}`
  const paging = usePagination(model.lines, 50, resetKey, Boolean(printable))
  const isPreviewTrimmed = Boolean(printable && previewLimit && !showAllPreview && model.lines.length > previewLimit)
  const visibleLines = printable
    ? isPreviewTrimmed
      ? model.lines.slice(0, previewLimit)
      : model.lines
    : paging.pageItems

  return (
    <div className="space-y-3 sm:space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2.5">
        <div className="min-w-0 flex-1">
          <ScopeBanner printable={printable}>
            <strong>Statement scope:</strong> Uses actual scoped transactions <strong>including transfers</strong> for the
            selected date range and account filter. Values are displayed in base currency.
            {model.hasNarrowingFilters
              ? ' Active category, budget, label, or people filters are narrowing these statement rows.'
              : ''}
          </ScopeBanner>
        </div>

        {!printable && (
          <label className="flex min-w-0 w-full sm:w-72 sm:shrink-0 flex-col gap-1.5 text-xs font-medium text-muted-foreground">
            <span>Account</span>
            <select
              aria-label="Statement account"
              value={model.selectedAccount?.id || selectedAccountId}
              onChange={(e) => onSelectAccount(e.target.value)}
              className="min-h-11 w-full min-w-0 rounded-xl border border-input bg-background px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="all">All scoped accounts ({model.eligibleAccounts.length})</option>
              {model.eligibleAccounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.name} ({acc.currency})
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      {model.hasCrossCurrencyTransfer && (
        <ScopeBanner tone="warning" printable={printable}>
          This statement includes cross-currency transfers. Base-currency amounts use the converted transaction amount
          supplied to reports.
        </ScopeBanner>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-2.5 print-kpi-grid">
        <KpiCard
          label="Credits"
          value={formatAmount(model.totalCredits + model.totalTransfersIn)}
          sub={model.totalTransfersIn > 0 ? `Incl. ${formatAmount(model.totalTransfersIn)} transfers in` : undefined}
          tone="income"
          printable={printable}
        />
        <KpiCard
          label="Debits"
          value={formatAmount(model.totalDebits + model.totalTransfersOut)}
          sub={model.totalTransfersOut > 0 ? `Incl. ${formatAmount(model.totalTransfersOut)} transfers out` : undefined}
          tone="expense"
          printable={printable}
        />
        <KpiCard
          label="Net period change"
          value={formatAmount(model.netChange)}
          sub={`${model.txCount} statement entr${model.txCount === 1 ? 'y' : 'ies'}`}
          tone={model.netChange >= 0 ? 'income' : 'expense'}
          printable={printable}
        />
        <KpiCard
          label={model.selectedAccount ? 'Current live balance' : 'Accounts in scope'}
          value={
            model.selectedAccount
              ? formatAmount(model.selectedAccount.balance, model.selectedAccount.currency)
              : String(model.eligibleAccounts.length)
          }
          sub={
            model.selectedAccount
              ? `${model.selectedAccount.name} · ${model.selectedAccount.currency}`
              : 'Select an account for live balance'
          }
          tone="transfer"
          printable={printable}
        />
      </div>

      {!model.selectedAccount && model.accountSummaries.length > 0 && (
        <div className={cn('rounded-xl border overflow-hidden', printable ? 'border-slate-300' : 'border-border')}>
          <div
            className={cn(
              'px-2.5 py-2 sm:px-3 text-[11px] font-semibold uppercase tracking-wider border-b',
              printable ? 'bg-slate-100 border-slate-300 text-slate-700' : 'bg-muted/35 border-border text-muted-foreground',
            )}
          >
            Account summary
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className={cn('border-b text-[11px]', printable ? 'border-slate-200 bg-slate-50 text-slate-600' : 'border-border text-muted-foreground')}>
                  <th className="py-2 px-2.5 sm:px-3">Account</th>
                  <th className="py-2 px-2.5 sm:px-3 text-right">Credits</th>
                  <th className="py-2 px-2.5 sm:px-3 text-right">Debits</th>
                  <th className="py-2 px-2.5 sm:px-3 text-right">Transfers in</th>
                  <th className="py-2 px-2.5 sm:px-3 text-right">Transfers out</th>
                  <th className="py-2 px-2.5 sm:px-3 text-right">Period net</th>
                  <th className="py-2 px-2.5 sm:px-3 text-right">Live balance</th>
                </tr>
              </thead>
              <tbody className={cn('divide-y', printable ? 'divide-slate-200' : 'divide-border')}>
                {model.accountSummaries.map((s) => (
                  <tr key={s.account.id} className="print-avoid-break">
                    <td className={cn('py-2 px-2.5 sm:px-3 font-medium whitespace-nowrap print-wrap', printable ? 'text-slate-900' : 'text-foreground')}>
                      {!printable ? (
                        <button
                          type="button"
                          onClick={() => onSelectAccount(s.account.id)}
                          className="min-h-11 -my-2 inline-flex items-center gap-2 hover:text-primary cursor-pointer"
                        >
                          <span className="h-2 w-2 rounded-full shrink-0" style={{ backgroundColor: s.account.color }} />
                          <span>{s.account.name}</span>
                        </button>
                      ) : (
                        s.account.name
                      )}
                    </td>
                    <td className="py-2 px-2.5 sm:px-3 text-right tnum whitespace-nowrap">{formatAmount(s.credits)}</td>
                    <td className="py-2 px-2.5 sm:px-3 text-right tnum whitespace-nowrap">{formatAmount(s.debits)}</td>
                    <td className="py-2 px-2.5 sm:px-3 text-right tnum whitespace-nowrap">{formatAmount(s.transfersIn)}</td>
                    <td className="py-2 px-2.5 sm:px-3 text-right tnum whitespace-nowrap">{formatAmount(s.transfersOut)}</td>
                    <td className={cn('py-2 px-2.5 sm:px-3 text-right tnum font-semibold whitespace-nowrap', printable ? 'text-slate-900' : s.netChange >= 0 ? 'text-income' : 'text-expense')}>
                      {formatAmount(s.netChange)}
                    </td>
                    <td className={cn('py-2 px-2.5 sm:px-3 text-right tnum whitespace-nowrap', printable ? 'text-slate-700' : 'text-muted-foreground')}>
                      {formatAmount(s.account.balance, s.account.currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {model.lines.length === 0 ? (
        <EmptyState message="No transactions or transfers found for this account statement period." printable={printable} />
      ) : (
        <>
          {isPreviewTrimmed && (
            <PreviewLimitBanner
              shown={visibleLines.length}
              total={model.lines.length}
              label="statement entries"
              onShowAll={() => setShowAllPreview(true)}
            />
          )}
          <div className={cn('rounded-xl border overflow-hidden', printable ? 'border-slate-300' : 'border-border')}>
            <div className="overflow-x-auto">
              <table data-statement="" className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr
                    className={cn(
                      'border-b text-[11px] uppercase tracking-wider',
                      printable
                        ? 'border-slate-300 bg-slate-100 text-slate-700'
                        : 'border-border bg-muted/40 text-muted-foreground',
                    )}
                  >
                    <th className="py-2 px-2.5 sm:py-2.5 sm:px-3">Date</th>
                    <th className="py-2 px-2.5 sm:py-2.5 sm:px-3">Description</th>
                    {!model.selectedAccount && <th className="py-2 px-2.5 sm:py-2.5 sm:px-3">Account</th>}
                    <th className="py-2 px-2.5 sm:py-2.5 sm:px-3">Category</th>
                    <th className="py-2 px-2.5 sm:py-2.5 sm:px-3 text-right">Debit</th>
                    <th className="py-2 px-2.5 sm:py-2.5 sm:px-3 text-right">Credit</th>
                    <th className="py-2 px-2.5 sm:py-2.5 sm:px-3 text-right">Running net</th>
                  </tr>
                </thead>
                <tbody className={cn('divide-y', printable ? 'divide-slate-200' : 'divide-border')}>
                  {visibleLines.map((line) => {
                    const isTransfer =
                      line.type === 'transfer_in' ||
                      line.type === 'transfer_out' ||
                      line.type === 'transfer_internal'
                    return (
                      <tr key={line.id} className="print-avoid-break">
                        <td className={cn('py-2 px-2.5 sm:py-2.5 sm:px-3 whitespace-nowrap tnum', printable ? 'text-slate-700' : 'text-muted-foreground')}>
                          <div>{formatShortDate(line.date)}</div>
                          {line.time && <div className="text-[10px]">{line.time}</div>}
                        </td>
                        <td className="py-2 px-2.5 sm:py-2.5 sm:px-3 print-wrap">
                          <div className="flex items-start gap-1.5">
                            {isTransfer ? (
                              <ArrowLeftRight className={cn('h-3.5 w-3.5 shrink-0 mt-0.5', printable ? 'text-slate-600' : 'text-transfer')} />
                            ) : line.type === 'income' ? (
                              <ArrowDownLeft className={cn('h-3.5 w-3.5 shrink-0 mt-0.5', printable ? 'text-slate-600' : 'text-income')} />
                            ) : (
                              <ArrowUpRight className={cn('h-3.5 w-3.5 shrink-0 mt-0.5', printable ? 'text-slate-600' : 'text-expense')} />
                            )}
                            <div className="min-w-0">
                              <div className={cn('font-medium', printable ? 'text-slate-900' : 'text-foreground')}>
                                {line.description}
                              </div>
                              <div className={cn('text-[10px]', printable ? 'text-slate-500' : 'text-muted-foreground')}>
                                {[
                                  line.counterpartyLabel,
                                  line.payee && line.payee !== line.description ? line.payee : undefined,
                                  line.splitCount > 0 ? `${line.splitCount} split lines` : undefined,
                                  line.crossCurrency ? 'Cross-currency' : undefined,
                                  line.tags.length > 0 ? line.tags.map((t) => `#${t}`).join(' ') : undefined,
                                ]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </div>
                            </div>
                          </div>
                        </td>
                        {!model.selectedAccount && (
                          <td className={cn('py-2 px-2.5 sm:py-2.5 sm:px-3 whitespace-nowrap print-wrap', printable ? 'text-slate-700' : 'text-muted-foreground')}>
                            {line.accountName}
                          </td>
                        )}
                        <td className="py-2 px-2.5 sm:py-2.5 sm:px-3 whitespace-nowrap print-wrap">
                          <span className="inline-flex items-center gap-1.5">
                            <span
                              className="h-2 w-2 rounded-full shrink-0"
                              style={{ backgroundColor: line.categoryColor }}
                            />
                            <span className={printable ? 'text-slate-800' : 'text-foreground'}>{line.categoryName}</span>
                          </span>
                        </td>
                        <td className={cn('py-2 px-2.5 sm:py-2.5 sm:px-3 text-right tnum whitespace-nowrap', printable ? 'text-slate-900' : isTransfer ? 'text-transfer' : 'text-expense')}>
                          {line.debit > 0 ? formatAmount(line.debit) : '—'}
                        </td>
                        <td className={cn('py-2 px-2.5 sm:py-2.5 sm:px-3 text-right tnum whitespace-nowrap', printable ? 'text-slate-900' : isTransfer ? 'text-transfer' : 'text-income')}>
                          {line.credit > 0 ? formatAmount(line.credit) : '—'}
                        </td>
                        <td className={cn('py-2 px-2.5 sm:py-2.5 sm:px-3 text-right tnum font-medium whitespace-nowrap', printable ? 'text-slate-900' : 'text-foreground')}>
                          <div>{formatAmount(line.runningNet)}</div>
                          {line.type === 'transfer_internal' && line.signedDelta === 0 && (
                            <div className={cn('text-[10px] font-normal', printable ? 'text-slate-500' : 'text-muted-foreground')}>
                              internal
                            </div>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            {!printable && (
              <PaginationBar
                total={model.lines.length}
                startIdx={paging.startIdx}
                endIdx={paging.endIdx}
                page={paging.page}
                totalPages={paging.totalPages}
                onPageChange={paging.setPage}
                pageSize={paging.pageSize}
                pageSizeOptions={[25, 50, 100]}
                onPageSizeChange={paging.setPageSize}
                label="entries"
              />
            )}
          </div>
        </>
      )}
    </div>
  )
}
