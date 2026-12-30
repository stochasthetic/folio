import { matchesBudgetFilter, matchesPeopleFilter, parsePeople, type ReportFilters } from '../analytics/engine.ts'
import type { Account, Budget, Category, FamilyMember, Transaction } from '../types'

const UTF8_BOM = '\uFEFF'
const CSV_FORMULA_PREFIX = /^[\s\uFEFF]*[=+\-@\t\r]/

export interface ReportCsvOptions {
  transactions: Transaction[]
  accounts: Account[]
  categories: Category[]
  budgets: Budget[]
  familyMembers?: FamilyMember[]
  filters: ReportFilters
  baseCurrency: string
  rates: Record<string, number>
}

export interface ReportCsvResult {
  csv: string
  filename: string
  rowCount: number
  transactionCount: number
  splitRowCount: number
  missingCurrencies: string[]
}

const HEADERS = [
  'Transaction ID',
  'Date',
  'Time',
  'Type',
  'Amount',
  'Currency',
  'Base Amount',
  'Base Currency',
  'Exchange Rate',
  'Account',
  'Category',
  'Parent Category',
  'Budget',
  'Matched Budgets',
  'Payee',
  'People',
  'Place',
  'Labels',
  'Note',
  'Split Note',
  'Is Split',
  'Split',
  'Transaction Total',
  'Member',
  'Recurring ID',
  'Refund Of ID',
  'Attachments',
] as const

function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100
}

/**
 * Formats a single CSV cell for Excel UTF-8 compatibility while guarding
 * against spreadsheet formula injection (CWE-1236) on text fields.
 */
export function formatCsvCell(value: string | number | undefined | null): string {
  if (value === undefined || value === null) return ''
  if (typeof value === 'number') {
    return Number.isFinite(value) ? String(value) : ''
  }
  const normalized = String(value).replace(/\r\n?/g, '\n')
  if (normalized === '') return ''
  const safe = CSV_FORMULA_PREFIX.test(normalized) ? `'${normalized}` : normalized
  return `"${safe.replaceAll('"', '""')}"`
}

function sanitizeFilenamePart(value: string): string {
  return value.replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-+|-+$/g, '')
}

export function buildReportCsvFilename(filters: ReportFilters): string {
  const parts = ['folio-report']
  if (filters.preset === 'all_time') {
    parts.push('all-time')
  } else {
    const start = sanitizeFilenamePart(filters.startDate || 'start')
    const end = sanitizeFilenamePart(filters.endDate || 'end')
    parts.push(start, 'to', end)
  }
  if (filters.flowType !== 'all') {
    parts.push(sanitizeFilenamePart(filters.flowType))
  }
  const hasDimensionFilter =
    filters.accounts.selected.length > 0 ||
    filters.categories.selected.length > 0 ||
    filters.budgets.selected.length > 0 ||
    filters.tags.selected.length > 0 ||
    (filters.people?.selected.length ?? 0) > 0
  if (hasDimensionFilter) {
    parts.push('filtered')
  }
  return `${parts.join('-')}.csv`
}

interface ExpandedReportCsvRow {
  tx: Transaction
  amount: number
  categoryId: string
  splitNote: string
  splitIndex: number
  splitCount: number
}

function matchesFilterRow(row: ExpandedReportCsvRow, filters: ReportFilters): boolean {
  const { tx, categoryId } = row
  if (tx.type === 'transfer') return false
  if (filters.startDate && tx.date < filters.startDate) return false
  if (filters.endDate && tx.date > filters.endDate) return false
  if (filters.flowType !== 'all' && tx.type !== filters.flowType) return false

  const catSelected = filters.categories.selected
  if (catSelected.length > 0) {
    const matches = catSelected.includes(categoryId)
    if (filters.categories.mode === 'include' && !matches) return false
    if (filters.categories.mode === 'exclude' && matches) return false
  }

  const accSelected = filters.accounts.selected
  if (accSelected.length > 0) {
    const matches = accSelected.includes(tx.accountId)
    if (filters.accounts.mode === 'include' && !matches) return false
    if (filters.accounts.mode === 'exclude' && matches) return false
  }

  const tagSelected = filters.tags.selected
  if (tagSelected.length > 0) {
    const txTags = tx.tags || []
    const matches = tagSelected.some((tag) => txTags.includes(tag))
    if (filters.tags.mode === 'include' && !matches) return false
    if (filters.tags.mode === 'exclude' && matches) return false
  }

  if (!matchesBudgetFilter({ budgetId: tx.budgetId, categoryId }, filters.budgets)) {
    return false
  }

  if (!matchesPeopleFilter(tx.payee, filters.people)) return false

  return true
}

function budgetLabel(budget: Budget, categoryById: Map<string, Category>): string {
  return budget.name || (budget.categoryId ? categoryById.get(budget.categoryId)?.name : undefined) || budget.id
}

function matchesBudgetDefinition(
  budget: Budget,
  tx: Transaction,
  categoryId: string,
): boolean {
  if (budget.manual) return tx.budgetId === budget.id
  if (budget.accountIds?.length && !budget.accountIds.includes(tx.accountId)) return false
  if (budget.excludedCategoryIds?.includes(categoryId)) return false
  return (
    tx.budgetId === budget.id ||
    budget.id === `b-${categoryId}` ||
    budget.categoryId === categoryId ||
    Boolean(budget.categoryIds?.includes(categoryId)) ||
    (tx.type === 'expense' && Boolean(budget.allExpenses))
  )
}

/**
 * Builds an Excel-safe UTF-8 CSV (with BOM and CRLF line endings) containing all
 * filtered transactions for the active report range while preserving original
 * currencies, split details, notes, budgets, people, labels, and metadata.
 */
