// Filter locally. Never put search text, merchant names or notes into the model context.
export function insights(rows, { currency, from, to, search = '', category = '' }) {
  const buckets = new Map()
  let excluded = 0,
    count = 0,
    income = 0,
    expenses = 0
  const term = search.trim().toLowerCase()
  for (const t of rows) {
    if (
      !['expense', 'income'].includes(t.type) ||
      t.date < from ||
      t.date > to ||
      (category && category !== t.categoryId)
    )
      continue
    if (term && ![t.payee, t.note, t.place, ...(t.tags || [])].some((s) => s?.toLowerCase().includes(term)))
      continue
    if ((t.currency && t.currency !== currency) || !Number.isFinite(t.amount)) {
      excluded++
      continue
    }
    const month = t.date.slice(0, 7)
    const bucket = buckets.get(month) ?? { income: 0, expenses: 0 }
    const amount = Math.round(t.amount * 100)
    if (t.type === 'income') {
      income += amount
      bucket.income += amount
    } else {
      expenses += amount
      bucket.expenses += amount
    }
    buckets.set(month, bucket)
    count++
  }
  return {
    currency,
    from,
    to,
    count,
    excluded,
    income: income / 100,
    expenses: expenses / 100,
    months: [...buckets.keys()].sort().map((month) => {
      const b = buckets.get(month)
      return { month, income: b.income / 100, expenses: b.expenses / 100, net: (b.income - b.expenses) / 100 }
    }),
  }
}
