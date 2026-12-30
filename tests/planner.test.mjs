import { buildReportCsv } from '../src/lib/csv/reportExport.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  advance,
  budgetWindow,
  budgetTransactions,
  budgetTotals,
  buildBudgetTree,
  dateKey,
  detectRecurring,
  dueOn,
  estimateMaturity,
  inBaseCurrency,
  occurrences,
  scheduledChanges,
} from '../src/lib/planning.ts'
import { computeReportSummary, getPresetDateRange } from '../src/lib/analytics/engine.ts'

const account = { id: 'a', name: 'Daily', type: 'bank', currency: 'INR' }
const schedule = {
  id: 's',
  name: 'Bus pass',
  accountId: 'a',
  categoryId: 'travel',
  amount: 250,
  frequency: 'monthly',
  billingDay: 31,
  nextDueDate: '2026-01-31',
  active: true,
}
const budget = { id: 'b', period: 'monthly', categoryId: 'travel', amount: 500 }
const row = {
  id: 'r',
  type: 'expense',
  accountId: 'a',
  categoryId: 'travel',
  amount: 300,
  date: '2026-02-15',
  note: 'Transit',
  tags: [],
}
const dimension = { mode: 'include', selected: [] }
const filters = {
  flowType: 'all',
  categories: dimension,
  tags: dimension,
  budgets: dimension,
  accounts: dimension,
}
const split = {
  ...row,
  splits: [
    { categoryId: 'travel', amount: 220 },
    { categoryId: 'meals', amount: 80 },
  ],
}

test('month anchors clamp and recover, with leap years', () => {
  assert.equal(dueOn(31, '2028-02-26'), '2028-02-29')
  assert.deepEqual(occurrences(schedule, '2026-04-30'), [
    '2026-01-31',
    '2026-02-28',
    '2026-03-31',
    '2026-04-30',
  ])
  assert.equal(
    advance({ ...schedule, frequency: 'custom', customUnit: 'weeks', customInterval: 2 }),
    '2026-02-14',
  )
  assert.deepEqual(occurrences({ ...schedule, active: false }, '2026-04-30'), [])
})

test('recurring catch-up skips paused dates and is idempotent on retries', () => {
  const skipped = { ...schedule, pausedUntil: '2026-02-25' }
  const { records, nextDueDate } = scheduledChanges(skipped, [account], [], '2026-03-31')
  assert.deepEqual(
    records.map((r) => r.date),
    ['2026-02-28', '2026-03-31'],
  )
  assert.equal(nextDueDate, '2026-04-30')
  assert.equal(scheduledChanges(skipped, [account], records, '2026-03-31').records.length, 0)
  assert.throws(() =>
    scheduledChanges({ ...skipped, type: 'transfer', transferToAccountId: 'a' }, [account], [], '2026-02-25'),
  )
})

test('calendar and reporting windows use local dates', () => {
  const d = new Date(2026, 1, 3)
  assert.equal(dateKey(d), '2026-02-03')
  assert.deepEqual(getPresetDateRange('this_month', d), { startDate: '2026-02-01', endDate: '2026-02-28' })
  assert.deepEqual(budgetWindow({ ...budget, customStartDay: 31 }, '2026-02-28'), {
    start: '2026-02-28',
    end: '2026-03-30',
  })
  assert.deepEqual(budgetWindow({ ...budget, period: 'weekly' }, '2026-02-15'), {
    start: '2026-02-09',
    end: '2026-02-15',
  })
})

test('budget carries previous unspent balance forward once and respects exclusions', () => {
  const root = {
    ...budget,
    created: '2026-01-04',
    isRolling: true,
    allExpenses: true,
    excludedCategoryIds: ['meals'],
    accountIds: ['a'],
    alertPercent: 25,
  }
  const [out] = buildBudgetTree(
    [root],
    [],
    [{ ...row, id: 'before', date: '2026-01-25' }, split, { ...row, id: 'other', accountId: 'z' }],
    row.date,
  )
  assert.equal(out.effectiveLimit, 700)
  assert.equal(out.totalSpend, 220)
  assert.equal(out.status, 'warning')
})

test('nested and overlapping limits count each transaction line once in total spend', () => {
  const roots = buildBudgetTree(
    [budget, { ...budget, id: 'child', parentBudgetId: 'b' }, { ...budget, id: 'c', allExpenses: true }],
    [],
    [split],
    row.date,
  )
  assert.equal(roots[0].totalSpend, 220)
  assert.equal(roots[1].totalSpend, 300)
  const totals = budgetTotals(roots, row.date)
  assert.equal(totals.totalSpent, 300)
  assert.equal(totals.overlaps, true)
})

