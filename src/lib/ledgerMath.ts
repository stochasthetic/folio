import type { Account, Transaction, TimeframeRange } from './types'

export const money = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100
export function localDate(date = new Date()) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
}
export function post(accounts: Account[], t: Transaction, direction: 1 | -1) {
  if (
    !Number.isFinite(t.amount) ||
    t.amount <= 0 ||
    Math.abs(t.amount * 100 - Math.round(t.amount * 100)) > 0.00001
  )
    throw Error('Enter a positive amount with up to two decimal places.')
  const from = accounts.find((a) => a.id === t.accountId)
  if (!from) throw Error('Choose an existing account.')
  if (t.type === 'transfer') {
    const to = accounts.find((a) => a.id === t.transferToAccountId)
    if (!to || to === from) throw Error('Choose a different destination account.')
    const received = t.receivedAmount ?? (to.currency === from.currency ? t.amount : NaN)
    if (
      !Number.isFinite(received) ||
      received <= 0 ||
      Math.abs(received * 100 - Math.round(received * 100)) > 0.00001
    )
      throw Error('Enter the amount received.')
    if (to.currency === from.currency && received !== t.amount)
      throw Error('Same-currency transfers must balance.')
    to.balance = money(to.balance + direction * received)
  }
  from.balance = money(from.balance + direction * (t.type === 'income' ? t.amount : -t.amount))
}

export function summarize(accounts: Account[], base: string, rates: Record<string, number>) {
  let totalAssets = 0,
    totalLiabilities = 0
  const missing = new Set<string>()
  for (const a of accounts) {
    if (a.excluded || a.archived) continue
    const rate = a.currency === base ? 1 : rates[a.currency]
    if (!(rate > 0)) {
      missing.add(a.currency)
      continue
    }
    const value = a.balance * rate
    if (value < 0) totalLiabilities -= value
    else totalAssets += value
  }
  return {
    totalAssets: money(totalAssets),
    totalLiabilities: money(totalLiabilities),
    netWorth: money(totalAssets - totalLiabilities),
    missing: [...missing],
  }
}

export function history(
  range: TimeframeRange,
  accounts: Account[],
  transactions: Transaction[],
  base: string,
  rates: Record<string, number>,
) {
  const now = new Date(),
    start = now.getFullYear() * 12 + now.getMonth()
  const first = transactions.reduce(
    (m, t) => Math.min(m, Number(t.date.slice(0, 4)) * 12 + Number(t.date.slice(5, 7)) - 1),
    start,
  )
  const count = {
    '1M': 1,
    '3M': 3,
    '6M': 6,
    '1Y': 12,
    YTD: now.getMonth() + 1,
    ALL: Math.min(1200, start - first + 1),
  }[range]
  const months = new Map<string, Transaction[]>()
  for (const t of transactions) {
    const key = t.date.slice(0, 7)
    if (!months.has(key)) months.set(key, [])
    months.get(key)!.push(t)
  }
  const result = []
  for (let i = 0; i < count; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
    const month = d.toLocaleString('en-IN', { month: 'short', year: '2-digit' })
    const summary = summarize(accounts, base, rates)
    let income = 0,
      expenses = 0
    for (const t of months.get(localDate(d).slice(0, 7)) || []) {
      const source = accounts.find((a) => a.id === t.accountId)
      if (!source) continue
      const amount = t.amount * (source.currency === base ? 1 : rates[source.currency] || 0)
      if (t.type === 'income') income += amount
      if (t.type === 'expense') expenses += amount
      if (t.type !== 'transfer' || accounts.some((a) => a.id === t.transferToAccountId)) post(accounts, t, -1)
    }
    result.unshift({
      month,
      date: month,
      income: money(income),
      expenses: money(expenses),
      net: money(income - expenses),
      netWorth: summary.netWorth,
      assets: summary.totalAssets,
      liabilities: summary.totalLiabilities,
    })
  }
  return result
}
