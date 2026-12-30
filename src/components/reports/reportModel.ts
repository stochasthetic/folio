import { addDays, budgetTotals, budgetWindow, buildBudgetTree, dateKey } from '@/lib/planning'
import { language } from '@/lib/language'
import {
  matchesBudgetFilter,
  matchesPeopleFilter,
  type ReportFilters,
  type reportRows,
} from '@/lib/analytics/engine'
import type {
  Account,
  Budget,
  BudgetTreeItem,
  Category,
  FinancialGoal,
  Transaction,
} from '@/lib/types'

export type ReportId = 'monthly' | 'category' | 'budget' | 'cashflow' | 'goal' | 'statement'

export type ReportRow = ReturnType<typeof reportRows>[number]

export interface ReportMeta {
  id: ReportId
  title: string
  subtitle: string
  shortLabel: string
}

export const REPORT_CATALOG: ReportMeta[] = [
  {
    id: 'monthly',
    shortLabel: 'Monthly',
    title: 'Monthly Summary',
    subtitle: 'Month-by-month income, expenses, net surplus, and savings rate',
  },
  {
    id: 'category',
    shortLabel: 'Categories',
    title: 'Category Breakdown',
    subtitle: 'Ranked spending or income distribution with averages and labels',
  },
  {
    id: 'budget',
    shortLabel: 'Budgets',
    title: 'Budget Performance',
    subtitle: 'Cycle limits, actual spend, rollover, and utilization status',
  },
  {
    id: 'cashflow',
    shortLabel: 'Cash Flow',
    title: 'Cash Flow Analysis',
    subtitle: 'Inflow vs outflow trends, cumulative net flow, and top sources',
  },
  {
    id: 'goal',
    shortLabel: 'Goals',
    title: 'Goal Progress',
    subtitle: 'Current funding, target deadlines, and required monthly pace',
  },
  {
    id: 'statement',
    shortLabel: 'Statements',
    title: 'Account Statements',
    subtitle: 'Chronological ledger including transfers, debits, and credits',
  },
]

export function isValidDateRange(filters: ReportFilters): boolean {
  return (
    Boolean(filters.startDate) &&
    Boolean(filters.endDate) &&
    Number.isFinite(Date.parse(filters.startDate)) &&
    Number.isFinite(Date.parse(filters.endDate)) &&
    filters.endDate >= filters.startDate
  )
}

const dateFormatCache = new Map<string, Intl.DateTimeFormat>()
const monthFormatCache = new Map<string, Intl.DateTimeFormat>()
const dayMonthFormatCache = new Map<string, Intl.DateTimeFormat>()
const shortDateStringCache = new Map<string, string>()
const MAX_DATE_STRING_CACHE = 2000

function getCachedFormatter(
  cache: Map<string, Intl.DateTimeFormat>,
  locale: string,
  options: Intl.DateTimeFormatOptions,
): Intl.DateTimeFormat {
  let fmt = cache.get(locale)
  if (!fmt) {
    fmt = new Intl.DateTimeFormat(locale, options)
    cache.set(locale, fmt)
  }
  return fmt
}

function compareStrings(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0
}

export function formatShortDate(date: string): string {
  if (!date) return '—'
  const locale = language()
  const cacheKey = `${locale}|${date}`
  const cached = shortDateStringCache.get(cacheKey)
  if (cached !== undefined) return cached

  const normalized = date.length === 10 ? `${date}T12:00:00` : date
  const ms = Date.parse(normalized)
  if (!Number.isFinite(ms)) return '—'

  const formatted = getCachedFormatter(dateFormatCache, locale, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(ms))

  if (shortDateStringCache.size >= MAX_DATE_STRING_CACHE) {
    shortDateStringCache.clear()
  }
  shortDateStringCache.set(cacheKey, formatted)
  return formatted
}

export function formatMonthKey(ym: string): string {
  const ms = Date.parse(`${ym}-01T12:00:00`)
  if (!Number.isFinite(ms)) return ym
  return getCachedFormatter(monthFormatCache, language(), {
    month: 'short',
    year: 'numeric',
  }).format(new Date(ms))
}

function formatDayMonth(date: string): string {
  const ms = Date.parse(`${date}T12:00:00`)
  if (!Number.isFinite(ms)) return date
  return getCachedFormatter(dayMonthFormatCache, language(), {
    day: 'numeric',
    month: 'short',
  }).format(new Date(ms))
}

export function describeActiveFilters(
  filters: ReportFilters,
  categories: Category[],
  accounts: Account[],
  budgets: Budget[],
): string[] {
  const parts: string[] = []
  if (filters.flowType !== 'all') {
    parts.push(`Flow: ${filters.flowType}`)
  }
  if (filters.accounts.selected.length > 0) {
    const names = filters.accounts.selected
      .map((id) => accounts.find((a) => a.id === id)?.name || id)
      .slice(0, 3)
    const suffix = filters.accounts.selected.length > 3 ? ` +${filters.accounts.selected.length - 3}` : ''
    parts.push(`${filters.accounts.mode === 'exclude' ? 'Excl.' : 'Incl.'} accounts: ${names.join(', ')}${suffix}`)
  }
  if (filters.categories.selected.length > 0) {
    const names = filters.categories.selected
      .map((id) => categories.find((c) => c.id === id)?.name || id)
      .slice(0, 3)
    const suffix =
      filters.categories.selected.length > 3 ? ` +${filters.categories.selected.length - 3}` : ''
    parts.push(`${filters.categories.mode === 'exclude' ? 'Excl.' : 'Incl.'} categories: ${names.join(', ')}${suffix}`)
  }
  if (filters.budgets.selected.length > 0) {
    const names = filters.budgets.selected
      .map((id) => budgets.find((b) => b.id === id)?.name || id)
      .slice(0, 3)
    const suffix = filters.budgets.selected.length > 3 ? ` +${filters.budgets.selected.length - 3}` : ''
    parts.push(`${filters.budgets.mode === 'exclude' ? 'Excl.' : 'Incl.'} budgets: ${names.join(', ')}${suffix}`)
  }
  if (filters.tags.selected.length > 0) {
    const labels = filters.tags.selected.slice(0, 3).map((t) => `#${t}`)
    const suffix = filters.tags.selected.length > 3 ? ` +${filters.tags.selected.length - 3}` : ''
    parts.push(`${filters.tags.mode === 'exclude' ? 'Excl.' : 'Incl.'} labels: ${labels.join(', ')}${suffix}`)
  }
  if (filters.people && filters.people.selected.length > 0) {
    const names = filters.people.selected.slice(0, 3)
    const suffix = filters.people.selected.length > 3 ? ` +${filters.people.selected.length - 3}` : ''
    parts.push(`${filters.people.mode === 'exclude' ? 'Excl.' : 'Incl.'} people: ${names.join(', ')}${suffix}`)
  }
  return parts
}

