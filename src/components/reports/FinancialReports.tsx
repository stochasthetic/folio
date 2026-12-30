import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal, flushSync } from 'react-dom'
import {
  CalendarRange,
  Download,
  Eye,
  FileText,
  Landmark,
  PieChart,
  Printer,
  Target,
  TrendingUp,
  Wallet,
} from 'lucide-react'
import { reportRows, type ReportFilters } from '@/lib/analytics/engine'
import { downloadFile } from '@/lib/backup'
import { useCurrency } from '@/lib/currency'
import { usePrivacy } from '@/lib/privacy'
import { useGoals } from '@/lib/queries'
import { FolioStore } from '@/lib/store'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import type { Account, Budget, Category, Transaction } from '@/lib/types'
import {
  AccountStatementView,
  BudgetPerformanceView,
  CategoryBreakdownView,
  CashFlowAnalysisView,
  GoalProgressView,
  MonthlySummaryView,
} from './FinancialReportViews'
import {
  REPORT_CATALOG,
  buildAccountStatementModel,
  buildBudgetPerformanceModel,
  buildCashFlowModel,
  buildCategoryBreakdownModel,
  buildGoalProgressModel,
  buildMonthlySummaryModel,
  buildReportCsv,
  countMatchingBudgets,
  describeActiveFilters,
  formatShortDate,
  isValidDateRange,
  type ActiveReportModel,
  type ReportId,
} from './reportModel'

export interface FinancialReportsProps {
  filters: ReportFilters
  transactions: Transaction[]
  accounts: Account[]
  categories: Category[]
  budgets: Budget[]
}

const REPORT_ICONS: Record<ReportId, React.ComponentType<{ className?: string }>> = {
  monthly: CalendarRange,
  category: PieChart,
  budget: Wallet,
  cashflow: TrendingUp,
  goal: Target,
  statement: Landmark,
}

const PRINT_BODY_CLASS = 'folio-printing-library-report'
const PREVIEW_ROW_LIMIT = 200

function formatGeneratedTimestamp(date = new Date()): string {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date)
}

