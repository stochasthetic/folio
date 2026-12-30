import { money, post, summarize } from '@/lib/ledgerMath'
import { addDays, dateKey } from '@/lib/planning'
import type { Account, CashflowPoint, NetWorthPoint, TimeframeRange, Transaction } from '@/lib/types'

export type DashboardTimeframe = TimeframeRange | 'CUSTOM'

export type AggregationGranularity = 'day' | 'week' | 'month' | 'year'

export interface HistoryPoint extends CashflowPoint, NetWorthPoint {}

export interface CustomHistoryResult {
  points: HistoryPoint[]
  granularity: AggregationGranularity
  error?: string
}

interface DateBucket {
  start: string
  end: string
  label: string
}

const MAX_BUCKETS = 1200

export function isValidDateKey(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const d = new Date(value + 'T12:00:00')
  return Number.isFinite(d.getTime()) && dateKey(d) === value
}

function diffDaysInclusive(start: string, end: string): number {
  const a = Date.parse(start + 'T12:00:00Z')
  const b = Date.parse(end + 'T12:00:00Z')
  return Math.round((b - a) / 86400000) + 1
}

export function pickGranularity(spanDays: number): AggregationGranularity {
  if (spanDays <= 31) return 'day'
  if (spanDays <= 180) return 'week'
  if (spanDays <= 1095) return 'month'
  return 'year'
}

function formatDayLabel(date: string, showYear: boolean): string {
  const d = new Date(date + 'T12:00:00')
  return d.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    ...(showYear ? { year: '2-digit' } : {}),
  })
}

function buildBuckets(startDate: string, endDate: string, granularity: AggregationGranularity): DateBucket[] | null {
  const buckets: DateBucket[] = []
  const showYear = startDate.slice(0, 4) !== endDate.slice(0, 4)

  if (granularity === 'day') {
    for (let cursor = startDate; cursor <= endDate; cursor = addDays(cursor, 1)) {
      if (buckets.length >= MAX_BUCKETS) return null
      buckets.push({
        start: cursor,
        end: cursor,
        label: formatDayLabel(cursor, showYear),
      })
    }
    return buckets
  }

  if (granularity === 'week') {
    const startDayOfWeek = new Date(startDate + 'T12:00:00').getDay()
    const mondayOffset = (startDayOfWeek + 6) % 7
    for (let cursor = addDays(startDate, -mondayOffset); cursor <= endDate; cursor = addDays(cursor, 7)) {
      if (buckets.length >= MAX_BUCKETS) return null
      const sunday = addDays(cursor, 6)
      const start = cursor < startDate ? startDate : cursor
      const end = sunday > endDate ? endDate : sunday
      buckets.push({
        start,
        end,
        label: formatDayLabel(start, showYear),
      })
    }
    return buckets
  }

  if (granularity === 'month') {
    let year = Number(startDate.slice(0, 4))
    let month = Number(startDate.slice(5, 7)) - 1
    while (true) {
      const firstDate = new Date(year, month, 1)
      const first = dateKey(firstDate)
      if (first > endDate) break
      if (buckets.length >= MAX_BUCKETS) return null
      const last = dateKey(new Date(year, month + 1, 0))
      buckets.push({
        start: first < startDate ? startDate : first,
        end: last > endDate ? endDate : last,
        label: firstDate.toLocaleString('en-IN', { month: 'short', year: '2-digit' }),
      })
      month += 1
      if (month > 11) {
        month = 0
        year += 1
      }
    }
    return buckets
  }

  const startYear = Number(startDate.slice(0, 4))
  const endYear = Number(endDate.slice(0, 4))
  if (endYear - startYear + 1 > MAX_BUCKETS) return null
  for (let year = startYear; year <= endYear; year++) {
    const first = `${year}-01-01`
    const last = `${year}-12-31`
    buckets.push({
      start: first < startDate ? startDate : first,
      end: last > endDate ? endDate : last,
      label: String(year),
    })
  }
  return buckets
}

function findBucketIndex(buckets: DateBucket[], date: string): number {
  let lo = 0
  let hi = buckets.length - 1
  while (lo <= hi) {
    const mid = (lo + hi) >> 1
    if (date < buckets[mid].start) hi = mid - 1
    else if (date > buckets[mid].end) lo = mid + 1
    else return mid
  }
  return -1
}

function reverseTransaction(accounts: Account[], t: Transaction) {
  if (t.type !== 'transfer' || accounts.some((a) => a.id === t.transferToAccountId)) {
    post(accounts, t, -1)
  }
}

export function customHistory(
  startDate: string,
  endDate: string,
  accounts: Account[],
  transactions: Transaction[],
  base: string,
  rates: Record<string, number>,
): CustomHistoryResult {
  if (!isValidDateKey(startDate) || !isValidDateKey(endDate)) {
    return { points: [], granularity: 'day', error: 'Choose valid start and end dates.' }
  }
  if (startDate > endDate) {
    return { points: [], granularity: 'day', error: 'Start date must be on or before end date.' }
  }

  const granularity = pickGranularity(diffDaysInclusive(startDate, endDate))
  const buckets = buildBuckets(startDate, endDate, granularity)
  if (!buckets) {
    return { points: [], granularity, error: 'Choose a shorter date range.' }
  }

  const working = accounts.map((a) => ({ ...a }))
  const afterEnd: Transaction[] = []
  const bucketTxs: Transaction[][] = buckets.map(() => [])

  for (const t of transactions) {
    if (!isValidDateKey(t.date)) continue
    if (t.date > endDate) {
      afterEnd.push(t)
    } else if (t.date >= startDate) {
      const idx = findBucketIndex(buckets, t.date)
      if (idx >= 0) bucketTxs[idx].push(t)
    }
  }

  // Rewind balances to end of endDate so subsequent snapshots reflect that date accurately.
  for (const t of afterEnd) {
    if (!working.some((a) => a.id === t.accountId)) continue
    reverseTransaction(working, t)
  }

  const points: HistoryPoint[] = []
  for (let i = buckets.length - 1; i >= 0; i--) {
    const summary = summarize(working, base, rates)
    let income = 0
    let expenses = 0
    for (const t of bucketTxs[i]) {
      const source = working.find((a) => a.id === t.accountId)
      if (!source) continue
      const amount = t.amount * (source.currency === base ? 1 : rates[source.currency] || 0)
      if (t.type === 'income') income += amount
      if (t.type === 'expense') expenses += amount
      reverseTransaction(working, t)
    }
    const label = buckets[i].label
    points.unshift({
      month: label,
      date: label,
      income: money(income),
      expenses: money(expenses),
      net: money(income - expenses),
      netWorth: summary.netWorth,
      assets: summary.totalAssets,
      liabilities: summary.totalLiabilities,
    })
  }

  return { points, granularity }
}

const PRESET_LABELS: Record<TimeframeRange, string> = {
  '1M': '1 Month',
  '3M': '3 Months',
  '6M': '6 Months',
  '1Y': '1 Year',
  YTD: 'YTD',
  ALL: 'All Time',
}

export function timeframeBadgeLabel(
  timeframe: DashboardTimeframe,
  startDate: string,
  endDate: string,
  formatDate: (d: string) => string,
): string {
  if (timeframe !== 'CUSTOM') return PRESET_LABELS[timeframe]
  if (isValidDateKey(startDate) && isValidDateKey(endDate) && startDate <= endDate) {
    return `${formatDate(startDate)} – ${formatDate(endDate)}`
  }
  return 'Custom'
}