export interface MonthlySummaryRow {
  monthKey: string
  label: string
  income: number
  expense: number
  net: number
  savingsRate: number | null
  txCount: number
  topCategory: string
  topCategoryColor: string
  deltaNet: number | null
}

export interface MonthlySummaryModel {
  rows: MonthlySummaryRow[]
  chartRows: MonthlySummaryRow[]
  totalIncome: number
  totalExpense: number
  netSurplus: number
  savingsRate: number | null
  txCount: number
  activeMonths: number
  avgMonthlyIncome: number
  avgMonthlyExpense: number
}

export function buildMonthlySummaryModel(rows: ReportRow[], categories: Category[]): MonthlySummaryModel {
  const catLookup = new Map(categories.map((c) => [c.id, c]))
  const buckets = new Map<
    string,
    { income: number; expense: number; txIds: Set<string>; expenseByCat: Map<string, number>; incomeByCat: Map<string, number> }
  >()
  const allTxIds = new Set<string>()
  let totalIncome = 0
  let totalExpense = 0

  for (const row of rows) {
    allTxIds.add(row.id)
    const ym = row.date.slice(0, 7)
    let bucket = buckets.get(ym)
    if (!bucket) {
      bucket = {
        income: 0,
        expense: 0,
        txIds: new Set(),
        expenseByCat: new Map(),
        incomeByCat: new Map(),
      }
      buckets.set(ym, bucket)
    }
    bucket.txIds.add(row.id)
    if (row.type === 'income') {
      bucket.income += row.amount
      totalIncome += row.amount
      bucket.incomeByCat.set(row.categoryId, (bucket.incomeByCat.get(row.categoryId) || 0) + row.amount)
    } else if (row.type === 'expense') {
      bucket.expense += row.amount
      totalExpense += row.amount
      bucket.expenseByCat.set(row.categoryId, (bucket.expenseByCat.get(row.categoryId) || 0) + row.amount)
    }
  }

  const orderedKeys = [...buckets.keys()].sort(compareStrings)
  let prevNet: number | null = null
  const chronological: MonthlySummaryRow[] = orderedKeys.map((monthKey) => {
    const bucket = buckets.get(monthKey)!
    const net = bucket.income - bucket.expense
    const savingsRate = bucket.income > 0 ? Math.round((net / bucket.income) * 100) : null
    const dominantMap = bucket.expenseByCat.size > 0 ? bucket.expenseByCat : bucket.incomeByCat
    let topCatId: string | undefined
    let topCatAmount = -Infinity
    for (const [cid, amt] of dominantMap) {
      if (amt > topCatAmount) {
        topCatAmount = amt
        topCatId = cid
      }
    }
    const topCat = topCatId ? catLookup.get(topCatId) : undefined
    const deltaNet = prevNet === null ? null : net - prevNet
    prevNet = net
    return {
      monthKey,
      label: formatMonthKey(monthKey),
      income: bucket.income,
      expense: bucket.expense,
      net,
      savingsRate,
      txCount: bucket.txIds.size,
      topCategory: topCatId ? topCat?.name || 'Uncategorized' : '—',
      topCategoryColor: topCat?.color || '#64748B',
      deltaNet,
    }
  })

  const activeMonths = chronological.length
  const netSurplus = totalIncome - totalExpense
  return {
    rows: [...chronological].reverse(),
    chartRows: chronological,
    totalIncome,
    totalExpense,
    netSurplus,
    savingsRate: totalIncome > 0 ? Math.round((netSurplus / totalIncome) * 100) : null,
    txCount: allTxIds.size,
    activeMonths,
    avgMonthlyIncome: activeMonths > 0 ? totalIncome / activeMonths : 0,
    avgMonthlyExpense: activeMonths > 0 ? totalExpense / activeMonths : 0,
  }
}

export interface CategoryBreakdownItem {
  categoryId: string
  categoryName: string
  parentName?: string
  color: string
  total: number
  percentOfTotal: number
  txCount: number
  average: number
  largest: number
}

export interface TagBreakdownItem {
  tag: string
  total: number
  percentOfTotal: number
  txCount: number
}

export interface CategoryBreakdownModel {
  flow: 'expense' | 'income'
  total: number
  txCount: number
  items: CategoryBreakdownItem[]
  tags: TagBreakdownItem[]
  topCategory: CategoryBreakdownItem | null
}

export function buildCategoryBreakdownModel(
  rows: ReportRow[],
  categories: Category[],
  flow: 'expense' | 'income',
): CategoryBreakdownModel {
  const catLookup = new Map(categories.map((c) => [c.id, c]))
  const catMap = new Map<string, { total: number; txIds: Set<string>; lineCount: number; largest: number }>()
  const tagMap = new Map<string, { total: number; txIds: Set<string> }>()
  const allTxIds = new Set<string>()
  let total = 0

  for (const row of rows) {
    if (row.type !== flow) continue
    total += row.amount
    allTxIds.add(row.id)

    let cEntry = catMap.get(row.categoryId)
    if (!cEntry) {
      cEntry = { total: 0, txIds: new Set(), lineCount: 0, largest: 0 }
      catMap.set(row.categoryId, cEntry)
    }
    cEntry.total += row.amount
    cEntry.txIds.add(row.id)
    cEntry.lineCount += 1
    if (row.amount > cEntry.largest) cEntry.largest = row.amount

    const txTags = row.tags?.length ? row.tags : ['untagged']
    for (const tag of txTags) {
      let tEntry = tagMap.get(tag)
      if (!tEntry) {
        tEntry = { total: 0, txIds: new Set() }
        tagMap.set(tag, tEntry)
      }
      tEntry.total += row.amount
      tEntry.txIds.add(row.id)
    }
  }

  const items: CategoryBreakdownItem[] = [...catMap.entries()]
    .map(([categoryId, data]) => {
      const cat = catLookup.get(categoryId)
      const parent = cat?.parentId ? catLookup.get(cat.parentId) : undefined
      return {
        categoryId,
        categoryName: cat?.name || 'Uncategorized',
        parentName: parent?.name,
        color: cat?.color || '#64748B',
        total: data.total,
        percentOfTotal: total > 0 ? (data.total / total) * 100 : 0,
        txCount: data.txIds.size,
        average: data.lineCount > 0 ? data.total / data.lineCount : 0,
        largest: data.largest,
      }
    })
    .sort((a, b) => b.total - a.total)

  const tags: TagBreakdownItem[] = [...tagMap.entries()]
    .map(([tag, data]) => ({
      tag,
      total: data.total,
      percentOfTotal: total > 0 ? (data.total / total) * 100 : 0,
      txCount: data.txIds.size,
    }))
    .sort((a, b) => b.total - a.total)

  return {
    flow,
    total,
    txCount: allTxIds.size,
    items,
    tags,
    topCategory: items[0] ?? null,
  }
}

