import type { Account, Budget, BudgetTreeItem, Category, RecurringSubscription, Transaction } from './types'

const pad = (n: number) => String(n).padStart(2, '0')
export function dateKey(d = new Date()) {
  return [d.getFullYear(), pad(d.getMonth() + 1), pad(d.getDate())].join('-')
}
export function addDays(date: string, offset: number) {
  const d = new Date(date + 'T12:00:00')
  d.setDate(d.getDate() + offset)
  return dateKey(d)
}

// Never roll a Feb 31 payment into March. Keep the original anchor for March.
function monthDay(date: string, offset: number, day: number) {
  const [y, m] = date.split('-').map(Number)
  const end = new Date(y, m + offset, 0)
  return dateKey(new Date(y, m + offset - 1, Math.min(end.getDate(), Math.max(1, day))))
}
export function dueOn(day: number, from = dateKey()) {
  const next = monthDay(from, 0, day)
  return next < from ? monthDay(from, 1, day) : next
}

export function advance(s: RecurringSubscription, date = s.nextDueDate) {
  const custom = s.frequency === 'custom'
  const n = custom ? Math.max(1, Math.floor(s.customInterval || 1)) : 1
  const unit = custom ? s.customUnit : s.frequency
  if (unit === 'days') return addDays(date, n)
  if (unit === 'weeks' || unit === 'weekly') return addDays(date, n * 7)
  return monthDay(
    date,
    unit === 'years' || unit === 'yearly' ? 12 * n : n,
    s.billingDay || Number(date.slice(-2)),
  )
}

export function occurrences(s: RecurringSubscription, until: string) {
  const dates: string[] = []
  if (!s.active || !s.nextDueDate || !Number.isFinite(Date.parse(s.nextDueDate))) return dates
  for (let d = s.nextDueDate; d <= until;) {
    if (!s.pausedUntil || d >= s.pausedUntil) dates.push(d)
    const next = advance(s, d)
    if (next <= d) break
    d = next
  }
  return dates
}

export function scheduledTransaction(s: RecurringSubscription, account: Account, date: string): Transaction {
  return {
    id: 'scheduled-' + s.id + '-' + date,
    accountId: account.id,
    memberId: account.memberId,
    recurringId: s.id,
    type: s.type || 'expense',
    amount: s.amount,
    currency: account.currency,
    categoryId: s.categoryId,
    date,
    transferToAccountId: s.type === 'transfer' ? s.transferToAccountId : undefined,
    tags: [],
    note: s.name,
  }
}

export function budgetWindow(b: Budget, today = dateKey()) {
  if (b.period === 'custom') return { start: b.customStartDate || today, end: b.customEndDate || today }
  if (b.period === 'weekly') {
    const start = addDays(today, -((new Date(today + 'T12:00:00').getDay() + 6) % 7))
    return { start, end: addDays(start, 6) }
  }
  if (b.period === 'yearly') return { start: today.slice(0, 4) + '-01-01', end: today.slice(0, 4) + '-12-31' }
  const day = b.customStartDay || 1
  const delta = today >= monthDay(today, 0, day) ? 0 : -1
  return { start: monthDay(today, delta, day), end: addDays(monthDay(today, delta + 1, day), -1) }
}

function cycles(b: Budget, from: string, to: string) {
  if (from >= to || b.period === 'custom') return 0
  if (b.period === 'weekly') return Math.round((Date.parse(to) - Date.parse(from)) / 604800000)
  const years = Number(to.slice(0, 4)) - Number(from.slice(0, 4))
  return b.period === 'yearly' ? years : years * 12 + Number(to.slice(5, 7)) - Number(from.slice(5, 7))
}

const matches = (b: Budget, t: Transaction, category: string) => {
  if (b.manual) return t.budgetId === b.id
  if (b.accountIds?.length && !b.accountIds.includes(t.accountId)) return false
  if (b.excludedCategoryIds?.includes(category)) return false
  return (
    t.budgetId === b.id || b.allExpenses || b.categoryId === category || b.categoryIds?.includes(category)
  )
}
const descendants = (node: BudgetTreeItem): BudgetTreeItem[] => [node, ...node.children.flatMap(descendants)]

