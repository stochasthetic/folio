import { useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { Bell, CalendarDays } from 'lucide-react'
import { FolioStore as store } from '@/lib/store'
import {
  useAccounts,
  useBudgetTree,
  useDebts,
  useGoals,
  useHoldings,
  useSubscriptions,
  useTransactions,
} from '@/lib/queries'
import {
  addDays,
  advance,
  dateKey,
  detectRecurring,
  dueOn,
  estimateMaturity,
  occurrences,
  scheduledChanges,
} from '@/lib/planning'
import { usePrivacy } from '@/lib/privacy'
import { money } from '@/lib/ledgerMath'
import { RecordPaymentModal } from '@/components/modals/RecordPaymentModal'
import { AccountModal } from '@/components/modals/AccountModal'
import type { Account, BudgetTreeItem, DebtRecord, RecurringSubscription, Transaction } from '@/lib/types'

const button =
  'rounded-lg px-3 py-2 text-xs font-semibold border border-border bg-background hover:bg-muted disabled:opacity-50'
const box = 'rounded-2xl p-4 md:p-5 border border-border bg-card space-y-3 min-w-0'
const field = 'w-full bg-background rounded-md border border-border px-2 h-10'
const flatten = (node: BudgetTreeItem): BudgetTreeItem[] => [node, ...node.children.flatMap(flatten)]
const enabled = () => localStorage.getItem('planner-alerts') === 'yes'
function postSchedule(s: RecurringSubscription, until: string, skip = false) {
  const current = store.getSubscriptions().find((item) => item.id === s.id)
  if (!current || current.nextDueDate !== s.nextDueDate) return false
  const { records, nextDueDate } = scheduledChanges(
    s,
    store.getAccounts('all'),
    store.getTransactions('all'),
    until,
  )
  if (!skip && records.length) store.batchAddTransactions(records)
  if (nextDueDate !== s.nextDueDate) store.saveSubscription({ ...s, nextDueDate })
  return nextDueDate !== s.nextDueDate
}

// Re-read persisted schedules on every run. React strict mode, tab focus and reconnect may all fire together.
export function PlannerAutomation() {
  const qc = useQueryClient()
  const { data: subs } = useSubscriptions()
  const { data: tree } = useBudgetTree()
  const { data: accounts } = useAccounts()
  const [error, setError] = useState('')
  useEffect(() => {
    let lastDay = dateKey()
    function run() {
      if (document.hidden) return
      const issues: string[] = []
      let changed = lastDay !== dateKey()
      lastDay = dateKey()
      for (const s of store.getSubscriptions()) {
        if (!s.active || !s.autoRecord || s.nextDueDate > dateKey()) continue
        try {
          if (postSchedule(s, dateKey())) changed = true
        } catch (e) {
          issues.push(s.name + ' · ' + String(e))
        }
      }
      setError(issues.join(', '))
      if (changed) void qc.invalidateQueries()
      if (!enabled() || !('Notification' in window) || Notification.permission !== 'granted') return
      const today = dateKey()
      const due =
        store
          .getSubscriptions()
          .some((s) => occurrences(s, addDays(today, s.reminderDaysBefore ?? 3)).length > 0) ||
        accounts?.some(
          (a) =>
            !a.archived &&
            a.balance < 0 &&
            a.dueDay &&
            dueOn(a.dueDay, today) <= addDays(today, a.dueReminderDays ?? 3),
        )
      const over = tree?.flatMap(flatten).some((b) => b.status === 'warning' || b.status === 'over')
      const key = 'planner-notified'
      if ((due || over) && localStorage.getItem(key) !== today) {
        localStorage.setItem(key, today)
        const title = 'Folio · Review your plan'
        const options = { tag: 'folio-plan', body: 'Check upcoming payments and spending limits in Planner.' }
        if (navigator.serviceWorker?.controller)
          void navigator.serviceWorker.ready
            .then((sw) => sw.showNotification(title, options))
            .catch(() => localStorage.removeItem(key))
        else
          try {
            new Notification(title, options)
          } catch {
            localStorage.removeItem(key)
          }
      }
    }
    run()
    const id = setInterval(run, 60000)
    window.addEventListener('focus', run)
    document.addEventListener('visibilitychange', run)
    return () => {
      clearInterval(id)
      window.removeEventListener('focus', run)
      document.removeEventListener('visibilitychange', run)
    }
  }, [subs, accounts, tree, qc])
  return error ? (
    <p role="alert" className="p-3 text-destructive">
      Scheduled posting failed · {error}
    </p>
  ) : null
}

interface Event {
  date: string
  name: string
  currency: string
  amount: number
  schedule?: RecurringSubscription
  lead?: number
}

function DebtAccount({
  account: a,
  accounts,
  rows,
  edit,
}: {
  account: Account
  accounts: Account[]
  rows: Transaction[]
  edit: () => void
}) {
  const { formatAmount: fmt } = usePrivacy()
  const qc = useQueryClient()
  const loan = a.type === 'loan'
  const current = Math.max(0, -a.balance)
  const [payment, setPayment] = useState('')
  const [interest, setInterest] = useState('')
  const [source, setSource] = useState('')
  const sources = accounts.filter(
    (b) =>
      !b.archived && b.id !== a.id && b.currency === a.currency && b.type !== 'credit' && b.type !== 'loan',
  )
  const estimate = money((current * (a.annualRate || 0)) / 1200)
  const paid = rows
    .filter((t) => t.transferToAccountId === a.id)
    .reduce((n, t) => n + (t.receivedAmount ?? t.amount), 0)
  const charges = rows.filter((t) => t.tags?.includes('interest-' + a.id)).reduce((n, t) => n + t.amount, 0)
  function pay() {
    const accountId = source || sources[0]?.id
    const fee = money(Number(interest)),
      amount = money(Number(payment) - fee)
    if (
      !accountId ||
      !Number.isFinite(amount) ||
      amount < 0 ||
      amount > current ||
      fee < 0 ||
      amount + fee <= 0
    )
      return alert('Check payment and interest. Principal must not exceed the balance.')
    const date = dateKey()
    const base = {
      date,
      accountId,
      currency: a.currency,
      categoryId: '',
      note: a.name + ' payment',
      tags: [],
    }
    const records: Omit<Transaction, 'id'>[] = []
    if (amount) records.push({ ...base, type: 'transfer', transferToAccountId: a.id, amount })
    if (fee)
      records.push({
        ...base,
        type: 'expense',
        amount: fee,
        note: a.name + ' interest',
        tags: ['interest-' + a.id],
      })
    if (
      !confirm(
        'Post ' +
          fmt(amount + fee, a.currency) +
          ' from ' +
          accounts.find((b) => b.id === accountId)?.name +
          '?',
      )
    )
      return
    store.batchAddTransactions(records)
    setPayment('')
    setInterest('')
    void qc.invalidateQueries()
  }
  return (
    <div className={box}>
      <button className="flex justify-between gap-2 w-full text-left font-semibold" onClick={edit}>
        {a.name}
        <span className="text-xs text-primary">Edit</span>
      </button>
      <strong className="text-xl">{fmt(current, a.currency)}</strong> outstanding
      {a.creditLimit ? (
        <div>
          <progress className="w-full" max={a.creditLimit} value={current} />
          {((current * 100) / a.creditLimit).toFixed(1)}% used · {fmt(a.creditLimit, a.currency)} limit
        </div>
      ) : null}
      <p className="text-muted-foreground">
        {a.statementDay ? 'Next statement ' + dueOn(a.statementDay) + ' · ' : ''}
        {a.dueDay ? 'Next due ' + dueOn(a.dueDay) : 'Set a due day to get reminders'}
      </p>
      {loan && (
        <p>
          Recorded principal payments {fmt(paid, a.currency)} · interest {fmt(charges, a.currency)}
          <br />
          Estimated monthly interest {fmt(estimate, a.currency)} at {a.annualRate || 0}% per year.
        </p>
      )}
      <details>
        <summary className="cursor-pointer text-primary font-semibold">Record payment</summary>
        <div className="space-y-2 py-2">
          <label>
            From
            <select
              className={field}
              value={source || sources[0]?.id || ''}
              onChange={(e) => setSource(e.target.value)}
            >
              {sources.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Total paid
            <input
              type="number"
              step=".01"
              min={0}
              className={field}
              value={payment}
              onChange={(e) => setPayment(e.target.value)}
            />
          </label>
          {loan && (
            <label>
              Interest included
              <input
                type="number"
                min={0}
                step=".01"
                className={field}
                value={interest}
                onChange={(e) => setInterest(e.target.value)}
              />
            </label>
          )}
          <button className={button} disabled={!sources.length} onClick={pay}>
            Record payment
          </button>
          {!sources.length && <p>Add a funding account in {a.currency} first.</p>}
        </div>
      </details>
    </div>
  )
}

export default function Planner() {
  const qc = useQueryClient()
  const { data: accounts = [] } = useAccounts()
  const { data: rows = [] } = useTransactions()
  const { data: subs = [] } = useSubscriptions()
  const { data: holdings = [] } = useHoldings()
  const { data: debts = [] } = useDebts()
  const { data: goals = [] } = useGoals()
  const { data: tree = [] } = useBudgetTree()
  const { formatAmount: fmt } = usePrivacy()
  const [editing, setEditing] = useState<Account | null>(null)
  const [debt, setDebt] = useState<DebtRecord | null>(null)
  const [notifications, setNotifications] = useState(enabled)
  const bufferKey = store.getActiveMemberId() + '-' + store.getDefaultCurrency()
  const [draft, setDraft] = useState<{ key: string; value: string }>()
  const reserve =
    draft?.key === bufferKey ? draft.value : String(store.getUserProfile().planningBuffers?.[bufferKey] ?? '')
  const today = dateKey(),
    end = addDays(today, 90)
  const base = store.getDefaultCurrency(),
    rates = store.getRates()
  const missing = new Set<string>()
  const convert = (value: number, currency: string) => {
    if (currency === base) return value
    if (!(rates[currency] > 0)) missing.add(currency)
    return value * (rates[currency] || 0)
  }

  const active = accounts.filter((a) => !a.archived)
  const obligations = active.filter((a) => a.type === 'credit' || a.type === 'loan')
  const liquid = active.filter((a) => !a.excluded && (a.type === 'bank' || a.type === 'cash'))
  const cash = liquid.reduce((n, a) => n + convert(a.balance, a.currency), 0)
  const events: Event[] = []
  const firstDue = new Map<string, string>()
  for (const s of subs) {
    const a = active.find((a) => a.id === s.accountId)
    if (!a || a.excluded) continue
    for (const date of occurrences(s, end)) {
      if (!firstDue.has(s.id)) firstDue.set(s.id, date)
      const internal = s.type === 'transfer' && liquid.some((b) => b.id === s.transferToAccountId)
      events.push({
        name: s.name,
        date,
        currency: a.currency,
        amount: s.type === 'income' ? s.amount : internal ? 0 : -s.amount,
        schedule: s,
        lead: s.reminderDaysBefore,
      })
    }
  }
  for (const a of obligations.filter((a) => !a.excluded && a.balance < 0)) {
    let amount = -a.balance
    if (a.type === 'credit') {
      const scheduled = events
        .filter(
          (e) =>
            e.schedule?.type === 'transfer' &&
            e.schedule.transferToAccountId === a.id &&
            e.date <= (a.dueDay ? dueOn(a.dueDay) : today),
        )
        .reduce((n, e) => n - e.amount, 0)
      events.push({
        name: a.name + ' · full balance',
        date: a.dueDay ? dueOn(a.dueDay) : today,
        currency: a.currency,
        amount: -Math.max(0, amount - scheduled),
        lead: a.dueReminderDays,
      })
    } else if (a.dueDay && a.installment) {
      for (let date = dueOn(a.dueDay); date <= end && amount > 0; date = dueOn(a.dueDay, addDays(date, 1))) {
        const interest = (amount * (a.annualRate || 0)) / 1200
        const payment = Math.min(amount + interest, a.installment)
        if (
          !events.some(
            (e) =>
              e.schedule?.type === 'transfer' && e.schedule.transferToAccountId === a.id && e.date === date,
          )
        )
          events.push({
            name: a.name + ' · installment',
            date,
            currency: a.currency,
            amount: -payment,
            lead: a.dueReminderDays,
          })
        amount -= payment - interest
      }
    }
  }
  for (const d of debts)
    if (!d.settled && d.dueDate && d.dueDate <= end)
      events.push({
        name: d.contactName,
        date: d.dueDate,
        currency: d.currency,
        amount: d.balanceRemaining * (d.type === 'lent' ? 1 : -1),
      })
  for (const goal of goals)
    if (goal.targetDate && goal.targetDate <= end && goal.currentAmount < goal.targetAmount)
      events.push({
        name: goal.title + ' · savings gap',
        date: goal.targetDate,
        currency: goal.currency || base,
        amount: goal.currentAmount - goal.targetAmount,
      })
  const deposits = holdings.filter(
    (h) => h.assetClass === 'fixed_income' && h.maturityDate && active.some((a) => a.id === h.accountId),
  )
  for (const h of deposits)
    if (h.maturityDate! >= today && h.maturityDate! <= end)
      events.push({ name: h.name + ' · maturity', date: h.maturityDate!, currency: h.currency, amount: 0 })
  events.sort((a, b) => a.date.localeCompare(b.date))
  const projection = (days: number, outOnly = false) =>
    events
      .filter((e) => e.date <= addDays(today, days) && (!outOnly || e.amount < 0))
      .reduce((n, e) => n + convert(e.amount, e.currency), cash)
  const safe = projection(30, true) - Math.max(0, Number(reserve))
  const forecast = [30, 60, 90].map((days) => ({ days, total: projection(days) }))
  const alerts = tree
    .flatMap(flatten)
    .filter(
      (b) =>
        b.period !== 'custom' || ((b.customStartDate || '') <= today && (b.customEndDate || '') >= today),
    )
    .filter((b) => b.status === 'warning' || b.status === 'over')
  const candidates = detectRecurring(rows, subs)
  async function toggle() {
    if (
      !notifications &&
      (!('Notification' in window) || (await Notification.requestPermission()) !== 'granted')
    )
      return alert('Notifications are unavailable. Use the in-app calendar.')
    localStorage.setItem('planner-alerts', notifications ? 'no' : 'yes')
    setNotifications(!notifications)
  }
  return (
    <div className="space-y-6 text-sm max-w-5xl mx-auto">
      <header className="flex flex-wrap gap-3 items-center justify-between">
        <h1 className="font-semibold text-2xl">Planner</h1>
        <button className={button} onClick={toggle}>
          <Bell className="inline w-4 h-4 mr-1" />
          {notifications ? 'Disable' : 'Enable'} reminders while open
        </button>
      </header>
      {missing.size > 0 && (
        <p role="alert">Set rates for {[...missing].join(', ')} to include them in projections.</p>
      )}
      <div className="grid md:grid-cols-2 gap-4">
        <section className={box}>
          <p className="uppercase tracking-wider text-xs text-muted-foreground">30-day spending room</p>
          <p className="text-3xl font-bold text-primary">{missing.size ? 'Incomplete' : fmt(safe)}</p>
          <p>
            Bank and cash {fmt(cash)} less known outflows {fmt(cash - projection(30, true))} and your buffer.
          </p>
          <label className="block">
            Extra buffer ({base})
            <input
              type="number"
              min={0}
              step=".01"
              className={field}
              value={reserve}
              placeholder="0"
              onChange={(e) => {
                const value = e.target.value
                setDraft({ key: bufferKey, value })
                store.saveUserProfile({
                  planningBuffers: {
                    ...store.getUserProfile().planningBuffers,
                    [bufferKey]: Math.max(0, Number(value)),
                  },
                })
              }}
            />
          </label>
        </section>
        <section className={box}>
          <h2 className="font-semibold">Projected cash including scheduled income</h2>
          {forecast.map((f) => (
            <div key={f.days} className="flex justify-between">
              <span>In {f.days} days</span>
              <strong>{missing.size ? 'Incomplete' : fmt(f.total)}</strong>
            </div>
          ))}
          <p className="text-xs text-muted-foreground">
            Estimates based on calendar items, including full card balances and goal gaps. Excludes unplanned
            spending. Confirm amounts with your statements.
          </p>
        </section>
      </div>
      {alerts.length > 0 && (
        <section className={box}>
          <h2 className="font-semibold">Spending alerts</h2>
          {alerts.map((b) => (
            <p key={b.id}>
              {b.name} · {b.percentUsed}% of {fmt(b.effectiveLimit)}
            </p>
          ))}
        </section>
      )}
      <section className={box}>
        <h2 className="font-semibold">
          <CalendarDays className="inline mr-2 h-5 w-5" />
          90-day calendar
        </h2>
        <p className="text-xs text-muted-foreground">
          Includes past due items. A reminder appears in amber near each due date.{' '}
          <Link className="text-primary" to="/budgets">
            Manage schedules
          </Link>
        </p>
        {!events.length && <p>No payments or deadlines to show.</p>}
        <div className="max-h-96 overflow-y-auto divide-y divide-border">
          {events.map((e, i) => (
            <div key={i} className="flex items-center gap-3 flex-wrap py-3">
              <time
                className={e.date <= addDays(today, e.lead ?? 3) ? 'text-amber-500' : 'text-muted-foreground'}
              >
                {e.date}
              </time>
              <span className="grow break-all">{e.name}</span>
              <strong>{e.amount ? fmt(e.amount, e.currency) : '—'}</strong>
              {e.schedule && e.date === firstDue.get(e.schedule.id) && !e.schedule.autoRecord && (
                <div className="flex gap-2">
                  {['Record', 'Skip'].map((action) => (
                    <button
                      key={action}
                      className={button}
                      onClick={() => {
                        if (!confirm(action + ' ' + e.name + ' for ' + e.date + '?')) return
                        try {
                          postSchedule(e.schedule!, e.date, action === 'Skip')
                        } catch (error) {
                          alert(String(error))
                        }
                        void qc.invalidateQueries()
                      }}
                    >
                      {action}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      </section>
      <h2 className="text-lg font-semibold">Cards and loans</h2>
      {!obligations.length && (
        <Link to="/accounts" className="block text-primary">
          Add an account with a statement or due day
        </Link>
      )}
      <div className="grid md:grid-cols-2 gap-4">
        {obligations.map((a) => (
          <DebtAccount key={a.id} account={a} accounts={active} rows={rows} edit={() => setEditing(a)} />
        ))}
      </div>
      {deposits.length > 0 && (
        <section className={box}>
          <h2 className="font-semibold">Fixed income</h2>
          {deposits.map((h) => (
            <p key={h.id}>
              {h.name} · matures {h.maturityDate}{' '}
              {h.startDate &&
                h.annualRate != null &&
                '· estimated ' +
                  fmt(
                    estimateMaturity(
                      h.quantity * h.avgCostBasis,
                      h.annualRate,
                      h.startDate,
                      h.maturityDate!,
                      h.compoundsPerYear || 4,
                    ),
                    h.currency,
                  )}
            </p>
          ))}
          <p className="text-muted-foreground text-xs">
            Estimates assume constant rates and reinvestment until maturity.
          </p>
        </section>
      )}
      {debts.length > 0 && (
        <section className={box}>
          <h2 className="font-semibold">Settlement history</h2>
          {debts.map((d) => (
            <details key={d.id}>
              <summary className="cursor-pointer">
                {d.contactName} · {d.type === 'lent' ? 'owes you' : 'you owe'}{' '}
                {fmt(d.balanceRemaining, d.currency)} {d.settled ? '· settled' : ''}
              </summary>
              <div className="space-y-2 my-2 pl-3">
                <p>{d.notes}</p>
                {d.payments.map((p) => (
                  <p key={p.id}>
                    {p.date} · {fmt(p.amount, d.currency)} {p.note}
                  </p>
                ))}
                {!d.settled && (
                  <button className={button} onClick={() => setDebt(d)}>
                    Record settlement
                  </button>
                )}
              </div>
            </details>
          ))}
        </section>
      )}
      {candidates.length > 0 && (
        <section className={box}>
          <h2 className="font-semibold">Possible monthly payments</h2>
          <p className="text-xs text-muted-foreground">
            Same amount and merchant for three consecutive months. Review dates in Budgets after adding a
            reminder.
          </p>
          {candidates.map((t) => (
            <div key={t.id} className="flex items-center gap-2 justify-between">
              <span>
                {t.payee || t.note} · {fmt(t.amount, t.currency)}
              </span>
              <button
                className={button}
                onClick={() => {
                  const s: RecurringSubscription = {
                    id: crypto.randomUUID(),
                    name: t.payee || t.note,
                    categoryId: t.categoryId,
                    accountId: t.accountId,
                    amount: t.amount,
                    billingDay: Number(t.date.slice(-2)),
                    frequency: 'monthly',
                    nextDueDate: t.date,
                    active: true,
                  }
                  do {
                    s.nextDueDate = advance(s)
                  } while (s.nextDueDate < today)
                  store.saveSubscription(s)
                  void qc.invalidateQueries()
                }}
              >
                Add schedule
              </button>
            </div>
          ))}
        </section>
      )}
      <AccountModal open={!!editing} account={editing} onClose={() => setEditing(null)} />
      {debt && <RecordPaymentModal debt={debt} open onClose={() => setDebt(null)} />}
    </div>
  )
}