export interface FlattenedBudgetRow {
  item: BudgetTreeItem
  depth: number
  windowStart: string
  windowEnd: string
  isActiveAtAnchor: boolean
}

export interface BudgetPerformanceModel {
  anchorDate: string
  rows: FlattenedBudgetRow[]
  totalAllocated: number
  totalSpent: number
  totalRemaining: number
  overallPercent: number | null
  overBudgetCount: number
  warningCount: number
  underCount: number
  overlaps: boolean
  budgetFilterApplied: boolean
}

export function buildBudgetPerformanceModel(
  budgets: Budget[],
  categories: Category[],
  transactions: Transaction[],
  filters: ReportFilters,
): BudgetPerformanceModel {
  const today = dateKey()
  const anchorDate =
    isValidDateRange(filters) && filters.preset !== 'all_time' && filters.endDate <= today
      ? filters.endDate
      : today

  const tree = buildBudgetTree(budgets, categories, transactions, anchorDate)
  const totals = budgetTotals(tree, anchorDate)
  const selected = filters.budgets.selected
  const budgetFilterApplied = selected.length > 0

  const matchesBudgetFilter = (id: string) => {
    if (!budgetFilterApplied) return true
    const hit = selected.includes(id)
    return filters.budgets.mode === 'include' ? hit : !hit
  }

  const rows: FlattenedBudgetRow[] = []
  const visit = (nodes: BudgetTreeItem[], depth: number) => {
    for (const item of nodes) {
      const { start, end } = budgetWindow(item, anchorDate)
      if (matchesBudgetFilter(item.id)) {
        rows.push({
          item,
          depth,
          windowStart: start,
          windowEnd: end,
          isActiveAtAnchor: start <= anchorDate && anchorDate <= end,
        })
      }
      if (item.children.length > 0) {
        visit(item.children, matchesBudgetFilter(item.id) ? depth + 1 : depth)
      }
    }
  }
  visit(tree, 0)

  const totalAllocated = budgetFilterApplied
    ? rows.reduce((sum, r) => sum + r.item.effectiveLimit, 0)
    : totals.totalAllocated
  const totalSpent = budgetFilterApplied
    ? rows.reduce((sum, r) => sum + r.item.totalSpend, 0)
    : totals.totalSpent

  return {
    anchorDate,
    rows,
    totalAllocated,
    totalSpent,
    totalRemaining: budgetFilterApplied ? rows.reduce((sum,r)=>sum+Math.max(0,r.item.remaining),0) : totals.available,
    overallPercent: totalAllocated > 0 ? Math.round((totalSpent / totalAllocated) * 100) : null,
    overBudgetCount: rows.filter((r) => r.item.status === 'over').length,
    warningCount: rows.filter((r) => r.item.status === 'warning').length,
    underCount: rows.filter((r) => r.item.status === 'under').length,
    overlaps: budgetFilterApplied ? rows.length > 1 : totals.overlaps,
    budgetFilterApplied,
  }
}

export interface CashFlowSeriesPoint {
  key: string
  label: string
  inflow: number
  outflow: number
  net: number
  cumulativeNet: number
}

export interface CashFlowSourceRow {
  label: string
  amount: number
  percent: number
  txCount: number
}

export interface CashFlowModel {
  granularity: 'daily' | 'monthly'
  flowBasis: 'expense' | 'income'
  totalInflow: number
  totalOutflow: number
  netCashFlow: number
  savingsRate: number | null
  incomeExpenseRatio: number | null
  spanDays: number
  avgDailyInflow: number
  avgDailyOutflow: number
  avgMonthlyOutflow: number
  largestInflow: { amount: number; label: string; date: string } | null
  largestOutflow: { amount: number; label: string; date: string } | null
  positivePeriods: number
  negativePeriods: number
  series: CashFlowSeriesPoint[]
  byAccount: CashFlowSourceRow[]
  byPayee: CashFlowSourceRow[]
  byPlace: CashFlowSourceRow[]
  txCount: number
}