export function budgetTransactions(
  b: BudgetTreeItem,
  transactions: Transaction[],
  today = dateKey(),
  allTime = false,
): Transaction[] {
  const { start, end } = budgetWindow(b, today)
  const family = descendants(b)
  return transactions
    .flatMap((t) => {
      if (t.type !== 'expense' || (!allTime && (t.date < start || t.date > end))) return []
      if (!b.manual && b.accountIds?.length && !b.accountIds.includes(t.accountId)) return []
      const lines = (t.splits?.length ? t.splits : [t]).filter(
        (line) =>
          (b.manual || !b.excludedCategoryIds?.includes(line.categoryId)) &&
          family.some((node) => matches(node, t, line.categoryId)),
      )
      if (!lines.length) return []
      if (!t.splits?.length) return [t]
      const splits = t.splits.filter((line) => lines.includes(line))
      return [{ ...t, splits, amount: splits.reduce((sum, line) => sum + line.amount, 0) }]
    })
    .sort((a, b) => (b.date + (b.time || '')).localeCompare(a.date + (a.time || '')))
}
export function buildBudgetTree(
  budgets: Budget[],
  categories: Category[],
  transactions: Transaction[],
  today = dateKey(),
): BudgetTreeItem[] {
  const countedAtRoot = new Set<string>()
  const known = new Set(budgets.map((b) => b.id))
  const children = (b: Budget) => budgets.filter((c) => c.parentBudgetId === b.id)
  const build = (b: Budget, trail: string[]): BudgetTreeItem => {
    const cat = categories.find((c) => c.id === b.categoryId)
    const name = b.name || cat?.name || 'Untitled budget'
    const path = [...trail, name]
    const nested = children(b).map((child) => build(child, path))
    const { start, end } = budgetWindow(b, today)
    const since = budgetWindow(b, b.created?.slice(0, 10) || start).start
    const rollover = b.isRolling && !b.autoSumChildren && b.period !== 'custom'
    const family = nested.flatMap(descendants)
    let uniqueRootSpend = 0,
      directSpend = 0,
      totalSpend = 0,
      transactionCount = 0,
      previous = 0
    // A parent uses its own cycle. Count a split only once, even if multiple children match it.
    for (const t of transactions) {
      if (t.type !== 'expense' || t.date > end || (t.date < start && (!rollover || t.date < since))) continue
      if (!b.manual && b.accountIds?.length && !b.accountIds.includes(t.accountId)) continue
      let counted = false
      for (const [index, line] of (t.splits?.length ? t.splits : [t]).entries()) {
        if (!b.manual && b.excludedCategoryIds?.includes(line.categoryId)) continue
        const child = family.some((node) => matches(node, t, line.categoryId))
        if (!child && !matches(b, t, line.categoryId)) continue
        if (t.date < start) previous += line.amount
        else {
          counted = true
          if (!child) directSpend += line.amount
          totalSpend += line.amount
          if (!trail.length && start <= today && today <= end) {
            const key = t.id + ':' + index
            if (!countedAtRoot.has(key)) uniqueRootSpend += line.amount
            countedAtRoot.add(key)
          }
        }
      }
      if (counted) transactionCount++
    }
    const carry = rollover ? cycles(b, since, start) * b.amount - previous : 0
    const effectiveLimit =
      b.autoSumChildren && nested.length
        ? nested.reduce((sum, c) => sum + c.effectiveLimit, 0)
        : Math.max(0, b.amount + carry)
    const percentUsed = effectiveLimit
      ? Math.round((totalSpend * 100) / effectiveLimit)
      : totalSpend
        ? 100
        : 0
    return {
      ...b,
      name,
      path,
      color: b.color || cat?.color || '#3B82F6',
      icon: b.icon || cat?.icon || 'Target',
      uniqueRootSpend,
      directSpend,
      totalSpend,
      transactionCount,
      carry,
      effectiveLimit,
      percentUsed,
      depth: trail.length,
      remaining: effectiveLimit - totalSpend,
      children: nested,
      status:
        percentUsed >= 100
          ? 'over'
          : percentUsed >= (b.alertPercent || 80)
            ? 'warning'
            : effectiveLimit
              ? 'under'
              : 'none',
    }
  }
  return budgets.filter((b) => !b.parentBudgetId || !known.has(b.parentBudgetId)).map((b) => build(b, []))
}

