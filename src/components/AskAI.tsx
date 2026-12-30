import { useRef, useState, useSyncExternalStore } from 'react'
import { ArrowUp, Sparkles } from 'lucide-react'
import { useTransactions, useCategories, useAccounts, useBudgetTree } from '@/lib/queries'
import { askLocal, interpret, localModels, subscribe, snapshot, syncInfo } from '@/lib/sync'
import { usePrivacy } from '@/lib/privacy'
import { useCurrency } from '@/lib/currency'
import { resolveQuestion, period, type Plan } from '@/lib/chat'
import { localDate } from '@/lib/ledgerMath'
import { insights } from '../../server/insights.mjs'
import { AdaptiveSheet } from './ui/adaptive-sheet'

export function AskAI({ compact = false }: { compact?: boolean }) {
  const [open, setOpen] = useState(false)
  if (import.meta.env.MODE === 'browser') return null
  return (
    <>
      <button
        type="button"
        aria-label="Ask AI"
        title="Ask AI"
        onClick={() => setOpen(true)}
        className={
          compact
            ? 'size-11 grid place-items-center rounded-xl text-primary bg-primary/10'
            : 'bg-card text-left rounded-xl border p-4 flex items-center gap-2 text-sm font-semibold'
        }
      >
        <Sparkles size={20} aria-hidden />
        {!compact && 'Ask AI'}
      </button>
      {open && (
        <AdaptiveSheet open title="Ask AI" onClose={() => setOpen(false)}>
          <Chat />
        </AdaptiveSheet>
      )}
    </>
  )
}

