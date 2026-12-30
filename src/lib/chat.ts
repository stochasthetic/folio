import { localDate } from './ledgerMath.ts'

export type Plan = { action: string; from: string; to: string; filter: string; account: string }
const monthNames =
  'january february march april may june july august september october november december'.split(' ')

// Resolve explicit dates and familiar ledger requests without asking a model to do calendar math.
export function period(query: string, now = new Date()) {
  const q = query.toLowerCase(),
    y = now.getFullYear(),
    m = now.getMonth(),
    d = now.getDate()
  const day = (offset = 0) => localDate(new Date(y, m, d + offset))
  const month = (offset = 0, date = 1) => localDate(new Date(y, m + offset, date))
  const span = (from: string, to = day()) => ({ from, to })
  const dates = q.match(/\b\d{4}-\d\d-\d\d\b/g)
  if (dates) {
    if (
      dates.some((s) => !Number.isFinite(Date.parse(s)) || new Date(s).toISOString().slice(0, 10) !== s) ||
      dates[0] > (dates[1] || dates[0])
    )
      throw Error('Check the dates and try again.')
    return span(dates[0], dates[1] || dates[0])
  }
  if (/\b(all time|ever|all years|all history)\b/.test(q)) return span('0001-01-01')
  if (/\byesterday\b/.test(q)) return span(day(-1), day(-1))
  if (/\btoday\b/.test(q)) return span(day())
  const rolling = q.match(/\b(?:last|past) (\d{1,3}) (day|week|month|year)s?\b/)
  if (rolling && +rolling[1] > 0) {
    const n = +rolling[1]
    return span(
      rolling[2] === 'day'
        ? day(1 - n)
        : rolling[2] === 'week'
          ? day(1 - 7 * n)
          : month(1 - n * (rolling[2] === 'year' ? 12 : 1)),
    )
  }
  const years = q.match(/\b(?:19|20)\d\d\b/g)
  const names = [...q.matchAll(/\b([a-z]+)\b/g)]
    .map((w) => monthNames.findIndex((n) => n === w[1] || n.slice(0, 3) === w[1]))
    .filter((i) => i >= 0 && !(i === 4 && q.startsWith('may i ')))
  if (names.length) {
    const year = years ? +years[0] : y - Number(names[0] > m)
    const end = years?.[1] ? +years[1] : year + Number(names.at(-1)! < names[0])
    return span(localDate(new Date(year, names[0], 1)), localDate(new Date(end, names.at(-1)! + 1, 0)))
  }
  if (years) return span(years[0] + '-01-01', years.at(-1) + '-12-31')
  if (/\b(last|previous) year\b/.test(q)) return span(y - 1 + '-01-01', y - 1 + '-12-31')
  if (/\b(this year|ytd)\b/.test(q)) return span(y + '-01-01')
  if (/\b(last|previous) month\b/.test(q)) return span(month(-1), /this month/.test(q) ? day() : month(0, 0))
  if (/\bthis month\b/.test(q)) return span(month())
  const monday = -((now.getDay() + 6) % 7)
  if (/\b(last|previous) week\b/.test(q)) return span(day(monday - 7), day(monday - 1))
  if (/\bthis week\b/.test(q)) return span(day(monday))
}

export function resolveQuestion(
  question: string,
  last: Plan | null,
  accounts: string[],
  budgets: string[],
  now = new Date(),
): Plan | null {
  const q = question
    .trim()
    .toLowerCase()
    .replace(/[?.!]+$/, '')
  const range = period(q, now)
  if (
    last &&
    range &&
    /^(?:(?:and|what about|how about) )?(?:last|this|previous|in|today|yesterday|past|\d{4})\b/.test(q) &&
    !/(spend|spent|budget|account|income|expense|transaction| on | at )/.test(q)
  )
    return { ...last, ...range }
  const nextTerm = q.match(/^(?:what about|how about|and) ([^?]+)$/)
  if (
    last &&
    nextTerm &&
    !range &&
    ['income', 'spend', 'transactions'].includes(last.action) &&
    !/(account|balance|budget|spend|income|expense|transaction)/.test(nextTerm[1])
  )
    return { ...last, filter: nextTerm[1] }
  const named = (names: string[]) =>
    names
      .filter((n) => n && n.length >= 2 && (' ' + q + ' ').includes(' ' + n.toLowerCase().trim() + ' '))
      .sort((a, b) => b.length - a.length)[0] || ''
  let account = named(accounts)
  const budget = named(budgets)
  const action =
    /\b(budgets?|budgeting)\b/.test(q) || (budget && /left|remaining|available/.test(q))
      ? 'budgets'
      : /\b(balance|balances|accounts)\b/.test(q) && !/(spend|spent|expense|income)/.test(q)
        ? 'accounts'
        : /\b(top|biggest|largest|highest|breakdown|by)\b.*\bcategor(y|ies)\b/.test(q)
          ? 'categories'
          : /\b(show|list|find|latest|recent)\b.*\b(transactions?|entries|payments?)\b/.test(q)
            ? 'transactions'
            : /\b(advise|advice|suggest|reduce|recommend|should|why|improve|save more)\b/.test(q)
              ? 'advice'
              : /cash ?flow|net income|savings|income and expenses/.test(q)
                ? 'cashflow'
                : /\b(earn|earned|income|received)\b/.test(q)
                  ? 'income'
                  : /\b(spend|spent|spending|expenses?|paid)\b/.test(q)
                    ? 'spend'
                    : ''
  if (!action || /\b(create|add|delete|edit|update|remove)\b/.test(q)) return null
  const date = range || {
    from: localDate(new Date(now.getFullYear(), now.getMonth(), 1)),
    to: localDate(now),
  }
  const quoted = q.match(/["“]([^"”]+)["”]/)?.[1]
  let filter = quoted || ''
  const stripped = q
    .replace(
      /\s+(?:(?:during|in|for|over|from|since|on) )?(?:(?:the )?(?:last|past|previous|this) |today|yesterday|all time|(?:19|20)\d\d|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b).*$/,
      '',
    )
    .trim()
  if (action === 'budgets') {
    filter = budget
    if (!budget && !/\b(budgets|my budget|the budget|budget status)\b/.test(q)) return null
  } else if (action === 'accounts') {
    if (!account && !/\b(accounts|balances|my balance)\b/.test(q)) return null
  } else if (!filter) {
    const match = stripped.match(
      /\b(?:spend|spent|spending|paid|expenses?|transactions?|payments?|entries) (?:on|at|to|for|with|from|in) (.+)$/,
    )
    if (match) filter = match[1].trim()
    if (account && filter.endsWith(account.toLowerCase()))
      filter = filter
        .slice(0, -account.length)
        .replace(/\s*(?:using|from|via|with|on)\s*$/, '')
        .trim()
    if (!filter && /\b(?:food|travel|shopping|rent|groceries|fuel|coffee)\b/.test(stripped))
      filter = stripped.match(/\b(food|travel|shopping|rent|groceries|fuel|coffee)\b/)![1]
    if (
      !filter &&
      action === 'spend' &&
      !account &&
      !/^(?:(?:how much (?:did i |have i |do i )?|what (?:is|was|are|were) |show (?:me )?|total |my |i |have |did |this month |compare |the |monthly |all )*)(?:spend|spent|spending|expenses?)$/.test(
        stripped,
      )
    )
      return null
  }
  if (action === 'budgets' || (filter && filter === account.toLowerCase() && /\b(at|on) /.test(stripped)))
    account = ''
  return { action, ...date, account, filter }
}
