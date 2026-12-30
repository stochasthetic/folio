import { dateKey, addDays } from '../planning.ts'
import type {
  Transaction,
  Category,
  Account,
  FilterDimension,
  ReportFilterCriteria,
  ReportPeriodSummary,
  ReportCategorySummary,
  ReportTagSummary,
  ReportTimeframePreset,
} from '../types'

export type ReportFilters = ReportFilterCriteria & {
  people?: FilterDimension<string>
}

export function parsePeople(payee?: string): string[] {
  if (!payee) return []
  const seen = new Set<string>()
  const out: string[] = []
  for (const part of payee.split(',')) {
    const name = part.trim()
    if (!name) continue
    const key = name.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    out.push(name)
  }
  return out
}

export function matchesPeopleFilter(payee: string | undefined, people?: FilterDimension<string>): boolean {
  if (!people || people.selected.length === 0) return true
  const selected = new Set(people.selected.map((p) => p.trim().toLowerCase()).filter(Boolean))
  if (selected.size === 0) return true
  const hit = parsePeople(payee).some((p) => selected.has(p.toLowerCase()))
  return people.mode === 'include' ? hit : !hit
}

export function matchesBudgetFilter(
  tx: { budgetId?: string; categoryId: string; splits?: { categoryId: string }[] },
  budgets: FilterDimension<string>,
): boolean {
  if (budgets.selected.length === 0) return true
  const hit = budgets.selected.some(
    (bId) =>
      tx.budgetId === bId ||
      bId === `b-${tx.categoryId}` ||
      Boolean(tx.splits?.some((s) => bId === `b-${s.categoryId}`)),
  )
  return budgets.mode === 'include' ? hit : !hit
}

/**
 * Calculates ISO Start Date and End Date based on standard financial presets
 */
export function getPresetDateRange(
  preset: ReportTimeframePreset,
  anchor: Date = new Date(),
): { startDate: string; endDate: string } {
  const y = anchor.getFullYear()
  const m = anchor.getMonth() // 0-indexed

  switch (preset) {
    case 'this_month':
      return {
        startDate: dateKey(new Date(y, m, 1)),
        endDate: dateKey(new Date(y, m + 1, 0)),
      }
    case 'last_month':
      return {
        startDate: dateKey(new Date(y, m - 1, 1)),
        endDate: dateKey(new Date(y, m, 0)),
      }
    case 'last_3_months':
      return {
        startDate: dateKey(new Date(y, m - 2, 1)),
        endDate: dateKey(new Date(y, m + 1, 0)),
      }
    case 'ytd':
      return {
        startDate: dateKey(new Date(y, 0, 1)),
        endDate: dateKey(anchor),
      }
    case 'full_year':
      return {
        startDate: dateKey(new Date(y, 0, 1)),
        endDate: dateKey(new Date(y, 11, 31)),
      }
    case 'all_time':
      return { startDate: '2000-01-01', endDate: '2099-12-31' }
    case 'custom':
    default:
      return {
        startDate: dateKey(new Date(y, m, 1)),
        endDate: dateKey(new Date(y, m + 1, 0)),
      }
  }
}

/**
 * High-performance multidimensional filter and aggregation engine
 * Evaluates Include and Exclude filters and compiles statistical breakdowns
 */
export function reportRows(transactions: Transaction[], filters: ReportFilters) {
  // 1. Filter transactions
  return transactions
    .flatMap((tx) =>
      tx.splits?.length
        ? tx.splits.map((line) => ({ ...tx, amount: line.amount, categoryId: line.categoryId }))
        : [tx],
    )
    .filter((tx) => {
      if (tx.type === 'transfer') return false
      // A. Date range
      if (filters.startDate && tx.date < filters.startDate) return false
      if (filters.endDate && tx.date > filters.endDate) return false

      // B. Flow type (income / expense / all)
      if (filters.flowType !== 'all' && tx.type !== filters.flowType) return false

      // C. Categories Filter (Include vs Exclude)
      const catSelected = filters.categories.selected
      if (catSelected.length > 0) {
        const matches = catSelected.includes(tx.categoryId)
        if (filters.categories.mode === 'include' && !matches) return false
        if (filters.categories.mode === 'exclude' && matches) return false
      }

      // D. Accounts Filter (Include vs Exclude)
      const accSelected = filters.accounts.selected
      if (accSelected.length > 0) {
        const matches = accSelected.includes(tx.accountId)
        if (filters.accounts.mode === 'include' && !matches) return false
        if (filters.accounts.mode === 'exclude' && matches) return false
      }

      // E. Labels (tags) Filter (Include vs Exclude)
      const tagSelected = filters.tags.selected
      if (tagSelected.length > 0) {
        const txTags = tx.tags || []
        const matches = tagSelected.some((t) => txTags.includes(t))
        if (filters.tags.mode === 'include' && !matches) return false
        if (filters.tags.mode === 'exclude' && matches) return false
      }

      // F. Budgets Filter (Include vs Exclude)
      if (!matchesBudgetFilter({ budgetId: tx.budgetId, categoryId: tx.categoryId }, filters.budgets)) {
        return false
      }

      // G. People Filter (trimmed payee split on commas)
      if (!matchesPeopleFilter(tx.payee, filters.people)) return false

      return true
    })
}