export function FinancialReports({
  filters,
  transactions,
  accounts,
  categories,
  budgets,
}: FinancialReportsProps) {
  const { isMasked } = usePrivacy()
  const { defaultCurrency } = useCurrency()
  const { data: goals = [] } = useGoals()

  const [selectedReport, setSelectedReport] = useState<ReportId>('monthly')
  const [categoryFlowOverride, setCategoryFlowOverride] = useState<'expense' | 'income'>('expense')
  const [cashFlowSourceDim, setCashFlowSourceDim] = useState<'account' | 'payee' | 'place'>('account')
  const [statementAccountId, setStatementAccountId] = useState<string>('all')
  const [previewOpen, setPreviewOpen] = useState(false)
  const [isPrinting, setIsPrinting] = useState(false)

  const previewOpenRef = useRef(previewOpen)
  previewOpenRef.current = previewOpen

  useEffect(() => {
    const handleBeforePrint = () => {
      if (previewOpenRef.current) {
        document.body.classList.add(PRINT_BODY_CLASS)
        flushSync(() => setIsPrinting(true))
      }
    }
    const clearPrintState = () => {
      document.body.classList.remove(PRINT_BODY_CLASS)
      setIsPrinting(false)
    }
    window.addEventListener('beforeprint', handleBeforePrint)
    window.addEventListener('afterprint', clearPrintState)
    return () => {
      window.removeEventListener('beforeprint', handleBeforePrint)
      window.removeEventListener('afterprint', clearPrintState)
      clearPrintState()
    }
  }, [])

  const validRange = isValidDateRange(filters)
  const isRangeInvalidForReport =
    !validRange && selectedReport !== 'budget' && selectedReport !== 'goal'

  const needsScopedRows =
    validRange &&
    (selectedReport === 'monthly' || selectedReport === 'category' || selectedReport === 'cashflow')

  // Only flatten/filter ledger rows when a flow-based report is active
  const scopedRows = useMemo(
    () => (needsScopedRows ? reportRows(transactions, filters) : []),
    [needsScopedRows, transactions, filters],
  )

  const activeCategoryFlow: 'expense' | 'income' =
    filters.flowType === 'income'
      ? 'income'
      : filters.flowType === 'expense'
        ? 'expense'
        : categoryFlowOverride

  // Lazy per-report model computation — never build inactive report models
  const monthlyModel = useMemo(
    () => (selectedReport === 'monthly' ? buildMonthlySummaryModel(scopedRows, categories) : null),
    [selectedReport, scopedRows, categories],
  )

  const categoryModel = useMemo(
    () =>
      selectedReport === 'category'
        ? buildCategoryBreakdownModel(scopedRows, categories, activeCategoryFlow)
        : null,
    [selectedReport, scopedRows, categories, activeCategoryFlow],
  )

  const budgetModel = useMemo(
    () =>
      selectedReport === 'budget'
        ? buildBudgetPerformanceModel(budgets, categories, transactions, filters)
        : null,
    [selectedReport, budgets, categories, transactions, filters],
  )

  const cashFlowModel = useMemo(
    () => (selectedReport === 'cashflow' ? buildCashFlowModel(scopedRows, filters, accounts) : null),
    [selectedReport, scopedRows, filters, accounts],
  )

  const goalModel = useMemo(() => {
    if (selectedReport !== 'goal') return null
    const rates = FolioStore.getRates()
    return buildGoalProgressModel(goals, accounts, defaultCurrency, rates)
  }, [selectedReport, goals, accounts, defaultCurrency])

  const statementModel = useMemo(
    () =>
      selectedReport === 'statement' && validRange
        ? buildAccountStatementModel(transactions, accounts, categories, filters, statementAccountId)
        : null,
    [selectedReport, validRange, transactions, accounts, categories, filters, statementAccountId],
  )

  const activeReportModel: ActiveReportModel | null = useMemo(() => {
    switch (selectedReport) {
      case 'monthly':
        return monthlyModel ? { id: 'monthly', model: monthlyModel } : null
      case 'category':
        return categoryModel ? { id: 'category', model: categoryModel } : null
      case 'budget':
        return budgetModel ? { id: 'budget', model: budgetModel } : null
      case 'cashflow':
        return cashFlowModel ? { id: 'cashflow', model: cashFlowModel } : null
      case 'goal':
        return goalModel ? { id: 'goal', model: goalModel } : null
      case 'statement':
        return statementModel ? { id: 'statement', model: statementModel } : null
    }
  }, [selectedReport, monthlyModel, categoryModel, budgetModel, cashFlowModel, goalModel, statementModel])

  const filteredBudgetCount = useMemo(
    () => (selectedReport === 'budget' ? budgets.length : countMatchingBudgets(budgets, filters)),
    [selectedReport, budgets, filters],
  )

  const effectiveStatementAccountId = statementModel?.selectedAccount?.id || 'all'
  const activeMeta = REPORT_CATALOG.find((r) => r.id === selectedReport) || REPORT_CATALOG[0]
  const activeFilters = useMemo(
    () => describeActiveFilters(filters, categories, accounts, budgets),
    [filters, categories, accounts, budgets],
  )

  const metricBadges: Record<ReportId, string> = {
    monthly: monthlyModel ? `${monthlyModel.activeMonths} mo` : 'By mo',
    category: categoryModel ? `${categoryModel.items.length} cat` : 'Ranked',
    budget: `${budgetModel ? budgetModel.rows.length : filteredBudgetCount} bud`,
    cashflow: cashFlowModel ? `${cashFlowModel.series.length} pts` : 'Trends',
    goal: `${goalModel ? goalModel.items.length : goals.length} goal${(goalModel ? goalModel.items.length : goals.length) === 1 ? '' : 's'}`,
    statement: statementModel ? `${statementModel.txCount} tx` : 'Ledger',
  }

  const handlePrint = () => {
    document.body.classList.add(PRINT_BODY_CLASS)
    flushSync(() => setIsPrinting(true))
    window.print()
  }

  const handleExportCsv = () => {
    if (!activeReportModel || isRangeInvalidForReport) return
    const { filename, content } = buildReportCsv(activeReportModel, {
      defaultCurrency,
      validRange,
      startDate: filters.startDate,
      endDate: filters.endDate,
      activeFilters,
      generatedLabel: formatGeneratedTimestamp(),
    })
    downloadFile(new File(['\uFEFF' + content], filename, { type: 'text/csv;charset=utf-8' }))
  }

  const generatedLabel = useMemo(
    () => formatGeneratedTimestamp(),
    // Refresh timestamp whenever the report, preview, or print state opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [selectedReport, previewOpen, isPrinting],
  )

  const renderReportBody = (printable = false, previewLimit?: number) => {
    switch (selectedReport) {
      case 'monthly':
        return monthlyModel ? (
          <MonthlySummaryView
            model={monthlyModel}
            printable={printable}
            previewLimit={previewLimit}
          />
        ) : null
      case 'category':
        return categoryModel ? (
          <CategoryBreakdownView
            model={categoryModel}
            allowFlowSwitch={filters.flowType === 'all'}
            onChangeFlow={setCategoryFlowOverride}
            printable={printable}
            previewLimit={previewLimit}
          />
        ) : null
      case 'budget':
        return budgetModel ? (
          <BudgetPerformanceView
            model={budgetModel}
            printable={printable}
            previewLimit={previewLimit}
          />
        ) : null
      case 'cashflow':
        return cashFlowModel ? (
          <CashFlowAnalysisView
            model={cashFlowModel}
            sourceDim={cashFlowSourceDim}
            onChangeSourceDim={setCashFlowSourceDim}
            printable={printable}
            previewLimit={previewLimit}
          />
        ) : null
      case 'goal':
        return goalModel ? (
          <GoalProgressView model={goalModel} printable={printable} previewLimit={previewLimit} />
        ) : null
      case 'statement':
        return statementModel ? (
          <AccountStatementView
            model={statementModel}
            selectedAccountId={effectiveStatementAccountId}
            onSelectAccount={setStatementAccountId}
            printable={printable}
            previewLimit={previewLimit}
          />
        ) : null
    }
  }

  const renderPrintableDocument = (forDialog = false) => (
    <article
      className={cn(
        'space-y-3 sm:space-y-4 text-slate-900',
        forDialog ? 'bg-white rounded-lg p-3 sm:p-6' : '',
      )}
    >
      <header className="border-b border-slate-300 pb-3 space-y-1.5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Folio Financial Report
            </p>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900">{activeMeta.title}</h2>
          </div>
          <div className="text-left sm:text-right text-xs text-slate-600">
            <div>Base currency: {defaultCurrency}</div>
            <div>Generated: {generatedLabel}</div>
          </div>
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-700">
          <span>
            Period:{' '}
            {validRange
              ? `${formatShortDate(filters.startDate)} – ${formatShortDate(filters.endDate)}`
              : 'Invalid date range'}
          </span>
          {selectedReport === 'statement' && statementModel && (
            <span>
              Account:{' '}
              {statementModel.selectedAccount
                ? `${statementModel.selectedAccount.name} (${statementModel.selectedAccount.currency})`
                : `All scoped accounts (${statementModel.eligibleAccounts.length})`}
            </span>
          )}
          {activeFilters.length > 0 && <span>Filters: {activeFilters.join(' · ')}</span>}
          {isMasked && (
            <span className="font-medium text-amber-800">
              Privacy mode enabled (amounts masked)
            </span>
          )}
        </div>
      </header>

      {isRangeInvalidForReport ? (
        <p className="text-sm text-rose-700">
          Choose a valid date range with the end date on or after the start date.
        </p>
      ) : (
        renderReportBody(true, forDialog ? PREVIEW_ROW_LIMIT : undefined)
      )}
    </article>
  )

  return (
    <section
      className="rounded-xl border border-border bg-card p-3 sm:p-5 space-y-3 sm:space-y-4 print:hidden"
      aria-labelledby="report-library-heading"
    >
      {/* Library header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <FileText className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h2 id="report-library-heading" className="text-base font-semibold text-foreground">
              Report Library
            </h2>
            <p className="text-xs text-muted-foreground">
              Select a report to analyze real ledger data, export CSV, or print in A4 landscape.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <Button
            type="button"
            variant="outline"
            disabled={!activeReportModel || isRangeInvalidForReport}
            className="min-h-11 rounded-xl px-3.5 sm:px-4 flex-1 sm:flex-none"
            onClick={handleExportCsv}
          >
            <Download className="h-4 w-4" />
            <span>Export CSV</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            className="min-h-11 rounded-xl px-3.5 sm:px-4 flex-1 sm:flex-none"
            onClick={() => setPreviewOpen(true)}
          >
            <Eye className="h-4 w-4" />
            <span>Print preview</span>
          </Button>
          <Button
            type="button"
            className="min-h-11 rounded-xl px-3.5 sm:px-4 flex-1 sm:flex-none"
            onClick={handlePrint}
          >
            <Printer className="h-4 w-4" />
            <span>Print report</span>
          </Button>
        </div>
      </div>

      {/* Report selector grid */}
      <div
        className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-1.5 sm:gap-2"
        role="group"
        aria-label="Available financial reports"
      >
        {REPORT_CATALOG.map((report) => {
          const Icon = REPORT_ICONS[report.id]
          const isSelected = selectedReport === report.id
          return (
            <button
              key={report.id}
              type="button"
              aria-pressed={isSelected}
              onClick={() => setSelectedReport(report.id)}
              className={cn(
                'min-h-11 rounded-xl border p-2.5 sm:p-3 text-left transition-colors cursor-pointer flex flex-col justify-between gap-1.5 sm:gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                isSelected
                  ? 'border-primary bg-primary/10 text-foreground'
                  : 'border-border bg-muted/20 text-muted-foreground hover:bg-muted/45 hover:text-foreground',
              )}
            >
              <div className="flex items-center justify-between gap-1.5">
                <Icon className={cn('h-4 w-4 shrink-0', isSelected ? 'text-primary' : 'text-muted-foreground')} />
                <span className="text-[11px] font-medium tnum whitespace-nowrap">{metricBadges[report.id]}</span>
              </div>
              <div className="text-xs font-semibold leading-tight">{report.shortLabel}</div>
            </button>
          )
        })}
      </div>

      {/* Active report container — flatten outer box on mobile to avoid cramped nested padding */}
      <div className="border-t border-border pt-3 bg-transparent sm:rounded-xl sm:border sm:bg-background/40 sm:p-4 space-y-3 sm:space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-2 border-b border-border pb-2.5 sm:pb-3">
          <div className="min-w-0">
            <h3 className="text-sm sm:text-base font-semibold text-foreground">{activeMeta.title}</h3>
            <p className="text-xs text-muted-foreground mt-0.5">{activeMeta.subtitle}</p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
            <span className="rounded-full border border-border bg-muted/40 px-2.5 py-0.5">
              {defaultCurrency}
            </span>
            {validRange && selectedReport !== 'budget' && selectedReport !== 'goal' && (
              <span className="rounded-full border border-border bg-muted/40 px-2.5 py-0.5">
                {formatShortDate(filters.startDate)} – {formatShortDate(filters.endDate)}
              </span>
            )}
          </div>
        </div>

        {isRangeInvalidForReport ? (
          <p role="alert" className="text-sm text-expense">
            Choose a complete date range with the end date on or after the start date.
          </p>
        ) : (
          renderReportBody(false)
        )}
      </div>

      {/* Accessible Print Preview Dialog */}
      <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
        <DialogContent className="max-w-5xl w-[calc(100vw-1rem)] sm:w-[calc(100vw-1.5rem)] max-h-[90vh] flex flex-col p-0 gap-0 overflow-hidden [&>button]:min-h-11 [&>button]:min-w-11 [&>button]:flex [&>button]:items-center [&>button]:justify-center [&>button]:top-2 [&>button]:right-2">
          <DialogHeader className="border-b border-border px-4 py-3 sm:px-5 sm:py-4 pr-14">
            <DialogTitle>{activeMeta.title} — Print Preview</DialogTitle>
            <DialogDescription>
              Review the A4 landscape paper layout before printing or saving as PDF.
            </DialogDescription>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto bg-muted/40 p-2 sm:p-5">
            {previewOpen && renderPrintableDocument(true)}
          </div>

          <DialogFooter className="border-t border-border px-4 py-3 sm:px-5 gap-2 flex-wrap">
            <Button
              type="button"
              variant="outline"
              disabled={!activeReportModel || isRangeInvalidForReport}
              className="min-h-11 rounded-xl px-4"
              onClick={handleExportCsv}
            >
              <Download className="h-4 w-4" />
              <span>Export CSV</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              className="min-h-11 rounded-xl px-4"
              onClick={() => setPreviewOpen(false)}
            >
              Close
            </Button>
            <Button type="button" className="min-h-11 rounded-xl px-4" onClick={handlePrint}>
              <Printer className="h-4 w-4" />
              <span>Print / Save PDF</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Isolated A4 landscape print portal — mounted only during active printing */}
      {isPrinting &&
        typeof document !== 'undefined' &&
        createPortal(
          <>
            <style>
              {`@page {
                size: A4 landscape;
                margin: 10mm;
              }
              @media print {
                html, body.${PRINT_BODY_CLASS} {
                  width: 100% !important;
                  max-width: none !important;
                  margin: 0 !important;
                  padding: 0 !important;
                  background: #ffffff !important;
                  color: #0f172a !important;
                  -webkit-print-color-adjust: exact !important;
                  print-color-adjust: exact !important;
                }
                body.${PRINT_BODY_CLASS} > *:not(.folio-library-paper) {
                  display: none !important;
                }
                body.${PRINT_BODY_CLASS} .folio-paper {
                  display: none !important;
                }
                body.${PRINT_BODY_CLASS} .folio-library-paper {
                  display: block !important;
                  width: 100% !important;
                  max-width: none !important;
                  margin: 0 !important;
                  padding: 0 !important;
                  background: #ffffff !important;
                  color: #0f172a !important;
                }
                body.${PRINT_BODY_CLASS} .folio-library-paper .overflow-x-auto,
                body.${PRINT_BODY_CLASS} .folio-library-paper .overflow-hidden {
                  overflow: visible !important;
                }
                body.${PRINT_BODY_CLASS} .folio-library-paper .print-kpi-grid {
                  grid-template-columns: repeat(4, minmax(0, 1fr)) !important;
                  gap: 6px !important;
                }
                body.${PRINT_BODY_CLASS} .folio-library-paper tr,
                body.${PRINT_BODY_CLASS} .folio-library-paper .print-avoid-break {
                  break-inside: avoid;
                  page-break-inside: avoid;
                }
              }`}
            </style>
            <div className="folio-library-paper hidden">{renderPrintableDocument(false)}</div>
          </>,
          document.body,
        )}
    </section>
  )
}
