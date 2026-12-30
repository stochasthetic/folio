import type {
  Account,
  Category,
  FolioBackupPayload,
  Transaction,
  TransactionType,
  Budget,
  RecurringSubscription,
} from '../types.ts'
import { DEFAULT_ACCOUNT_TYPES } from '../demo-data.ts'
import { money, post } from '../ledgerMath.ts'
import { readPaisa, readWallet, isoDate } from './source.ts'

function kind(value: number): TransactionType {
  const type = (['expense', 'income', 'transfer'] as const)[value]
  if (!type) throw Error('Unknown Paisa transaction type.')
  return type
}

function color(value?: number) {
  return value == null ? '#7c63cb' : '#' + (value & 0xffffff).toString(16).padStart(6, '0')
}

function period(value: number): Budget['period'] {
  if (value === 1) return 'weekly'
  if (value === 2) return 'monthly'
  if (value === 3) return 'yearly'
  throw Error('Unrecognized budget schedule. No records have changed.')
}

function labels(rows?: { uuid: string; name: string }[]) {
  const names = new Map(rows?.map((r) => [r.uuid, r.name]))
  return (key?: string | string[]) =>
    (Array.isArray(key) ? key : key ? [key] : []).map((id) => names.get(id) || id)
}

function signature(t: Transaction) {
  return [t.date, t.type, t.currency, money(t.amount)].join('|')
}