test('mixed-currency reports convert splits, exclude transfers and flag absent rates', () => {
  const { transactions, missing } = inBaseCurrency(
    [split, { ...row, accountId: 'x', currency: 'CAD' }, { ...row, id: 'transfer', type: 'transfer' }],
    [account],
    'USD',
    { INR: 0.01 },
  )
  const result = computeReportSummary(transactions, [], [], filters)
  assert.deepEqual(missing, ['CAD'])
  assert.equal(result.transactionCount, 1)
  assert.equal(result.totalOutflow, 3)
  assert.equal(result.categoryBreakdown[0].totalAmount, 2.2)
})

test('recurring detection requires three consecutive months, excludes tracked schedules', () => {
  const rows = ['2026-02-28', '2026-03-31', '2026-04-30'].map((date) => ({ ...row, date }))
  assert.equal(detectRecurring(rows, []).length, 1)
  assert.equal(detectRecurring(rows.slice(1), []).length, 0)
  assert.equal(detectRecurring(rows, [{ ...schedule, name: row.note }]).length, 0)
  assert.ok(Math.abs(estimateMaturity(1000, 10, '2026-01-01', '2027-01-01', 1) - 1100) < 0.1)
})

test('manual budgets ignore unassigned matches and keep available funds independent of exhausted rollover', () => {
  const main = { ...budget, manual: true }
  const other = { ...main, id: 'other', isRolling: true, created: '2026-01-01' }
  const items = [
    { ...row, id: 'past', budgetId: 'other', date: '2026-01-15', amount: 1200 },
    { ...row, id: 'assigned', budgetId: 'b', amount: 240.5 },
    { ...row, id: 'outside', budgetId: 'other', amount: 50 },
    row,
  ]
  const tree = buildBudgetTree([main, other], [], items, row.date)
  const totals = budgetTotals(tree, row.date)
  assert.equal(tree[0].totalSpend, 240.5)
  assert.equal(tree[1].carry, -700)
  assert.equal(tree[1].effectiveLimit, 0)
  assert.equal(tree[1].remaining, -50)
  assert.equal(totals.available, 259.5)
  assert.equal(totals.totalSpent, 290.5)
  assert.equal(totals.overlaps, false)
})

test('people filters match whole names across split transactions, in either mode', () => {
  const items = [
    { ...split, payee: 'Sam, ALI' },
    { ...row, id: 'other', payee: 'Samira', amount: 25 },
  ]
  const spend = (mode, name) =>
    computeReportSummary(items, [], [], { ...filters, people: { mode, selected: [name] } }).totalOutflow
  assert.equal(spend('include', 'sam'), 300)
  assert.equal(spend('exclude', 'ali'), 25)
})

test('budget detail matches tree totals for manual, parent and partial split rows', () => {
  const budgets = [
    { ...budget, categoryId: undefined },
    { ...budget, id: 'child', parentBudgetId: 'b' },
    { ...budget, id: 'manual', manual: true },
  ]
  const rows = [
    split,
    { ...row, id: 'tagged', budgetId: 'manual', categoryId: 'other' },
    { ...row, id: 'old', date: '2025-03-02' },
  ]
  const tree = buildBudgetTree(budgets, [], rows, row.date)
  for (const b of [...tree, ...tree[0].children]) {
    const details = budgetTransactions(b, rows, row.date)
    assert.equal(details.length, b.transactionCount)
    assert.equal(
      details.reduce((sum, t) => sum + t.amount, 0),
      b.totalSpend,
    )
  }
  assert.equal(budgetTransactions(tree[0], rows, row.date)[0].amount, 220)
  assert.equal(budgetTransactions(tree[0], rows, row.date, true).length, 2)
  assert.equal(budgetTransactions(tree[1], rows, row.date)[0].id, 'tagged')
  assert.equal(split.amount, 300)
})

test('report CSV exports matching split amounts and protects formula-like text', () => {
  const result = buildReportCsv({
    transactions:[{...split,note:'=1+1',budgetId:'b'}, {...row,id:'other',date:'2025-01-01'}],
    filters:{...filters,preset:'custom',startDate:'2026-02-01',endDate:'2026-02-28',categories:{...dimension,selected:['travel']}},
    baseCurrency:'INR',rates:{},accounts:[account],categories:[],budgets:[{...budget,name:'Transit',manual:true}]
  })
  assert.equal(result.rowCount,1)
  assert.equal(result.csv.charCodeAt(0),0xfeff)
  assert.ok(result.csv.includes('220'))
  assert.ok(result.csv.includes('Transit'))
  assert.ok(result.csv.includes("'=1+1"))
})