export function buildCashFlowModel(
  rows: ReportRow[],
  filters: ReportFilters,
  accounts: Account[],
): CashFlowModel {
  const validRange = isValidDateRange(filters)
  const rawSpan = validRange
    ? Math.max(1, Math.round((Date.parse(filters.endDate) - Date.parse(filters.startDate)) / 86400000) + 1)
    : 0
  const granularity: 'daily' | 'monthly' = validRange && rawSpan <= 62 ? 'daily' : 'monthly'

  let totalInflow = 0
  let totalOutflow = 0
  let largestInflow: CashFlowModel['largestInflow'] = null
  let largestOutflow: CashFlowModel['largestOutflow'] = null
  const allTxIds = new Set<string>()

  const buckets = new Map<string, { inflow: number; outflow: number }>()
  if (granularity === 'daily' && validRange && rows.length > 0) {
    for (let i = 0; i < rawSpan; i++) {
      buckets.set(addDays(filters.startDate, i), { inflow: 0, outflow: 0 })
    }
  }

  const flowBasis: 'expense' | 'income' = filters.flowType === 'income' ? 'income' : 'expense'
  const accMap = new Map<string, { amount: number; txIds: Set<string> }>()
  const payeeMap = new Map<string, { amount: number; txIds: Set<string> }>()
  const placeMap = new Map<string, { amount: number; txIds: Set<string> }>()
  const accNames = new Map(accounts.map((a) => [a.id, a.name]))

  for (const row of rows) {
    allTxIds.add(row.id)
    const key = granularity === 'daily' ? row.date : row.date.slice(0, 7)
    let bucket = buckets.get(key)
    if (!bucket) {
      bucket = { inflow: 0, outflow: 0 }
      buckets.set(key, bucket)
    }

    if (row.type === 'income') {
      totalInflow += row.amount
      bucket.inflow += row.amount
      if (!largestInflow || row.amount > largestInflow.amount) {
        largestInflow = {
          amount: row.amount,
          label: row.payee || row.note || 'Income',
          date: row.date,
        }
      }
    } else if (row.type === 'expense') {
      totalOutflow += row.amount
      bucket.outflow += row.amount
      if (!largestOutflow || row.amount > largestOutflow.amount) {
        largestOutflow = {
          amount: row.amount,
          label: row.payee || row.note || 'Expense',
          date: row.date,
        }
      }
    }

    if (row.type === flowBasis) {
      const accLabel = accNames.get(row.accountId) || 'Unknown account'
      const payeeLabel = row.payee?.trim() || 'Unspecified'
      const placeLabel = row.place?.trim() || 'Unspecified'
      for (const [map, label] of [
        [accMap, accLabel],
        [payeeMap, payeeLabel],
        [placeMap, placeLabel],
      ] as const) {
        let entry = map.get(label)
        if (!entry) {
          entry = { amount: 0, txIds: new Set() }
          map.set(label, entry)
        }
        entry.amount += row.amount
        entry.txIds.add(row.id)
      }
    }
  }

  let running = 0
  let positivePeriods = 0
  let negativePeriods = 0
  const series: CashFlowSeriesPoint[] = [...buckets.entries()]
    .sort((a, b) => compareStrings(a[0], b[0]))
    .map(([key, val]) => {
      const net = val.inflow - val.outflow
      running += net
      if (net > 0) positivePeriods += 1
      else if (net < 0) negativePeriods += 1
      const label = granularity === 'daily' ? formatDayMonth(key) : formatMonthKey(key)
      return {
        key,
        label,
        inflow: val.inflow,
        outflow: val.outflow,
        net,
        cumulativeNet: running,
      }
    })

  const basisTotal = flowBasis === 'income' ? totalInflow : totalOutflow
  const toSourceRows = (map: Map<string, { amount: number; txIds: Set<string> }>): CashFlowSourceRow[] =>
    [...map.entries()]
      .map(([label, d]) => ({
        label,
        amount: d.amount,
        percent: basisTotal > 0 ? (d.amount / basisTotal) * 100 : 0,
        txCount: d.txIds.size,
      }))
      .sort((a, b) => b.amount - a.amount)

  const effectiveDays =
    filters.preset === 'all_time' && series.length > 0
      ? Math.max(1, series.length * (granularity === 'daily' ? 1 : 30.44))
      : Math.max(1, rawSpan)
  const netCashFlow = totalInflow - totalOutflow

  return {
    granularity,
    flowBasis,
    totalInflow,
    totalOutflow,
    netCashFlow,
    savingsRate: totalInflow > 0 ? Math.round((netCashFlow / totalInflow) * 100) : null,
    incomeExpenseRatio: totalOutflow > 0 ? totalInflow / totalOutflow : null,
    spanDays: effectiveDays,
    avgDailyInflow: totalInflow / effectiveDays,
    avgDailyOutflow: totalOutflow / effectiveDays,
    avgMonthlyOutflow: (totalOutflow / effectiveDays) * 30.44,
    largestInflow,
    largestOutflow,
    positivePeriods,
    negativePeriods,
    series,
    byAccount: toSourceRows(accMap),
    byPayee: toSourceRows(payeeMap),
    byPlace: toSourceRows(placeMap),
    txCount: allTxIds.size,
  }
}

export interface GoalProgressItem {
  goal: FinancialGoal
  currency: string
  percent: number
  nativeRemaining: number
  daysRemaining: number | null
  requiredMonthlyPace: number | null
  status: 'achieved' | 'past_due' | 'in_progress' | 'unfunded'
  linkedAccountName?: string
  missingRate: boolean
}

export interface GoalProgressModel {
  items: GoalProgressItem[]
  totalSaved: number
  totalTarget: number
  totalRemaining: number
  overallPercent: number | null
  achievedCount: number
  pastDueCount: number
  activeCount: number
  missingCurrencies: string[]
}

export function buildGoalProgressModel(
  goals: FinancialGoal[],
  accounts: Account[],
  defaultCurrency: string,
  rates: Record<string, number>,
  today = dateKey(),
): GoalProgressModel {
  const accNames = new Map(accounts.map((a) => [a.id, a.name]))
  const missingSet = new Set<string>()
  let totalSaved = 0
  let totalTarget = 0
  let achievedCount = 0
  let pastDueCount = 0
  let activeCount = 0

  const items: GoalProgressItem[] = goals.map((goal) => {
    const currency = (goal.currency || defaultCurrency).toUpperCase()
    const rate = currency === defaultCurrency.toUpperCase() ? 1 : rates[currency]
    const missingRate = !(rate > 0)
    if (missingRate) missingSet.add(currency)
    else {
      totalSaved += goal.currentAmount * rate
      totalTarget += goal.targetAmount * rate
    }

    const percent =
      goal.targetAmount > 0 ? Math.min(100, Math.round((goal.currentAmount / goal.targetAmount) * 100)) : 0
    const nativeRemaining = Math.max(0, goal.targetAmount - goal.currentAmount)
    const isAchieved = goal.targetAmount > 0 && goal.currentAmount >= goal.targetAmount
    const hasTargetDate = Boolean(goal.targetDate) && Number.isFinite(Date.parse(goal.targetDate))
    const daysRemaining = hasTargetDate
      ? Math.round((Date.parse(`${goal.targetDate}T12:00:00`) - Date.parse(`${today}T12:00:00`)) / 86400000)
      : null
    const requiredMonthlyPace =
      !isAchieved && nativeRemaining > 0 && daysRemaining !== null && daysRemaining > 0
        ? nativeRemaining / Math.max(1 / 30.44, daysRemaining / 30.44)
        : null

    let status: GoalProgressItem['status']
    if (isAchieved) {
      status = 'achieved'
      achievedCount += 1
    } else if (daysRemaining !== null && daysRemaining < 0) {
      status = 'past_due'
      pastDueCount += 1
    } else if (goal.currentAmount <= 0) {
      status = 'unfunded'
      activeCount += 1
    } else {
      status = 'in_progress'
      activeCount += 1
    }

    return {
      goal,
      currency,
      percent,
      nativeRemaining,
      daysRemaining,
      requiredMonthlyPace,
      status,
      linkedAccountName: goal.linkedAccountId ? accNames.get(goal.linkedAccountId) : undefined,
      missingRate,
    }
  })

  const totalRemaining = Math.max(0, totalTarget - totalSaved)
  return {
    items: items.sort((a, b) => {
      const rank = { past_due: 0, in_progress: 1, unfunded: 2, achieved: 3 }
      return rank[a.status] - rank[b.status] || a.goal.targetDate.localeCompare(b.goal.targetDate)
    }),
    totalSaved,
    totalTarget,
    totalRemaining,
    overallPercent:
      missingSet.size === 0 && totalTarget > 0 ? Math.round((totalSaved / totalTarget) * 100) : null,
    achievedCount,
    pastDueCount,
    activeCount,
    missingCurrencies: [...missingSet],
  }
}