export function computeReportSummary(
  transactions: Transaction[],
  categories: Category[],
  _accounts: Account[],
  filters: ReportFilters,
): ReportPeriodSummary {
  const filtered = reportRows(transactions, filters).sort((a, b) => a.date.localeCompare(b.date))
  // 2. Global Inflow / Outflow Totals
  let totalInflow = 0
  let totalOutflow = 0

  for (const t of filtered) {
    if (t.type === 'income') {
      totalInflow += t.amount
    } else if (t.type === 'expense') {
      totalOutflow += t.amount
    }
  }

  const netSurplus = totalInflow - totalOutflow
  const savingsRate = totalInflow > 0 ? Math.round((netSurplus / totalInflow) * 100) : 0

  // 3. Category Breakdown
  const catMap: Record<string, { total: number; count: number; category: Category }> = Object.create(null)

  for (const t of filtered) {
    // Only analyze relevant flow (or expenses by default in all view)
    if (filters.flowType === 'income' ? t.type !== 'income' : t.type !== 'expense') {
      continue
    }

    if (!catMap[t.categoryId]) {
      const cat = categories.find((c) => c.id === t.categoryId) || {
        id: t.categoryId,
        name: 'Uncategorized',
        type: (t.type === 'income' ? 'income' : 'expense') as 'income' | 'expense',
        color: '#64748B',
        icon: 'Tag',
      }
      catMap[t.categoryId] = { total: 0, count: 0, category: cat }
    }
    catMap[t.categoryId].total += t.amount
    catMap[t.categoryId].count += 1
  }

  const volumeBasis = filters.flowType === 'income' ? totalInflow : totalOutflow

  const categoryBreakdown: ReportCategorySummary[] = Object.entries(catMap)
    .map(([catId, data]) => ({
      categoryId: catId,
      categoryName: data.category.name,
      categoryColor: data.category.color,
      totalAmount: data.total,
      transactionCount: data.count,
      percentOfTotal: volumeBasis > 0 ? (data.total / volumeBasis) * 100 : 0,
      averageTransaction: data.count > 0 ? data.total / data.count : 0,
    }))
    .sort((a, b) => b.totalAmount - a.totalAmount)

  // 4. Tag Breakdown
  const tagMap: Record<string, { total: number; count: number }> = Object.create(null)

  for (const t of filtered) {
    if (filters.flowType === 'income' ? t.type !== 'income' : t.type !== 'expense') {
      continue
    }
    const tags = t.tags && t.tags.length > 0 ? t.tags : ['untagged']
    for (const tag of tags) {
      if (!tagMap[tag]) {
        tagMap[tag] = { total: 0, count: 0 }
      }
      tagMap[tag].total += t.amount
      tagMap[tag].count += 1
    }
  }

  const tagBreakdown: ReportTagSummary[] = Object.entries(tagMap)
    .map(([tag, data]) => ({
      tag,
      totalAmount: data.total,
      transactionCount: data.count,
      percentOfTotal: volumeBasis > 0 ? (data.total / volumeBasis) * 100 : 0,
    }))
    .sort((a, b) => b.totalAmount - a.totalAmount)

  // 5. Time-Series Aggregation (group by month YYYY-MM or by day)
  const timeMap: Record<string, { inflow: number; outflow: number }> = Object.create(null)

  const span = (Date.parse(filters.endDate) - Date.parse(filters.startDate)) / 86400000
  const daily = span >= 0 && span < 62
  const formatter = new Intl.DateTimeFormat(
    'en-IN',
    daily ? { day: 'numeric', month: 'short' } : { month: 'short', year: '2-digit' },
  )
  const labels = new Map<string, string>()
  function periodLabel(date: string) {
    const key = daily ? date : date.slice(0, 7)
    if (!labels.has(key)) labels.set(key, formatter.format(new Date(date + 'T12:00:00')))
    return labels.get(key)!
  }
  if (daily && filtered.length) {
    for (let i = 0; i <= span; i++)
      timeMap[periodLabel(addDays(filters.startDate, i))] = { inflow: 0, outflow: 0 }
  }
  for (const t of filtered) {
    const monthLabel = periodLabel(t.date)
    if (!timeMap[monthLabel]) {
      timeMap[monthLabel] = { inflow: 0, outflow: 0 }
    }

    if (t.type === 'income') {
      timeMap[monthLabel].inflow += t.amount
    } else if (t.type === 'expense') {
      timeMap[monthLabel].outflow += t.amount
    }
  }

  const timeSeriesData = Object.entries(timeMap).map(([period, data]) => ({
    period,
    inflow: data.inflow,
    outflow: data.outflow,
    net: data.inflow - data.outflow,
  }))

  return {
    totalInflow,
    totalOutflow,
    netSurplus,
    savingsRate,
    transactionCount: new Set(filtered.map((t) => t.id)).size,
    categoryBreakdown,
    tagBreakdown,
    timeSeriesData,
  }
}