export function inBaseCurrency(
  rows: Transaction[],
  accounts: Account[],
  base: string,
  rates: Record<string, number>,
) {
  const currencies = new Map(accounts.map((a) => [a.id, a.currency]))
  const missing = new Set<string>()
  const transactions: Transaction[] = []
  for (const t of rows) {
    const currency = currencies.get(t.accountId) || t.currency || base
    if (currency === base) {
      transactions.push(t)
      continue
    }
    const rate = rates[currency]
    if (!(rate > 0)) {
      missing.add(currency)
      continue
    }
    transactions.push({
      ...t,
      currency: base,
      amount: t.amount * rate,
      splits: t.splits?.map((line) => ({ ...line, amount: line.amount * rate })),
    })
  }
  return { transactions, missing: [...missing] }
}

export function scheduledChanges(
  s: RecurringSubscription,
  accounts: Account[],
  rows: Transaction[],
  today = dateKey(),
) {
  const account = accounts.find((a) => a.id === s.accountId && !a.archived)
  if (!account) throw Error('Select an active payment account.')
  if (
    s.type === 'transfer' &&
    !accounts.some(
      (a) =>
        !a.archived &&
        a.id === s.transferToAccountId &&
        a.id !== s.accountId &&
        a.currency === account.currency,
    )
  )
    throw Error('Check the transfer destination.')
  const dates = occurrences(s, today)
  const ids = new Set(rows.map((t) => t.id))
  const linked = new Set(rows.filter((t) => t.recurringId === s.id).map((t) => t.date))
  const records = dates
    .map((date) => ({ ...scheduledTransaction(s, account, date), created: date + 'T00:00:00.000Z' }))
    .filter((t) => !ids.has(t.id) && !linked.has(t.date))
  return { records, nextDueDate: dates.length ? advance(s, dates.at(-1)) : s.nextDueDate }
}

export function detectRecurring(rows: Transaction[], existing: RecurringSubscription[]) {
  const grouped = new Map<string, Transaction[]>()
  for (const tx of rows) {
    if (tx.type !== 'expense' || tx.recurringId) continue
    const name = (tx.payee || tx.note).trim().toLowerCase()
    if (!name || existing.some((s) => s.accountId === tx.accountId && s.name.toLowerCase() === name)) continue
    const key = JSON.stringify([tx.accountId, tx.amount, name])
    if (!grouped.has(key)) grouped.set(key, [])
    grouped.get(key)!.push(tx)
  }
  const suggestions: Transaction[] = []
  for (const group of grouped.values()) {
    if (group.length < 3) continue
    const [a, b, c] = group.sort((x, y) => y.date.localeCompare(x.date))
    const monthly = (x: string, y: string) =>
      Math.abs(Date.parse(x) - Date.parse(monthDay(y, 1, Number(y.slice(-2))))) <= 3 * 86400000
    if (monthly(a.date, b.date) && monthly(b.date, c.date)) suggestions.push(a)
  }
  return suggestions
}

export function estimateMaturity(
  principal: number,
  rate: number,
  start: string,
  end: string,
  frequency: number,
) {
  const years = (Date.parse(end) - Date.parse(start)) / 31557600000
  return principal * Math.pow(1 + rate / (frequency * 100), years * frequency)
}

export function budgetTotals(tree: BudgetTreeItem[], today = dateKey()) {
  const active = tree.filter((b) => {
    const { start, end } = budgetWindow(b, today)
    return start <= today && today <= end
  })
  const totalAllocated = active.reduce((sum, b) => sum + b.effectiveLimit, 0)
  const totalSpent = active.reduce((sum, b) => sum + b.uniqueRootSpend, 0)
  const overlaps = active.some((b) => b.totalSpend > b.uniqueRootSpend + 0.001)
  const totalMonthlyBudget = active
    .filter((b) => b.period === 'monthly' && (!b.customStartDay || b.customStartDay === 1))
    .reduce((sum, b) => sum + b.effectiveLimit, 0)
  const available = active.reduce((sum, b) => sum + Math.max(0, b.remaining), 0)
  return { active, totalAllocated, totalSpent, overlaps, totalMonthlyBudget, available }
}