export interface AccountStatementLine {
  id: string
  date: string
  time?: string
  description: string
  payee?: string
  counterpartyLabel?: string
  accountName: string
  categoryName: string
  categoryColor: string
  tags: string[]
  type: 'income' | 'expense' | 'transfer_in' | 'transfer_out' | 'transfer_internal'
  debit: number
  credit: number
  signedDelta: number
  runningNet: number
  splitCount: number
  crossCurrency: boolean
}

export interface AccountPeriodSummary {
  account: Account
  credits: number
  debits: number
  transfersIn: number
  transfersOut: number
  netChange: number
  txCount: number
}

export interface AccountStatementModel {
  eligibleAccounts: Account[]
  selectedAccount: Account | null
  lines: AccountStatementLine[]
  accountSummaries: AccountPeriodSummary[]
  totalCredits: number
  totalDebits: number
  totalTransfersIn: number
  totalTransfersOut: number
  netChange: number
  txCount: number
  hasCrossCurrencyTransfer: boolean
  hasNarrowingFilters: boolean
}

export function buildAccountStatementModel(
  transactions: Transaction[],
  accounts: Account[],
  categories: Category[],
  filters: ReportFilters,
  selectedAccountId: string,
): AccountStatementModel {
  const accLookup = new Map(accounts.map((a) => [a.id, a]))
  const catLookup = new Map(categories.map((c) => [c.id, c]))

  const selectedAccountIds = new Set(filters.accounts.selected)
  const isAccountAllowed = (id: string) => {
    if (selectedAccountIds.size === 0) return true
    const hit = selectedAccountIds.has(id)
    return filters.accounts.mode === 'include' ? hit : !hit
  }

  const eligibleAccounts = accounts.filter((a) => isAccountAllowed(a.id))
  const eligibleIds = new Set(eligibleAccounts.map((a) => a.id))
  const selectedAccount =
    selectedAccountId !== 'all' ? eligibleAccounts.find((a) => a.id === selectedAccountId) ?? null : null

  const selectedCategoryIds = new Set(filters.categories.selected)
  const selectedTagSet = new Set(filters.tags.selected)
  const hasBudgetFilter = filters.budgets.selected.length > 0
  const hasPeopleFilter = Boolean(filters.people && filters.people.selected.length > 0)

  const matchesSecondaryFilters = (tx: Transaction) => {
    if (selectedCategoryIds.size > 0) {
      let hit = false
      if (tx.splits?.length) {
        for (const s of tx.splits) {
          if (selectedCategoryIds.has(s.categoryId)) {
            hit = true
            break
          }
        }
      } else {
        hit = selectedCategoryIds.has(tx.categoryId)
      }
      if (filters.categories.mode === 'include' && !hit) return false
      if (filters.categories.mode === 'exclude' && hit) return false
    }
    if (selectedTagSet.size > 0) {
      let hit = false
      if (tx.tags?.length) {
        for (const tag of tx.tags) {
          if (selectedTagSet.has(tag)) {
            hit = true
            break
          }
        }
      }
      if (filters.tags.mode === 'include' && !hit) return false
      if (filters.tags.mode === 'exclude' && hit) return false
    }
    if (hasBudgetFilter && !matchesBudgetFilter(tx, filters.budgets)) return false
    if (hasPeopleFilter && !matchesPeopleFilter(tx.payee, filters.people)) return false
    return true
  }

  const hasNarrowingFilters =
    selectedCategoryIds.size > 0 ||
    selectedTagSet.size > 0 ||
    hasBudgetFilter ||
    hasPeopleFilter

  // Per-account summaries across eligible accounts in date range
  const summaryMap = new Map<string, AccountPeriodSummary>()
  for (const acc of eligibleAccounts) {
    summaryMap.set(acc.id, {
      account: acc,
      credits: 0,
      debits: 0,
      transfersIn: 0,
      transfersOut: 0,
      netChange: 0,
      txCount: 0,
    })
  }

  const relevantTxs: Transaction[] = []
  const startDate = filters.startDate
  const endDate = filters.endDate
  const targetAccountId = selectedAccount?.id

  for (const tx of transactions) {
    if (startDate && tx.date < startDate) continue
    if (endDate && tx.date > endDate) continue
    if (!matchesSecondaryFilters(tx)) continue

    const src = summaryMap.get(tx.accountId)
    const dst = tx.transferToAccountId ? summaryMap.get(tx.transferToAccountId) : undefined
    if (tx.type === 'income' && src) {
      src.credits += tx.amount
      src.netChange += tx.amount
      src.txCount += 1
    } else if (tx.type === 'expense' && src) {
      src.debits += tx.amount
      src.netChange -= tx.amount
      src.txCount += 1
    } else if (tx.type === 'transfer') {
      if (src) {
        src.transfersOut += tx.amount
        src.netChange -= tx.amount
        src.txCount += 1
      }
      if (dst) {
        dst.transfersIn += tx.amount
        dst.netChange += tx.amount
        dst.txCount += 1
      }
    }

    if (targetAccountId) {
      if (
        tx.accountId === targetAccountId ||
        (tx.type === 'transfer' && tx.transferToAccountId === targetAccountId)
      ) {
        relevantTxs.push(tx)
      }
    } else if (
      eligibleIds.has(tx.accountId) ||
      (tx.type === 'transfer' && tx.transferToAccountId && eligibleIds.has(tx.transferToAccountId))
    ) {
      relevantTxs.push(tx)
    }
  }

  // Chronological lines for the selected view using fast ISO code-unit compare
  relevantTxs.sort((a, b) => {
    const d = compareStrings(a.date, b.date)
    if (d !== 0) return d
    const t = compareStrings(a.time || '', b.time || '')
    if (t !== 0) return t
    const c = compareStrings(a.created || '', b.created || '')
    if (c !== 0) return c
    return compareStrings(a.id, b.id)
  })

  let runningNet = 0
  let totalCredits = 0
  let totalDebits = 0
  let totalTransfersIn = 0
  let totalTransfersOut = 0
  let hasCrossCurrencyTransfer = false

  const lines: AccountStatementLine[] = relevantTxs.map((tx) => {
    const srcAcc = accLookup.get(tx.accountId)
    const dstAcc = tx.transferToAccountId ? accLookup.get(tx.transferToAccountId) : undefined
    const cat = catLookup.get(tx.categoryId)
    const crossCurrency = Boolean(
      tx.type === 'transfer' && srcAcc && dstAcc && srcAcc.currency !== dstAcc.currency,
    )
    if (crossCurrency) hasCrossCurrencyTransfer = true

    let type: AccountStatementLine['type'] = 'expense'
    let debit = 0
    let credit = 0
    let signedDelta = 0
    let counterpartyLabel: string | undefined
    let accountName = srcAcc?.name || 'Unknown account'

    if (tx.type === 'income') {
      type = 'income'
      credit = tx.amount
      signedDelta = tx.amount
      totalCredits += tx.amount
    } else if (tx.type === 'expense') {
      type = 'expense'
      debit = tx.amount
      signedDelta = -tx.amount
      totalDebits += tx.amount
    } else if (tx.type === 'transfer') {
      if (selectedAccount) {
        if (tx.accountId === selectedAccount.id) {
          type = 'transfer_out'
          debit = tx.amount
          signedDelta = -tx.amount
          totalTransfersOut += tx.amount
          counterpartyLabel = `To ${dstAcc?.name || 'another account'}`
          accountName = selectedAccount.name
        } else {
          type = 'transfer_in'
          credit = tx.amount
          signedDelta = tx.amount
          totalTransfersIn += tx.amount
          counterpartyLabel = `From ${srcAcc?.name || 'another account'}`
          accountName = selectedAccount.name
        }
      } else {
        const srcIn = eligibleIds.has(tx.accountId)
        const dstIn = Boolean(tx.transferToAccountId && eligibleIds.has(tx.transferToAccountId))
        if (srcIn && dstIn) {
          type = 'transfer_internal'
          counterpartyLabel = `${srcAcc?.name || 'Source'} → ${dstAcc?.name || 'Destination'}`
          accountName = 'Internal transfer'
          // Both legs are in scope, so net across the selected account set is 0
          signedDelta = 0
        } else if (srcIn) {
          type = 'transfer_out'
          debit = tx.amount
          signedDelta = -tx.amount
          totalTransfersOut += tx.amount
          counterpartyLabel = `To ${dstAcc?.name || 'external account'}`
          accountName = srcAcc?.name || 'Source'
        } else {
          type = 'transfer_in'
          credit = tx.amount
          signedDelta = tx.amount
          totalTransfersIn += tx.amount
          counterpartyLabel = `From ${srcAcc?.name || 'external account'}`
          accountName = dstAcc?.name || 'Destination'
        }
      }
    }

    runningNet += signedDelta
    const description =
      tx.note?.trim() ||
      tx.payee?.trim() ||
      (tx.type === 'transfer' ? counterpartyLabel || 'Account transfer' : cat?.name || 'Transaction')

    return {
      id: tx.id,
      date: tx.date,
      time: tx.time,
      description,
      payee: tx.payee,
      counterpartyLabel,
      accountName,
      categoryName: tx.type === 'transfer' ? 'Transfer' : tx.splits?.length ? `Split (${tx.splits.length})` : cat?.name || 'Uncategorized',
      categoryColor: tx.type === 'transfer' ? 'var(--transfer)' : cat?.color || '#64748B',
      tags: tx.tags || [],
      type,
      debit,
      credit,
      signedDelta,
      runningNet,
      splitCount: tx.splits?.length || 0,
      crossCurrency,
    }
  })

  return {
    eligibleAccounts,
    selectedAccount,
    lines,
    accountSummaries: [...summaryMap.values()].filter((s) => s.txCount > 0 || s.account.balance !== 0),
    totalCredits,
    totalDebits,
    totalTransfersIn,
    totalTransfersOut,
    netChange: totalCredits + totalTransfersIn - totalDebits - totalTransfersOut,
    txCount: lines.length,
    hasCrossCurrencyTransfer,
    hasNarrowingFilters,
  }
}