export type MigrationPlan = Awaited<ReturnType<typeof planMigration>>
export async function planMigration(paisaFile: File, walletFile?: File) {
  const { data: p, source, media } = await readPaisa(paisaFile)
  const wallet = walletFile ? await readWallet(walletFile) : undefined
  const user = p.users[0]
  const currency = user.currency?.toUpperCase()
  if (!/^[A-Z]{3}$/.test(currency)) throw Error('Unknown Paisa profile currency.')
  const memberId = 'mem-self'
  const accounts: Account[] = p.accounts.map((a) => ({
    id: a.uuid,
    name: a.bankName?.trim() || a.name.trim(),
    holderName: a.bankName?.trim() ? a.name.trim() : undefined,
    type: a.isLoanAccount ? 'loan' : a.type === 0 ? 'credit' : a.type === 1 ? 'cash' : 'bank',
    currency: a.currencyCode || currency,
    balance: a.amount,
    color: color(a.color),
    memberId,
    archived: !!a.isArchived,
    excluded: !!(a.isExcluded || a.leftOutOfTotal),
    bankName: a.bankName ?? undefined,
    accountNumber: a.accountNumber ?? undefined,
    parentId: a.parent || undefined,
    creditLimit: a.creditLimit ?? undefined,
    statementDay: a.statementDay || undefined,
    dueDay: a.dueDay || undefined,
    dueReminderDays: a.dueReminderDays ?? undefined,
    created: a.createdAt,
    updated: a.updatedAt,
  }))
  const byId = new Map(accounts.map((a) => [a.id, a]))
  const categories: Category[] = p.categories.map((c) => ({
    id: c.uuid,
    name: c.name.trim(),
    type: kind(c.type),
    icon: c.type === 2 ? 'ArrowLeftRight' : 'Tag',
    color: color(c.color),
    parentId: c.parent || undefined,
  }))
  function category(id: string | undefined, type: TransactionType) {
    if (id) return id
    const fallback = 'paisa-general-' + type
    if (!categories.some((c) => c.id === fallback))
      categories.push({
        id: fallback,
        name: type === 'transfer' ? 'Transfers' : 'Uncategorized',
        color: color(),
        icon: 'Tag',
        type,
      })
    return fallback
  }

  const tags = labels(p.labels),
    people = labels(p.peoples),
    places = labels(p.places)
  const transactions = p.transactions.map((t): Transaction => {
    const type = kind(t.type)
    const from = byId.get((type === 'transfer' ? t.fromAccount : t.account) || '')
    const to = type === 'transfer' ? byId.get(t.toAccount || '') : undefined
    if (!from || (type === 'transfer' && !to)) throw Error('Missing Paisa transaction account.')
    if (to && to.currency !== from.currency && !(Number(t.exchangeRate) > 0))
      throw Error('Transfer lacks an exchange rate.')
    const tx: Transaction = {
      id: t.uuid,
      accountId: from.id,
      transferToAccountId: to?.id,
      categoryId: category(t.category, type),
      amount: t.amount,
      currency: from.currency,
      type,
      date: isoDate(t.createdAt),
      time: t.createdAt.slice(11, 16) || undefined,
      note: [t.name, t.description].filter(Boolean).join(' • '),
      payee: people(t.people).join(', ') || undefined,
      place: places(t.place)[0],
      tags: tags(t.tags),
      created: t.createdAt,
      memberId,
      exchangeRate: t.exchangeRate || undefined,
      receivedAmount: to ? money(t.amount * (t.exchangeRate || 1)) : undefined,
      budgetId: t.budget || undefined,
      recurringId: t.recurring || undefined,
      refundOfId: t.refundOfUuid || undefined,
      attachments: media
        .get(t.uuid)
        ?.map((image, i) => ({ ...image, id: t.uuid + '-' + i, uploadedAt: t.createdAt })),
    }
    // Paisa v4 account.amount is the opening balance. Replay each posting once.
    post(accounts, tx, 1)
    return tx
  })
  const snapshot = p.netWorthHistory?.find((h) => h.currency === currency)?.snapshots.at(-1)
  const liquid = money(
    accounts
      .filter((a) => !a.excluded && !a.archived && a.currency === currency)
      .reduce((sum, a) => sum + a.balance, 0),
  )
  const assets = money((p.assets ?? []).reduce((sum, a) => sum + a.currentValue, 0))
  const reconciliation = {
    currency,
    liquid,
    assets,
    snapshot,
    sameCurrency: accounts.every((a) => a.currency === currency),
    balances: accounts.map((a, i) => ({
      id: a.id,
      name: a.name,
      type: a.type,
      currency: a.currency,
      opening: p.accounts[i].amount,
      closing: a.balance,
    })),
  }

  const order = new Map(p.accounts.map(a=>[a.uuid,a.sortOrder??0]))
  accounts.sort((a,b)=>order.get(a.id)!-order.get(b.id)!)
  const holdings = (p.assets || []).map((a, i) => {
    // A snapshot value isn't an acquisition cost. Do not invent gains.
    const quantity = a.quantity > 0 ? a.quantity : 1
    const currentPrice = a.currentValue / quantity
    const accountId = a.account || 'paisa-asset-' + a.uuid
    if (!a.account)
      accounts.push({
        id: accountId,
        name: a.name,
        type: 'investment',
        memberId,
        color: color(a.color),
        currency: a.currencyCode || currency,
        balance: a.currentValue,
      })
    return {
      id: a.uuid,
      name: a.name,
      symbol: 'ASSET' + (i + 1),
      quantity,
      currentPrice,
      avgCostBasis: currentPrice,
      assetClass: 'fixed_income' as const,
      accountId,
      currency: a.currencyCode || currency,
      notes: a.description,
      annualRate: a.annualRate ?? undefined,
      startDate: a.startDate ? isoDate(a.startDate) : undefined,
      maturityDate: a.maturityDate ? isoDate(a.maturityDate) : undefined,
      created: a.createdAt,
      updated: a.updatedAt,
    }
  })
  const budgets: Budget[] = (p.budgets || []).map((b) => ({
    id: b.uuid,
    name: b.name,
    color: color(b.color),
    amount: b.amount,
    notes: b.description,
    created: b.createdAt,
    updated: b.updatedAt,
    period: b.customStartDate && b.customEndDate ? 'custom' : period(b.period),
    manual: b.mode === 1,
    isRolling: b.isRolling,
    customStartDay: b.customStartDay || undefined,
    customStartDate: b.customStartDate ? isoDate(b.customStartDate) : undefined,
    customEndDate: b.customEndDate ? isoDate(b.customEndDate) : undefined,
    alertPercent: b.alertPercent || undefined,
    categoryIds: b.categories ?? [],
    accountIds: b.accounts ?? [],
    excludedCategoryIds: b.excludedCategories ?? [],
  }))
  const templates = (p.templates || []).map((t) => ({
    id: t.uuid,
    name: t.name,
    type: kind(t.type),
    amount: t.amount,
    accountId: t.account || t.fromAccount || '',
    transferToAccountId: t.toAccount || undefined,
    categoryId: category(t.category, kind(t.type)),
    currency: t.currencyCode || currency,
    tags: tags(t.labels),
    payee: people(t.people).join(', ') || undefined,
    place: places(t.place)[0],
    memberId,
    budgetId: t.budget || undefined,
  }))
  const goals = (p.goals || []).map((g) => ({
    id: g.uuid,
    title: g.name,
    targetAmount: g.amount,
    currentAmount: money(
      (p.goalAllocations || []).filter((a) => a.goal === g.uuid).reduce((sum, a) => sum + a.amount, 0),
    ),
    linkedAccountId: g.account || undefined,
    targetDate: isoDate(g.expiryDateTime || g.createdAt),
    currency: g.currencyCode || currency,
    category: 'savings' as const,
    color: color(g.color),
    icon: 'Target',
    notes: g.description,
    memberId,
    created: g.createdAt,
    updated: g.updatedAt,
  }))
  const subscriptions: RecurringSubscription[] = (p.recurrings || []).map((r) => ({
    id: r.uuid,
    name: r.name,
    type: kind(r.type),
    transferToAccountId: r.toAccount || undefined,
    amount: r.amount,
    accountId: r.account || '',
    categoryId: category(r.category, kind(r.type)),
    color: color(r.color),
    frequency: r.period === 0 ? 'custom' : period(r.period),
    customUnit: r.period === 0 ? 'days' : undefined,
    customInterval: r.interval || 1,
    billingDay: r.anchorDay || Number(r.createdAt.slice(8, 10)),
    nextDueDate: isoDate(r.createdAt),
    pausedUntil: r.pausedUntil ? isoDate(r.pausedUntil) : undefined,
    reminderDaysBefore: r.reminderDaysBefore ?? undefined,
    active: false,
    autoRecord: false,
    notes: r.description,
  }))
  const bills = (p.billSplitters || []).map((b) => ({
    id: b.uuid,
    name: b.name,
    total: b.totalAmount,
    settled: b.isSettled,
    currency: b.currencyCode || currency,
    participants: (p.billParticipants || [])
      .filter((x) => x.billSplitter === b.uuid)
      .map((x) => ({
        name: people(x.person)[0] || 'Unknown',
        share: x.shareAmount,
        paid: x.paidAmount,
        payer: x.isPayer,
        settled: x.isSettled,
      })),
  }))
  const bySignature = new Map<string, Transaction[]>()
  for (const t of transactions) {
    const key = signature(t)
    if (!bySignature.has(key)) bySignature.set(key, [])
    bySignature.get(key)!.push(t)
  }
  // Wallet has no opening balances. Keep history separate so it can't change current Paisa totals.
  const historical = new Map<string, Account>()
  function walletAccount(name: string) {
    if (!historical.has(name)) {
      const a: Account = {
        id: 'wallet-account-' + historical.size,
        name: 'Wallet · ' + name,
        memberId,
        type: 'bank',
        currency: 'INR',
        color: '#64748b',
        archived: true,
        excluded: true,
        balance: 0,
        notes: 'Historical Wallet net movement. Opening balance unavailable.',
      }
      historical.set(name, a)
      accounts.push(a)
    }
    return historical.get(name)!
  }
  const walletTransactions = (wallet?.records || []).map((r, i): Transaction => {
    const type = /^transfer(?:, withdraw)?$/i.test(r.category)
      ? 'transfer'
      : r.amount < 0
        ? 'expense'
        : 'income'
    const account = walletAccount(r.account)
    const other = type === 'transfer' ? walletAccount('Unknown counterparty') : undefined
    let c = categories.find((c) => c.type === type && c.name.toLowerCase() === r.category.toLowerCase())
    if (!c) {
      c = {
        id: 'wallet-category-' + categories.length,
        name: r.category,
        type,
        color: '#64748b',
        icon: 'Tag',
      }
      categories.push(c)
    }
    return {
      id: 'wallet-row-' + (i + 2),
      accountId: other && r.amount > 0 ? other.id : account.id,
      memberId,
      transferToAccountId: other && (r.amount > 0 ? account.id : other.id),
      categoryId: c.id,
      currency: 'INR',
      amount: Math.abs(r.amount),
      type,
      date: r.date,
      note: r.note || r.category,
      tags: [],
    }
  })
  const matches = walletTransactions.flatMap((walletRow) => {
    const candidates = bySignature.get(signature(walletRow))
    return candidates ? [{ walletRow, candidates }] : []
  })
  const archive = {
    format: 'paisa-v4',
    source,
    wallet: wallet?.source,
    reconciliation,
    bills,
    sourceRows: transactions.length,
    walletRows: walletTransactions.length,
    images: p.images?.length || 0,
    excludedWalletRows: [] as string[],
  }
  const warnings = []
  if (!archive.images && user.image)
    warnings.push('JSON has no bundled photos. Select the ZIP to retain them.')
  if (bills.length)
    warnings.push('Bill splits are preserved as history. No debts are inferred from participant names.')
  if (subscriptions.length)
    warnings.push('Schedules start paused. Check the next due date and enable each schedule when ready.')
  if (holdings.length)
    warnings.push('Assets start as fixed income at snapshot value. Review asset class and cost basis.')
  if (p.loans?.length || p.bankLoans?.length || p.attachments?.length)
    warnings.push('Loans and non-image attachments are archive-only.')
  if (!reconciliation.sameCurrency)
    warnings.push(
      'Liquid total covers base currency only. Configure exchange rates before relying on totals.',
    )
  const draft: FolioBackupPayload = {
    version: '2.0.0',
    exportedAt: new Date().toISOString(),
    accounts,
    categories,
    transactions,
    budgets,
    subscriptions,
    holdings,
    templates,
    goals,
    debts: [],
    defaultCurrency: currency,
    accountTypes: DEFAULT_ACCOUNT_TYPES,
    familyMembers: [
      { id: memberId, name: user.name, relationship: 'self', avatarColor: color(), isDefault: true },
    ],
    userProfile: { name: user.name, email: '', currency },
    migration: archive,
  }
  return { draft, archive, walletTransactions, matches, warnings }
}

export function finalizeMigration(
  plan: MigrationPlan,
  excluded: string[],
  accountTypes: Record<string, string> = {},
) {
  const omit = new Set(excluded)
  if (excluded.some((id) => !plan.matches.some((m) => m.walletRow.id === id)))
    throw Error('Unknown duplicate selection.')
  const accounts = plan.draft.accounts.map((a) => ({
    ...a,
    type: Object.hasOwn(accountTypes, a.id) ? accountTypes[a.id] : a.type,
  }))
  const extra = plan.walletTransactions.filter((t) => !omit.has(t.id))
  for (const t of extra) post(accounts, t, 1)
  const transactions = [...plan.draft.transactions, ...extra].sort((a, b) =>
    (b.date + (b.time || '')).localeCompare(a.date + (a.time || '')),
  )
  return {
    ...plan.draft,
    accounts,
    transactions,
    migration: { ...plan.archive, excludedWalletRows: [...omit] },
  }
}
