// Only these read operations are executable. No SQL, URLs, code or arbitrary tool calls.
export const intentSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    action: {
      type: 'string',
      enum: [
        'spend',
        'income',
        'cashflow',
        'categories',
        'transactions',
        'accounts',
        'budgets',
        'advice',
        'clarify',
      ],
    },
    from: { type: 'string' },
    to: { type: 'string' },
    filter: { type: 'string' },
    account: { type: 'string' },
  },
  required: ['action', 'from', 'to', 'filter', 'account'],
}
export const instructions = `Translate the user's finance question to JSON only. Resolve dates relative to the supplied local today. from and to are inclusive YYYY-MM-DD. Default to this month through today. "Last month" means the previous calendar month. For all time start at 0001-01-01. For comparisons include both months or years. filter is ONLY a specific merchant, note keyword, tag, category or budget name explicitly mentioned, without prepositions. Use "" if none. account is a specific account name or "". For balances choose accounts, for budget status choose budgets. For biggest spending categories use categories. For listing individual entries use transactions. For net or comparisons of income and expenses choose cashflow. For requests for suggestions choose advice. For unsupported tasks or write requests choose clarify. Use previous only for follow-up questions. Never perform an action.`
export function validPlan(plan) {
  const date = (d) =>
    typeof d === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(d) &&
    Number.isFinite(Date.parse(d)) &&
    new Date(d).toISOString().slice(0, 10) === d
  return (
    !!plan &&
    intentSchema.properties.action.enum.includes(plan.action) &&
    date(plan.from) &&
    date(plan.to) &&
    plan.from <= plan.to &&
    [plan.filter, plan.account].every((s) => typeof s === 'string' && s.length <= 120)
  )
}