export function countMatchingBudgets(budgets: Budget[], filters: ReportFilters): number {
  const selected = filters.budgets.selected
  if (selected.length === 0) return budgets.length
  const selectedSet = new Set(selected)
  let count = 0
  for (const b of budgets) {
    const hit = selectedSet.has(b.id)
    if (filters.budgets.mode === 'include' ? hit : !hit) count += 1
  }
  return count
}

export type ActiveReportModel =
  | { id: 'monthly'; model: MonthlySummaryModel }
  | { id: 'category'; model: CategoryBreakdownModel }
  | { id: 'budget'; model: BudgetPerformanceModel }
  | { id: 'cashflow'; model: CashFlowModel }
  | { id: 'goal'; model: GoalProgressModel }
  | { id: 'statement'; model: AccountStatementModel }

export interface ReportCsvContext {
  defaultCurrency: string
  validRange: boolean
  startDate: string
  endDate: string
  activeFilters: string[]
  generatedLabel: string
}

type CsvCell = string | number | boolean | null | undefined

function roundCsvNumber(value: number | null | undefined, digits = 2): number | '' {
  if (value === null || value === undefined || !Number.isFinite(value)) return ''
  return Number(value.toFixed(digits))
}

function quoteCsvCell(input: CsvCell): string {
  if (input === null || input === undefined) return '""'
  if (typeof input === 'number') {
    return Number.isFinite(input) ? String(input) : '""'
  }
  const value = String(input)
  // Guard against spreadsheet formula injection on text values (matches store.ts)
  const safe = /^\s*[=+@-]/.test(value) ? `'${value}` : value
  return `"${safe.replaceAll('"', '""')}"`
}