const examples = [
  'How much did I spend this month?',
  'Top categories last month',
  'How much is left in my budgets?',
]
const normalize = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ')
function Chat() {
  const { isMasked, formatAmount } = usePrivacy()
  const { defaultCurrency } = useCurrency()
  const entries = useTransactions(),
    accounts = useAccounts(),
    categories = useCategories(),
    budgets = useBudgetTree()
  const [turns, setTurns] = useState<{ question: string; answer: string }[]>([])
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const bottom = useRef<HTMLDivElement>(null)
  const last = useRef<Plan | null>(null)
  useSyncExternalStore(subscribe, snapshot)
  const { initialPull, conflict, notice } = syncInfo()
  const ready =
    !initialPull && entries.isSuccess && accounts.isSuccess && categories.isSuccess && budgets.isSuccess
  const scroll = () => requestAnimationFrame(() => bottom.current?.scrollIntoView({ block: 'nearest' }))
  async function reply(question: string) {
    const now = new Date()
    const known = resolveQuestion(
      question,
      last.current,
      (accounts.data ?? []).map((a) => a.name),
      (budgets.data ?? []).map((b) => b.name),
      now,
    )
    const p: Plan = known ?? (await interpret(question, localDate(now), turns.at(-1)?.question || ''))
    if (!known) Object.assign(p, period(question, now))
    if (
      p.filter &&
      p.account === p.filter &&
      !(accounts.data ?? []).some((a) => normalize(a.name) === normalize(p.account))
    )
      p.account = ''
    if (p.action === 'clarify')
      return 'I can read your ledger. Try asking about one merchant, a budget or a time period.'
    last.current = p
    const term = normalize(p.filter),
      account = normalize(p.account)
    const all = accounts.data ?? []
    const exact = all.find((a) => normalize(a.name) === account)
    const selected = account
      ? exact
        ? [exact]
        : all.filter((a) => normalize(a.name).includes(account))
      : all
    if (account && !selected.length)
      return 'No account matched “' + p.account + '”. Try its name as shown in Accounts.'
    if (p.action === 'accounts') {
      const bankOnly = /\bbank (?:account|balance)/i.test(question)
      const matches = selected.filter(
        (a) => (!bankOnly || a.type === 'bank') && (!term || normalize(a.name).includes(term)),
      )
      return (
        matches.map((a) => a.name + ' · ' + formatAmount(a.balance, a.currency)).join('\n') ||
        'No matching accounts.'
      )
    }
    if (p.action === 'budgets') {
      const matches = (budgets.data ?? []).filter(
        (b) => !term || normalize(b.name).includes(term.replace(/ budget$/, '')),
      )
      return matches.length
        ? 'Current budget periods\n' +
            matches
              .map(
                (b) =>
                  b.name + ' · ' + formatAmount(b.remaining) + ' left of ' + formatAmount(b.effectiveLimit),
              )
              .join('\n')
        : 'No matching budget. Try the name shown in Budgets.'
    }
    const byId = new Map((categories.data ?? []).map((c) => [c.id, c.name]))
    const sources = new Map(selected.map((a) => [a.id, a]))
    const rows = (entries.data ?? [])
      .filter(
        (t) =>
          t.date >= p.from &&
          t.date <= p.to &&
          (!account || sources.has(t.accountId)) &&
          (!term ||
            [byId.get(t.categoryId), t.note, t.payee, t.place, ...(t.tags || [])].some(
              (v) => v && normalize(v).includes(term),
            )),
      )
      .map((t) => ({ ...t, currency: t.currency || sources.get(t.accountId)?.currency || defaultCurrency }))
    const scope = [p.filter, p.account, p.from === '0001-01-01' ? 'All time' : p.from + ' – ' + p.to]
      .filter(Boolean)
      .join(' · ')
    if (p.action === 'transactions') {
      const latest = rows.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 10)
      return (
        scope +
        '\n' +
        (latest.length
          ? 'Latest ' +
            latest.length +
            ' of ' +
            rows.length +
            '\n' +
            latest
              .map(
                (t) =>
                  t.date +
                  ' · ' +
                  (t.payee || t.note || byId.get(t.categoryId) || t.type) +
                  ' · ' +
                  formatAmount(t.amount, t.currency),
              )
              .join('\n')
          : 'No matching entries.')
      )
    }
    const totals = insights(rows, { currency: defaultCurrency, from: p.from, to: p.to })
    const included = rows.filter((t) => t.currency === defaultCurrency && t.type !== 'transfer')
    const expenses = included.filter((t) => t.type === 'expense')
    const note = totals.excluded ? '\nExcluded ' + totals.excluded + ' other-currency entries.' : ''
    if (!totals.count) return scope + '\nNo matching income or expenses.' + note
    let answer = 'Spent ' + formatAmount(totals.expenses)
    if (p.action === 'categories') {
      const sums = new Map<string, number>()
      for (const t of expenses) {
        const name = byId.get(t.categoryId) || 'Uncategorized'
        sums.set(name, (sums.get(name) || 0) + Math.round(t.amount * 100))
      }
      answer =
        [...sums]
          .sort((a, b) => b[1] - a[1])
          .slice(0, 5)
          .map(([name, value]) => name + ' · ' + formatAmount(value / 100))
          .join('\n') || 'No spending.'
    } else if (p.action === 'income') answer = 'Received ' + formatAmount(totals.income)
    else if (p.action === 'cashflow' || p.action === 'advice')
      answer +=
        '\nReceived ' + formatAmount(totals.income) + '\nNet ' + formatAmount(totals.income - totals.expenses)
    if (totals.months.length > 1 && /compar|month by month|highest|trend|versus|\bvs\b/i.test(question)) {
      answer +=
        '\n' +
        totals.months
          .map(
            (m) =>
              m.month +
              ' · ' +
              formatAmount(p.action === 'income' ? m.income : p.action === 'cashflow' ? m.net : m.expenses),
          )
          .join('\n')
    }
    if (p.action === 'advice') {
      const config = await localModels()
      answer += '\n\n' + (await askLocal(question, JSON.stringify(totals), config.model || config.models[0]))
    }
    return scope + '\n' + answer + note
  }
  async function send(value: string) {
    const question = value.trim()
    if (!question || busy || !ready || isMasked) return
    setText('')
    setBusy(true)
    setTurns((prev) => [...prev, { question, answer: '' }])
    scroll()
    let answer
    try {
      answer = await reply(question)
    } catch (e) {
      answer = e instanceof Error ? e.message : 'Please try again.'
    }
    setTurns((prev) => [...prev.slice(0, -1), { question, answer }])
    setBusy(false)
    scroll()
  }
  if (isMasked) return <p>Turn off privacy mode to use chat.</p>
  return (
    <div className="flex flex-col min-h-full text-sm gap-4">
      {!turns.length && (
        <div className="my-auto space-y-4 py-4">
          <Sparkles size={30} className="text-primary" />
          <h3 className="text-2xl font-semibold tracking-tight">Ask about your money</h3>
          <div className="space-y-2">
            {examples.map((q) => (
              <button
                key={q}
                disabled={!ready}
                className="text-left rounded-2xl border px-4 py-3 min-h-12 w-full hover:bg-muted"
                onClick={() => send(q)}
              >
                {q}
              </button>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">
            Common questions run here. Other prompts and the prior question go to your paired server. Folio
            calculates amounts on this device. Advice uses summary totals. Closing chat clears the
            conversation.
          </p>
        </div>
      )}
      <div role="log" className="space-y-4 whitespace-pre-wrap [overflow-wrap:anywhere]">
        {turns.map(({ question, answer }, i) => (
          <div className="space-y-3" key={i}>
            <div className="ml-auto max-w-[90%] w-fit rounded-2xl rounded-br-sm bg-primary text-primary-foreground px-4 py-3">
              {question}
            </div>
            <div className="flex gap-2 leading-relaxed">
              <Sparkles className="shrink-0 mt-1 text-primary" size={16} />
              {answer || 'Checking your ledger…'}
            </div>
          </div>
        ))}
      </div>
      {!ready && (
        <p>
          {[entries, accounts, categories, budgets].some((q) => q.isError)
            ? 'Unable to read this ledger. Reopen Folio to retry.'
            : initialPull && (conflict || notice)
              ? 'Check Sync & security to finish pairing before asking.'
              : 'Reading your ledger…'}
        </p>
      )}
      <div className="mt-auto sticky bottom-0 bg-card rounded-2xl" ref={bottom}>
        <form
          className="flex items-center rounded-2xl p-1.5 bg-muted gap-1"
          onSubmit={(e) => {
            e.preventDefault()
            void send(text)
          }}
        >
          <input
            aria-label="Your question"
            placeholder="Ask a question…"
            className="px-3 flex-1 min-w-0 text-base bg-transparent outline-none"
            maxLength={1500}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <button
            aria-label="Send"
            disabled={!text.trim() || !ready || busy}
            className="size-11 rounded-xl grid place-items-center bg-primary text-primary-foreground disabled:opacity-40"
          >
            <ArrowUp size={21} />
          </button>
        </form>
      </div>
    </div>
  )
}