export function buildReportCsv({
  transactions,
  accounts,
  categories,
  budgets,
  familyMembers = [],
  filters,
  baseCurrency,
  rates,
}: ReportCsvOptions): ReportCsvResult {
  const filename = buildReportCsvFilename(filters)
  const validRange = Boolean(filters.startDate && filters.endDate && filters.endDate >= filters.startDate)
  if (!validRange) {
    return {
      csv: `${UTF8_BOM}${HEADERS.map(formatCsvCell).join(',')}`,
      filename,
      rowCount: 0,
      transactionCount: 0,
      splitRowCount: 0,
      missingCurrencies: [],
    }
  }

  const accountById = new Map(accounts.map((a) => [a.id, a]))
  const categoryById = new Map(categories.map((c) => [c.id, c]))
  const budgetById = new Map(budgets.map((b) => [b.id, b]))
  const memberById = new Map(familyMembers.map((m) => [m.id, m]))
  const normalizedBase = baseCurrency.toUpperCase()

  const expanded: ExpandedReportCsvRow[] = []
  for (const tx of transactions) {
    if (tx.splits?.length) {
      const splitCount = tx.splits.length
      for (let i = 0; i < splitCount; i++) {
        const line = tx.splits[i]
        const row: ExpandedReportCsvRow = {
          tx,
          amount: line.amount,
          categoryId: line.categoryId,
          splitNote: line.note ?? '',
          splitIndex: i + 1,
          splitCount,
        }
        if (matchesFilterRow(row, filters)) expanded.push(row)
      }
    } else {
      const row: ExpandedReportCsvRow = {
        tx,
        amount: tx.amount,
        categoryId: tx.categoryId,
        splitNote: '',
        splitIndex: 0,
        splitCount: 0,
      }
      if (matchesFilterRow(row, filters)) expanded.push(row)
    }
  }

  expanded.sort((a, b) => {
    const byDate = a.tx.date.localeCompare(b.tx.date)
    if (byDate !== 0) return byDate
    const byTime = (a.tx.time ?? '').localeCompare(b.tx.time ?? '')
    if (byTime !== 0) return byTime
    const byId = a.tx.id.localeCompare(b.tx.id)
    if (byId !== 0) return byId
    return a.splitIndex - b.splitIndex
  })

  const uniqueTxIds = new Set<string>()
  const missingCurrencies = new Set<string>()
  let splitRowCount = 0

  const dataLines = expanded.map((row) => {
    const { tx, amount, categoryId, splitNote, splitIndex, splitCount } = row
    uniqueTxIds.add(tx.id)
    const isSplit = splitCount > 0
    if (isSplit) splitRowCount += 1

    const account = accountById.get(tx.accountId)
    const originalCurrency = (account?.currency || tx.currency || normalizedBase).toUpperCase()
    const isBase = originalCurrency === normalizedBase
    const rawRate = isBase ? 1 : rates[originalCurrency]
    const hasRate = isBase || rawRate > 0
    if (!hasRate) missingCurrencies.add(originalCurrency)

    const category = categoryById.get(categoryId)
    const parentCategory = category?.parentId ? categoryById.get(category.parentId) : undefined

    const assignedBudget = tx.budgetId ? budgetById.get(tx.budgetId) : undefined
    const matchedBudgetLabels: string[] = []
    const seenBudgetLabels = new Set<string>()
    for (const budget of budgets) {
      if (!matchesBudgetDefinition(budget, tx, categoryId)) continue
      const label = budgetLabel(budget, categoryById)
      if (!seenBudgetLabels.has(label)) {
        seenBudgetLabels.add(label)
        matchedBudgetLabels.push(label)
      }
    }

    const attachmentNames = (tx.attachments ?? [])
      .map((a) => a.name)
      .filter(Boolean)
      .join('; ')

    const cells: (string | number | undefined)[] = [
      tx.id,
      tx.date,
      tx.time ?? '',
      tx.type,
      amount,
      originalCurrency,
      hasRate ? round2(amount * rawRate) : '',
      normalizedBase,
      hasRate ? rawRate : '',
      account?.name ?? tx.accountId,
      category?.name ?? 'Uncategorized',
      parentCategory?.name ?? '',
      assignedBudget ? budgetLabel(assignedBudget, categoryById) : '',
      matchedBudgetLabels.join('; '),
      tx.payee ?? '',
      parsePeople(tx.payee).join('; '),
      tx.place ?? '',
      (tx.tags ?? []).join('; '),
      tx.note ?? '',
      splitNote,
      isSplit ? 'Yes' : 'No',
      isSplit ? `${splitIndex}/${splitCount}` : '',
      tx.amount,
      tx.memberId ? (memberById.get(tx.memberId)?.name ?? '') : '',
      tx.recurringId ?? '',
      tx.refundOfId ?? '',
      attachmentNames,
    ]
    return cells.map(formatCsvCell).join(',')
  })

  const csv = UTF8_BOM + [HEADERS.map(formatCsvCell).join(','), ...dataLines].join('\r\n')
  return {
    csv,
    filename,
    rowCount: expanded.length,
    transactionCount: uniqueTxIds.size,
    splitRowCount,
    missingCurrencies: [...missingCurrencies].sort(),
  }
}

export async function downloadReportCsv(options: ReportCsvOptions): Promise<ReportCsvResult> {
  const result = buildReportCsv(options)
  if (result.rowCount > 0) {
    const { downloadFile } = await import('../backup.ts')
    const file = new File([result.csv], result.filename, { type: 'text/csv;charset=utf-8' })
    downloadFile(file)
  }
  return result
}