function csvRow(cells: CsvCell[]): string {
  return cells.map(quoteCsvCell).join(',')
}

function slugPart(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '') || 'all'
}

export function buildReportCsv(
  active: ActiveReportModel,
  ctx: ReportCsvContext,
): { filename: string; content: string } {
  const meta = REPORT_CATALOG.find((r) => r.id === active.id) || REPORT_CATALOG[0]
  const lines: string[] = []

  const periodLabel =
    active.id === 'budget'
      ? `Active cycles anchored to ${active.model.anchorDate}`
      : active.id === 'goal'
        ? 'Current snapshot'
        : ctx.validRange
          ? `${ctx.startDate} to ${ctx.endDate}`
          : 'Invalid date range'

  lines.push(csvRow(['Report', meta.title]))
  lines.push(csvRow(['Generated', ctx.generatedLabel]))
  lines.push(csvRow(['Base currency', ctx.defaultCurrency]))
  lines.push(csvRow(['Period', periodLabel]))
  if (active.id === 'statement') {
    const accountLabel = active.model.selectedAccount
      ? `${active.model.selectedAccount.name} (${active.model.selectedAccount.currency})`
      : `All scoped accounts (${active.model.eligibleAccounts.length})`
    lines.push(csvRow(['Account', accountLabel]))
  }
  lines.push(
    csvRow([
      'Active filters',
      ctx.activeFilters.length > 0 ? ctx.activeFilters.join('; ') : 'None',
    ]),
  )

  let filenameSuffix: string
  if (active.id === 'budget') {
    filenameSuffix = active.model.anchorDate
  } else if (active.id === 'goal') {
    filenameSuffix = dateKey()
  } else if (ctx.validRange) {
    filenameSuffix = `${ctx.startDate}_to_${ctx.endDate}`
  } else {
    filenameSuffix = dateKey()
  }

  switch (active.id) {
    case 'monthly': {
      const { model } = active
      lines.push('')
      lines.push(
        csvRow([
          'Month Key',
          'Month',
          'Income',
          'Expenses',
          'Net',
          'MoM Change',
          'Savings Rate (%)',
          'Top Category',
          'Transactions',
        ]),
      )
      for (const row of model.rows) {
        lines.push(
          csvRow([
            row.monthKey,
            row.label,
            roundCsvNumber(row.income),
            roundCsvNumber(row.expense),
            roundCsvNumber(row.net),
            row.deltaNet === null ? '' : roundCsvNumber(row.deltaNet),
            row.savingsRate === null ? '' : row.savingsRate,
            row.topCategory,
            row.txCount,
          ]),
        )
      }
      lines.push(
        csvRow([
          'TOTAL',
          `${model.activeMonths} active months`,
          roundCsvNumber(model.totalIncome),
          roundCsvNumber(model.totalExpense),
          roundCsvNumber(model.netSurplus),
          '',
          model.savingsRate === null ? '' : model.savingsRate,
          '',
          model.txCount,
        ]),
      )
      break
    }

    case 'category': {
      const { model } = active
      lines.push(csvRow(['Flow', model.flow]))
      lines.push('')
      lines.push(
        csvRow([
          'Rank',
          'Category',
          'Parent Category',
          'Flow',
          'Amount',
          'Share (%)',
          'Transactions',
          'Average',
          'Largest',
        ]),
      )
      model.items.forEach((item, idx) => {
        lines.push(
          csvRow([
            idx + 1,
            item.categoryName,
            item.parentName || '',
            model.flow,
            roundCsvNumber(item.total),
            roundCsvNumber(item.percentOfTotal, 1),
            item.txCount,
            roundCsvNumber(item.average),
            roundCsvNumber(item.largest),
          ]),
        )
      })
      lines.push(
        csvRow([
          'TOTAL',
          `${model.items.length} categories`,
          '',
          model.flow,
          roundCsvNumber(model.total),
          model.total > 0 ? 100 : 0,
          model.txCount,
          '',
          '',
        ]),
      )
      if (model.tags.length > 0) {
        lines.push('')
        lines.push(csvRow(['Label Breakdown']))
        lines.push(csvRow(['Label', 'Amount', 'Share (%)', 'Transactions']))
        for (const tag of model.tags) {
          lines.push(
            csvRow([
              tag.tag,
              roundCsvNumber(tag.total),
              roundCsvNumber(tag.percentOfTotal, 1),
              tag.txCount,
            ]),
          )
        }
      }
      break
    }

    case 'budget': {
      const { model } = active
      if (model.overlaps) {
        lines.push(
          csvRow([
            'Overlap note',
            model.budgetFilterApplied
              ? 'Filtered budget totals sum displayed rows directly; overlapping budgets may double-count expenses.'
              : 'Root budgets overlap; headline spent deduplicates root expenses.',
          ]),
        )
      }
      lines.push('')
      lines.push(
        csvRow([
          'Budget',
          'Depth',
          'Period',
          'Rollover',
          'Window Start',
          'Window End',
          'Spent',
          'Limit',
          'Remaining',
          'Utilization (%)',
          'Status',
          'Transactions',
        ]),
      )
      for (const { item, depth, windowStart, windowEnd } of model.rows) {
        lines.push(
          csvRow([
            item.name,
            depth,
            item.period,
            item.isRolling ? 'Yes' : 'No',
            windowStart,
            windowEnd,
            roundCsvNumber(item.totalSpend),
            roundCsvNumber(item.effectiveLimit),
            roundCsvNumber(item.remaining),
            item.percentUsed,
            item.status,
            item.transactionCount,
          ]),
        )
      }
      lines.push(
        csvRow([
          'TOTAL',
          '',
          '',
          '',
          '',
          '',
          roundCsvNumber(model.totalSpent),
          roundCsvNumber(model.totalAllocated),
          model.overlaps ? '' : roundCsvNumber(model.totalRemaining),
          model.overallPercent === null ? '' : model.overallPercent,
          `${model.overBudgetCount} over / ${model.warningCount} warn / ${model.underCount} under`,
          '',
        ]),
      )
      break
    }

    case 'cashflow': {
      const { model } = active
      lines.push(csvRow(['Granularity', model.granularity]))
      lines.push(csvRow(['Source basis', model.flowBasis]))
      lines.push('')
      lines.push(csvRow(['Period Key', 'Period', 'Inflow', 'Outflow', 'Net', 'Cumulative Net']))
      for (const pt of model.series) {
        lines.push(
          csvRow([
            pt.key,
            pt.label,
            roundCsvNumber(pt.inflow),
            roundCsvNumber(pt.outflow),
            roundCsvNumber(pt.net),
            roundCsvNumber(pt.cumulativeNet),
          ]),
        )
      }
      lines.push(
        csvRow([
          'TOTAL',
          `${model.series.length} periods`,
          roundCsvNumber(model.totalInflow),
          roundCsvNumber(model.totalOutflow),
          roundCsvNumber(model.netCashFlow),
          roundCsvNumber(model.netCashFlow),
        ]),
      )
      lines.push('')
      lines.push(csvRow(['Source Breakdown', model.flowBasis]))
      lines.push(csvRow(['Dimension', 'Name', 'Amount', 'Share (%)', 'Transactions']))
      for (const [dim, rows] of [
        ['account', model.byAccount],
        ['payee', model.byPayee],
        ['place', model.byPlace],
      ] as const) {
        for (const r of rows) {
          lines.push(
            csvRow([dim, r.label, roundCsvNumber(r.amount), roundCsvNumber(r.percent, 1), r.txCount]),
          )
        }
      }
      break
    }

    case 'goal': {
      const { model } = active
      if (model.missingCurrencies.length > 0) {
        lines.push(
          csvRow([
            'Missing FX rates',
            `Excluded from combined base-currency totals: ${model.missingCurrencies.join(', ')}`,
          ]),
        )
      }
      lines.push('')
      lines.push(
        csvRow([
          'Goal',
          'Category',
          'Currency',
          'Saved',
          'Target',
          'Remaining',
          'Progress (%)',
          'Target Date',
          'Days Remaining',
          'Required Monthly Pace',
          'Status',
          'Linked Account',
          'Missing FX Rate',
        ]),
      )
      for (const item of model.items) {
        lines.push(
          csvRow([
            item.goal.title,
            item.goal.category.replace('_', ' '),
            item.currency,
            roundCsvNumber(item.goal.currentAmount),
            roundCsvNumber(item.goal.targetAmount),
            roundCsvNumber(item.nativeRemaining),
            item.percent,
            item.goal.targetDate || '',
            item.daysRemaining === null ? '' : item.daysRemaining,
            item.requiredMonthlyPace === null ? '' : roundCsvNumber(item.requiredMonthlyPace),
            item.status,
            item.linkedAccountName || '',
            item.missingRate ? 'Yes' : 'No',
          ]),
        )
      }
      lines.push(
        csvRow([
          'TOTAL (Base Currency, excl. missing FX)',
          '',
          ctx.defaultCurrency,
          roundCsvNumber(model.totalSaved),
          roundCsvNumber(model.totalTarget),
          roundCsvNumber(model.totalRemaining),
          model.overallPercent === null ? '' : model.overallPercent,
          '',
          '',
          '',
          `${model.achievedCount} achieved / ${model.activeCount} active / ${model.pastDueCount} past due`,
          '',
          model.missingCurrencies.join('; '),
        ]),
      )
      break
    }

    case 'statement': {
      const { model } = active
      if (model.hasNarrowingFilters) {
        lines.push(
          csvRow([
            'Statement scope note',
            'Active category, budget, label, or people filters are narrowing statement rows.',
          ]),
        )
      }
      if (model.hasCrossCurrencyTransfer) {
        lines.push(
          csvRow([
            'Currency note',
            'Includes cross-currency transfers converted to base currency.',
          ]),
        )
      }
      if (!model.selectedAccount && model.accountSummaries.length > 0) {
        lines.push('')
        lines.push(csvRow(['Account Summary']))
        lines.push(
          csvRow([
            'Account',
            'Currency',
            'Credits',
            'Debits',
            'Transfers In',
            'Transfers Out',
            'Period Net',
            'Live Balance',
            'Transactions',
          ]),
        )
        for (const s of model.accountSummaries) {
          lines.push(
            csvRow([
              s.account.name,
              s.account.currency,
              roundCsvNumber(s.credits),
              roundCsvNumber(s.debits),
              roundCsvNumber(s.transfersIn),
              roundCsvNumber(s.transfersOut),
              roundCsvNumber(s.netChange),
              roundCsvNumber(s.account.balance),
              s.txCount,
            ]),
          )
        }
      }
      lines.push('')
      lines.push(csvRow(['Statement Ledger']))
      lines.push(
        csvRow([
          'Date',
          'Time',
          'Description',
          'Payee',
          'Counterparty',
          'Account',
          'Category',
          'Tags',
          'Type',
          'Debit',
          'Credit',
          'Signed Delta',
          'Running Net',
          'Split Lines',
          'Cross Currency',
        ]),
      )
      for (const line of model.lines) {
        lines.push(
          csvRow([
            line.date,
            line.time || '',
            line.description,
            line.payee || '',
            line.counterpartyLabel || '',
            line.accountName,
            line.categoryName,
            line.tags.join('; '),
            line.type,
            line.debit > 0 ? roundCsvNumber(line.debit) : 0,
            line.credit > 0 ? roundCsvNumber(line.credit) : 0,
            roundCsvNumber(line.signedDelta),
            roundCsvNumber(line.runningNet),
            line.splitCount,
            line.crossCurrency ? 'Yes' : 'No',
          ]),
        )
      }
      const lastRunningNet = model.lines.length > 0 ? model.lines[model.lines.length - 1].runningNet : 0
      lines.push(
        csvRow([
          'TOTAL',
          '',
          `${model.txCount} statement entries`,
          '',
          '',
          '',
          '',
          '',
          '',
          roundCsvNumber(model.totalDebits + model.totalTransfersOut),
          roundCsvNumber(model.totalCredits + model.totalTransfersIn),
          roundCsvNumber(model.netChange),
          roundCsvNumber(lastRunningNet),
          '',
          model.hasCrossCurrencyTransfer ? 'Yes' : 'No',
        ]),
      )
      break
    }
  }

  const acctSlug =
    active.id === 'statement' && active.model.selectedAccount
      ? `-${slugPart(active.model.selectedAccount.name)}`
      : ''

  return {
    filename: `folio-report-${active.id}${acctSlug}-${slugPart(filenameSuffix)}.csv`,
    content: lines.join('\r\n'),
  }
}
