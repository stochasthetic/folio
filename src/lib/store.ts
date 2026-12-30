import { buildBudgetTree, dateKey, inBaseCurrency } from './planning.ts'
import { ledger } from './sync/index.ts'
import { post, history, summarize } from './ledgerMath.ts'
import type { AuditEntry } from './types.ts'
import { validateBackup } from './backup.ts'
import type {
  Account,
  Category,
  Transaction,
  Holding,
  HoldingPerformance,
  PortfolioSummary,
  AssetClass,
  NetWorthPoint,
  CashflowPoint,
  Budget,
  BudgetTreeItem,
  RecurringSubscription,
  CategorySpendSummary,
  FolioBackupPayload,
  AccountTypeDefinition,
  UserProfile,
  FamilyMember,
  TransactionTemplate,
  DebtRecord,
  DebtPayment,
  TimeframeRange,
  FinancialGoal,
  OverviewWidgetConfig,
} from './types.ts'
import { DEFAULT_USER_PROFILE, DEFAULT_OVERVIEW_WIDGETS } from './types.ts'
import { INITIAL_CATEGORIES, DEFAULT_ACCOUNT_TYPES, INITIAL_FAMILY_MEMBERS } from './demo-data.ts'

// Local storage keys
const K_ACCOUNTS = 'folio_accounts'
const K_TRANSACTIONS = 'folio_transactions'
const K_CATEGORIES = 'folio_categories'
const K_HOLDINGS = 'folio_holdings'
const K_BUDGETS = 'folio_budgets'
const K_SUBSCRIPTIONS = 'folio_subscriptions'
const K_ACCOUNT_TYPES = 'folio_account_types'
const K_USER_PROFILE = 'folio_user_profile'
const K_DEFAULT_CURRENCY = 'folio_default_currency'
const K_TEMPLATES = 'folio_templates'
const K_DEBTS = 'folio_debts'
const K_FAMILY_MEMBERS = 'folio_family_members'
const K_ACTIVE_MEMBER = 'folio_active_member'
const K_GOALS = 'folio_goals'
const K_OVERVIEW_WIDGETS = 'folio_overview_widgets'

function getLocal<T>(key: string, fallback: T): T {
  const val = ledger.getItem(key)
  return val === null ? structuredClone(fallback) : JSON.parse(val)
}
function setLocal<T>(key: string, data: T) {
  ledger.setItem(key, JSON.stringify(data))
}

export class FolioStore {
  // Accounts
  static getAccounts(memberId?: string): Account[] {
    const all = getLocal<Account[]>(K_ACCOUNTS, [])
    const active = memberId !== undefined ? memberId : this.getActiveMemberId()
    if (!active || active === 'all') return all
    return all.filter((a) => a.memberId === active || (!a.memberId && active === 'mem-self'))
  }

  static saveAccount(account: Omit<Account, 'id'> & { id?: string }): Account {
    const accounts = this.getAccounts('all')
    if (!Number.isFinite(account.balance)) throw Error('Check the balance.')
    const id = account.id || crypto.randomUUID()
    const existingIndex = accounts.findIndex((a) => a.id === id)

    const updatedAccount: Account = {
      memberId: this.getActiveMemberId() === 'all' ? 'mem-self' : this.getActiveMemberId(),
      ...accounts[existingIndex],
      ...account,
      id,
      updated: new Date().toISOString(),
    }

    if (existingIndex >= 0) {
      accounts[existingIndex] = updatedAccount
    } else {
      accounts.unshift(updatedAccount)
    }

    setLocal(K_ACCOUNTS, accounts)
    return updatedAccount
  }

  static deleteAccount(id: string): void {
    if (
      this.getTransactions('all').some((t) => t.accountId === id || t.transferToAccountId === id) ||
      this.getSubscriptions().some((t) => t.accountId === id || t.transferToAccountId === id) ||
      this.getHoldings().some((h) => h.accountId === id) ||
      this.getGoals('all').some((g) => g.linkedAccountId === id) ||
      this.getAccounts('all').some((a) => a.parentId === id)
    )
      throw Error('Archive accounts with linked entries instead.')
    const accounts = this.getAccounts('all').filter((a) => a.id !== id)
    setLocal(K_ACCOUNTS, accounts)
  }

  // Transactions
  static getTransactions(memberId?: string): Transaction[] {
    const all = getLocal<Transaction[]>(K_TRANSACTIONS, [])
    const active = memberId !== undefined ? memberId : this.getActiveMemberId()
    if (!active || active === 'all') return all
    return all.filter((t) => t.memberId === active || (!t.memberId && active === 'mem-self'))
  }

  static saveTransaction(tx: Omit<Transaction, 'id'> & { id?: string }): Transaction {
    const all = this.getTransactions('all')
    const accounts = this.getAccounts('all')
    const old = all.find((t) => t.id === tx.id)
    if (!tx.date || !Number.isFinite(Date.parse(tx.date))) throw Error('Check the date.')
    const source = accounts.find((a) => a.id === tx.accountId)
    // Older Folio builds recorded single-ended transfers without posting balances.
    if (old && (old.type !== 'transfer' || old.transferToAccountId)) post(accounts, old, -1)
    const record: Transaction = {
      ...tx,
      id: tx.id || crypto.randomUUID(),
      created: old?.created || tx.created || new Date().toISOString(),
      memberId: source?.memberId || 'mem-self',
      currency: source?.currency,
    }
    post(accounts, record, 1)
    this.logChange(old ? 'Edit' : 'Add', old, record)
    setLocal(K_ACCOUNTS, accounts)
    setLocal(K_TRANSACTIONS, [record, ...all.filter((t) => t.id !== record.id)])
    return record
  }

  static getAudit(): AuditEntry[] {
    return getLocal('folio_audit', [])
  }
  private static logChange(action: string, before?: Transaction, after?: Transaction) {
    const entries = this.getAudit()
    entries.unshift({
      id: crypto.randomUUID(),
      action,
      at: new Date().toISOString(),
      before,
      after: after && { ...after, attachments: undefined },
    })
    setLocal('folio_audit', entries.slice(0, 200))
  }

  static deleteTransaction(id: string) {
    const all = this.getTransactions('all')
    const old = all.find((t) => t.id === id)
    if (!old) return
    const accounts = this.getAccounts('all')
    if (old.type !== 'transfer' || old.transferToAccountId) post(accounts, old, -1)
    this.logChange('Delete', old)
    setLocal(K_ACCOUNTS, accounts)
    setLocal(
      K_TRANSACTIONS,
      all.filter((t) => t.id !== id),
    )
  }

  static batchAddTransactions(rows: (Omit<Transaction, 'id'> & { id?: string })[]): Transaction[] {
    const accounts = this.getAccounts('all')
    const all = this.getTransactions('all')
    const ids = new Set(all.map((t) => t.id))
    const added = rows.map((row) => {
      const id = row.id || crypto.randomUUID()
      if (ids.has(id)) throw Error('Duplicate transaction ID.')
      ids.add(id)
      const source = accounts.find((a) => a.id === row.accountId)
      const record = {
        ...row,
        id,
        memberId: source?.memberId || 'mem-self',
        currency: source?.currency,
        created: new Date().toISOString(),
      }
      post(accounts, record, 1)
      return record
    })
    setLocal(K_ACCOUNTS, accounts)
    setLocal(K_TRANSACTIONS, [...added, ...all])
    return added
  }

  static checkDuplicateTransaction(accountId: string, date: string, amount: number, note: string): boolean {
    const transactions = this.getTransactions()
    const cleanNote = note.trim().toLowerCase()
    return transactions.some(
      (t) =>
        t.accountId === accountId &&
        t.date === date &&
        Math.abs(t.amount - amount) < 0.01 &&
        (t.note.trim().toLowerCase() === cleanNote || cleanNote.includes(t.note.trim().toLowerCase())),
    )
  }

  static getCategories(): Category[] {
    return getLocal<Category[]>(K_CATEGORIES, INITIAL_CATEGORIES)
  }

  static saveCategory(category: Category): void {
    const categories = this.getCategories()
    const idx = categories.findIndex((c) => c.id === category.id)
    if (idx >= 0) {
      categories[idx] = category
    } else {
      categories.push(category)
    }
    setLocal(K_CATEGORIES, categories)
  }

  // Holdings (Investments)
  static getHoldings(): Holding[] {
    return getLocal<Holding[]>(K_HOLDINGS, [])
  }

  private static writeHoldings(holdings: Holding[]) {
    const accounts = this.getAccounts('all')
    const before = this.getHoldings()
    for (const a of accounts.filter((a) => a.id.startsWith('paisa-asset-'))) {
      const value = (rows: Holding[]) =>
        rows.filter((h) => h.accountId === a.id).reduce((total, h) => total + h.quantity * h.currentPrice, 0)
      a.balance = Number((a.balance + value(holdings) - value(before)).toFixed(2))
    }
    setLocal(K_ACCOUNTS, accounts)
    setLocal(K_HOLDINGS, holdings)
  }

  static saveHolding(holding: Omit<Holding, 'id'> & { id?: string }): Holding {
    const holdings = this.getHoldings()
    const id = holding.id || crypto.randomUUID()
    const existingIndex = holdings.findIndex((h) => h.id === id)

    const updatedHolding: Holding = {
      ...holding,
      id,
      symbol: holding.symbol.toUpperCase(),
      updated: new Date().toISOString(),
    }

    if (existingIndex >= 0) {
      holdings[existingIndex] = updatedHolding
    } else {
      holdings.unshift(updatedHolding)
    }

    this.writeHoldings(holdings)
    return updatedHolding
  }

  static deleteHolding(id: string): void {
    const filtered = this.getHoldings().filter((h) => h.id !== id)
    this.writeHoldings(filtered)
  }

  static updateHoldingPrice(id: string, newPrice: number): void {
    const holdings = this.getHoldings()
    const holding = holdings.find((h) => h.id === id)
    if (holding) {
      holding.currentPrice = newPrice
      holding.lastPriceUpdate = new Date().toISOString().split('T')[0]
      holding.updated = new Date().toISOString()
      this.writeHoldings(holdings)
    }
  }

  // Portfolio Performance & Valuation Engine
  static getPortfolioSummary(): PortfolioSummary {
    const selected = new Set(this.getAccounts().map((a) => a.id))
    const base = this.getDefaultCurrency(),
      rates = this.getRates()
    const rate = (h: Holding) => (h.currency === base ? 1 : rates[h.currency] || 0)
    const rawHoldings = this.getHoldings().filter((h) => selected.has(h.accountId))

    let totalPortfolioValue = 0
    let totalCostBasis = 0

    // First pass: compute totals
    for (const h of rawHoldings) {
      const currentVal = h.quantity * h.currentPrice * rate(h)
      const cost = h.quantity * h.avgCostBasis * rate(h)
      totalPortfolioValue += currentVal
      totalCostBasis += cost
    }

    const totalUnrealizedPnL = totalPortfolioValue - totalCostBasis
    const totalReturnPercent = totalCostBasis > 0 ? (totalUnrealizedPnL / totalCostBasis) * 100 : 0

    // Second pass: compute performance & weight per holding
    const holdings: HoldingPerformance[] = rawHoldings.map((h) => {
      const currentValue = h.quantity * h.currentPrice * rate(h)
      const totalCost = h.quantity * h.avgCostBasis * rate(h)
      const unrealizedPnL = currentValue - totalCost
      const unrealizedPnLPercent = totalCost > 0 ? ((currentValue - totalCost) / totalCost) * 100 : 0
      const portfolioWeight = totalPortfolioValue > 0 ? (currentValue / totalPortfolioValue) * 100 : 0

      return {
        ...h,
        totalCost,
        currentValue,
        unrealizedPnL,
        unrealizedPnLPercent,
        portfolioWeight,
      }
    })

    // Sort by current value descending
    holdings.sort((a, b) => b.currentValue - a.currentValue)

    // Asset class allocation grouping
    const classMap: Record<AssetClass, { label: string; color: string; value: number }> = {
      equity: { label: 'Equities & ETFs', color: '#3B82F6', value: 0 },
      crypto: { label: 'Crypto & Digital Assets', color: '#F59E0B', value: 0 },
      fixed_income: { label: 'Fixed Income & Bonds', color: '#10B981', value: 0 },
      commodity: { label: 'Commodities & Gold', color: '#EAB308', value: 0 },
      real_estate: { label: 'Real Estate / REITs', color: '#8B5CF6', value: 0 },
      cash: { label: 'Cash Equivalents', color: '#64748B', value: 0 },
    }

    for (const h of holdings) {
      if (classMap[h.assetClass]) {
        classMap[h.assetClass].value += h.currentValue
      }
    }

    const assetClassAllocation = Object.entries(classMap)
      .filter(([, data]) => data.value > 0)
      .map(([key, data]) => ({
        assetClass: key as AssetClass,
        label: data.label,
        value: data.value,
        percent: totalPortfolioValue > 0 ? (data.value / totalPortfolioValue) * 100 : 0,
        color: data.color,
      }))
      .sort((a, b) => b.value - a.value)

    return {
      totalPortfolioValue,
      totalCostBasis,
      totalUnrealizedPnL,
      totalReturnPercent,
      assetClassAllocation,
      holdings,
    }
  }
  // Computations
  static getRates(): Record<string, number> {
    return getLocal('folio_rates', {})
  }
  static setRates(rates: Record<string, number>) {
    setLocal('folio_rates', rates)
  }
  static getNetWorthSummary(memberId?: string) {
    return summarize(this.getAccounts(memberId), this.getDefaultCurrency(), this.getRates())
  }

  static getAccountTypes(): AccountTypeDefinition[] {
    return getLocal<AccountTypeDefinition[]>(K_ACCOUNT_TYPES, DEFAULT_ACCOUNT_TYPES)
  }

  static saveAccountType(typeDef: AccountTypeDefinition): void {
    const types = this.getAccountTypes()
    const idx = types.findIndex((t) => t.id === typeDef.id)
    if (idx >= 0) {
      types[idx] = typeDef
    } else {
      types.push(typeDef)
    }
    setLocal(K_ACCOUNT_TYPES, types)
  }

  static deleteAccountType(id: string): void {
    const types = this.getAccountTypes().filter((t) => t.id !== id || t.isDefault)
    setLocal(K_ACCOUNT_TYPES, types)
  }

  static getCashflowTrends(range: TimeframeRange = '6M'): CashflowPoint[] {
    return history(
      range,
      this.getAccounts(),
      this.getTransactions(),
      this.getDefaultCurrency(),
      this.getRates(),
    )
  }
  static getNetWorthHistory(range: TimeframeRange = '6M'): NetWorthPoint[] {
    return history(
      range,
      this.getAccounts(),
      this.getTransactions(),
      this.getDefaultCurrency(),
      this.getRates(),
    )
  }

  static getBudgets(): Budget[] {
    return getLocal<Budget[]>(K_BUDGETS, [])
  }

  static saveBudget(budget: Omit<Budget, 'id'> & { id?: string }): Budget {
    const budgets = this.getBudgets()
    const id = budget.id || crypto.randomUUID()
    const existingIndex = budgets.findIndex((b) => b.id === id)

    // Cycle prevention: verify parentBudgetId is not self or any of self's descendants
    let safeParentId = budget.parentBudgetId || null
    if (safeParentId === id) safeParentId = null
    if (safeParentId) {
      let curr = budgets.find((b) => b.id === safeParentId)
      while (curr && curr.parentBudgetId) {
        if (curr.parentBudgetId === id) {
          safeParentId = null // Cycle detected, reset to root
          break
        }
        curr = budgets.find((b) => b.id === curr!.parentBudgetId)
      }
    }

    const updatedBudget: Budget = {
      ...budget,
      id,
      parentBudgetId: safeParentId,
      updated: new Date().toISOString(),
    }

    if (existingIndex >= 0) {
      budgets[existingIndex] = updatedBudget
    } else {
      budgets.push(updatedBudget)
    }

    setLocal(K_BUDGETS, budgets)
    return updatedBudget
  }

  static deleteBudget(id: string): void {
    const budgets = this.getBudgets()
    const target = budgets.find((b) => b.id === id)
    const newParent = target?.parentBudgetId || null
    const updated = budgets
      .filter((b) => b.id !== id)
      .map((b) => (b.parentBudgetId === id ? { ...b, parentBudgetId: newParent } : b))
    setLocal(K_BUDGETS, updated)
  }

  // Subscriptions
  static getSubscriptions(): RecurringSubscription[] {
    return getLocal<RecurringSubscription[]>(K_SUBSCRIPTIONS, [])
  }

  static saveSubscription(sub: Omit<RecurringSubscription, 'id'> & { id?: string }): RecurringSubscription {
    const subs = this.getSubscriptions()
    const id = sub.id || crypto.randomUUID()
    const existingIndex = subs.findIndex((s) => s.id === id)

    const updatedSub: RecurringSubscription = {
      ...sub,
      id,
    }

    if (existingIndex >= 0) {
      subs[existingIndex] = updatedSub
    } else {
      subs.push(updatedSub)
    }

    setLocal(K_SUBSCRIPTIONS, subs)
    return updatedSub
  }

  static deleteSubscription(id: string): void {
    const filtered = this.getSubscriptions().filter((s) => s.id !== id)
    setLocal(K_SUBSCRIPTIONS, filtered)
  }

  static getBudgetSummaries(memberId?: string): CategorySpendSummary[] {
    const summarizeNode = (node: BudgetTreeItem): CategorySpendSummary => ({
      categoryId: node.categoryId || node.id,
      categoryName: node.name,
      categoryColor: node.color,
      allocatedBudget: node.effectiveLimit,
      currentSpend: node.totalSpend,
      percentUsed: node.percentUsed,
      remaining: node.remaining,
      status: node.status === 'none' ? 'under' : node.status,
      transactionCount: node.transactionCount,
      isParent: !!node.children.length,
      children: node.children.map(summarizeNode),
    })
    return this.getBudgetTree(memberId).map(summarizeNode)
  }

  static getBudgetTree(memberId?: string): BudgetTreeItem[] {
    const { transactions } = inBaseCurrency(
      this.getTransactions(memberId),
      this.getAccounts(memberId),
      this.getDefaultCurrency(),
      this.getRates(),
    )
    return buildBudgetTree(this.getBudgets(), this.getCategories(), transactions)
  }
  static getBudgetById(id: string): Budget | null {
    return this.getBudgets().find((b) => b.id === id) || null
  }

  static getBudgetAncestors(budgetId: string): Budget[] {
    const budgets = this.getBudgets()
    const chain: Budget[] = []
    let curr = budgets.find((b) => b.id === budgetId)
    while (curr) {
      chain.unshift(curr)
      curr = curr.parentBudgetId ? budgets.find((b) => b.id === curr!.parentBudgetId) : undefined
    }
    return chain
  }

  static findBudgetForCategory(categoryId: string): Budget | null {
    if (!categoryId) return null
    return this.getBudgets().find((b) => b.categoryId === categoryId) || null
  }

  // Total monthly recurring commitment
  static getMonthlyRecurringCommitment(): number {
    const accounts = this.getAccounts()
    const rates = this.getRates()
    const base = this.getDefaultCurrency()
    const subs = this.getSubscriptions().filter(
      (s) => s.active && (!s.pausedUntil || s.pausedUntil <= dateKey()) && (!s.type || s.type === 'expense'),
    )
    return subs.reduce((total, raw) => {
      const account = accounts.find((a) => a.id === raw.accountId)
      if (!account || account.archived) return total
      const sub = {
        ...raw,
        amount: raw.amount * (account.currency === base ? 1 : rates[account.currency] || 0),
      }
      if (sub.frequency === 'monthly') return total + sub.amount
      if (sub.frequency === 'yearly') return total + sub.amount / 12
      if (sub.frequency === 'weekly') return total + sub.amount * 4.33
      if (sub.frequency === 'custom' && sub.customInterval && sub.customInterval > 0) {
        const interval = sub.customInterval
        const unit = sub.customUnit || 'months'
        if (unit === 'days') return total + sub.amount * (30.42 / interval)
        if (unit === 'weeks') return total + sub.amount * (4.33 / interval)
        if (unit === 'months') return total + sub.amount / interval
        if (unit === 'years') return total + sub.amount / (interval * 12)
      }
      return total + sub.amount
    }, 0)
  }

  static exportFullBackup(): FolioBackupPayload {
    return {
      version: '2.0.0',
      exportedAt: new Date().toISOString(),
      accounts: this.getAccounts('all'),
      transactions: this.getTransactions('all'),
      categories: this.getCategories(),
      budgets: this.getBudgets(),
      subscriptions: this.getSubscriptions(),
      holdings: this.getHoldings(),
      familyMembers: this.getFamilyMembers(),
      debts: this.getDebts('all'),
      goals: this.getGoals('all'),
      accountTypes: this.getAccountTypes(),
      templates: this.getTemplates(),
      userProfile: this.getUserProfile(),
      defaultCurrency: this.getDefaultCurrency(),
      overviewWidgets: this.getOverviewWidgets(),
      audit: this.getAudit(),
      rates: this.getRates(),
      migration: getLocal('folio_migration', null),
      preferences: Object.fromEntries(
        ['folio_theme', 'folio_privacy_mode', 'folio_collapsed_sections', 'folio_nav', 'folio_language', 'folio_account_layout', 'folio_home_order']
          .map((k) => [k, ledger.getItem(k) ?? ''])
          .filter(([, v]) => v),
      ),
    }
  }
  static restoreBackup(payload: FolioBackupPayload) {
    validateBackup(payload)
    const defaults = {
      familyMembers: INITIAL_FAMILY_MEMBERS.slice(0, 1),
      debts: [],
      templates: [],
      goals: [],
      accountTypes: DEFAULT_ACCOUNT_TYPES,
      userProfile: DEFAULT_USER_PROFILE,
      overviewWidgets: DEFAULT_OVERVIEW_WIDGETS,
      audit: [],
      rates: {},
      migration: null,
    }
    const data = { ...defaults, ...payload }
    const values: Record<string, unknown> = {
      accounts: data.accounts,
      transactions: data.transactions,
      categories: data.categories,
      budgets: data.budgets,
      subscriptions: data.subscriptions,
      holdings: data.holdings,
      family_members: data.familyMembers,
      debts: data.debts,
      goals: data.goals,
      account_types: data.accountTypes,
      templates: data.templates,
      user_profile: data.userProfile,
      overview_widgets: data.overviewWidgets,
      audit: data.audit,
      rates: data.rates,
      migration: data.migration,
    }
    for (const [k, v] of Object.entries(values)) setLocal('folio_' + k, v)
    for (const k of [
      'folio_theme',
      'folio_privacy_mode',
      'folio_collapsed_sections',
      'folio_nav',
      'folio_language', 'folio_account_layout', 'folio_home_order',
    ]) {
      if (data.preferences?.[k]) ledger.setItem(k, data.preferences[k])
      else ledger.removeItem(k)
    }
    this.setDefaultCurrency(data.defaultCurrency || data.userProfile.currency)
    this.setActiveMemberId('all')
  }

  static exportTransactionsCsv(): string {
    const txs = this.getTransactions()
    const categories = this.getCategories()
    const accounts = this.getAccounts()

    const headers = [
      'ID',
      'Date',
      'Type',
      'Amount',
      'Currency',
      'Category',
      'Account',
      'To account',
      'Received amount',
      'Note',
      'Tags',
      'Payee',
      'Place',
      'Time',
    ]
    function quote(input: string | number | undefined) {
      const value = String(input ?? '')
      const safe = /^\s*[=+@-]/.test(value) ? "'" + value : value
      return '"' + safe.replaceAll('"', '""') + '"'
    }
    const rows = txs.map((t) =>
      [
        t.id,
        t.date,
        t.type,
        t.amount,
        t.currency,
        categories.find((c) => c.id === t.categoryId)?.name,
        accounts.find((a) => a.id === t.accountId)?.name,
        accounts.find((a) => a.id === t.transferToAccountId)?.name,
        t.receivedAmount,
        t.note,
        t.tags.join(', '),
        t.payee,
        t.place,
        t.time,
      ]
        .map(quote)
        .join(','),
    )
    return [headers.join(','), ...rows].join('\n')
  }

  // Universal Reordering Engine
  private static swapItem<T>(items: T[], index: number, direction: 'up' | 'down'): T[] {
    const targetIndex = direction === 'up' ? index - 1 : index + 1
    if (targetIndex < 0 || targetIndex >= items.length) return items
    const updated = [...items]
    const temp = updated[index]
    updated[index] = updated[targetIndex]
    updated[targetIndex] = temp
    return updated
  }

  static moveAccount(id: string, direction: 'up' | 'down'): void {
    const accounts = this.getAccounts('all')
    const idx = accounts.findIndex((a) => a.id === id)
    if (idx < 0) return
    setLocal(K_ACCOUNTS, this.swapItem(accounts, idx, direction))
  }

  static moveBudget(id: string, direction: 'up' | 'down'): void {
    const budgets = this.getBudgets()
    const idx = budgets.findIndex((b) => b.id === id || b.categoryId === id)
    if (idx < 0) return
    setLocal(K_BUDGETS, this.swapItem(budgets, idx, direction))
  }

  static moveHolding(id: string, direction: 'up' | 'down'): void {
    const holdings = this.getHoldings()
    const idx = holdings.findIndex((h) => h.id === id)
    if (idx < 0) return
    setLocal(K_HOLDINGS, this.swapItem(holdings, idx, direction))
  }

  static moveSubscription(id: string, direction: 'up' | 'down'): void {
    const subs = this.getSubscriptions()
    const idx = subs.findIndex((s) => s.id === id)
    if (idx < 0) return
    setLocal(K_SUBSCRIPTIONS, this.swapItem(subs, idx, direction))
  }

  static moveCategory(id: string, direction: 'up' | 'down'): void {
    const cats = this.getCategories()
    const idx = cats.findIndex((c) => c.id === id)
    if (idx < 0) return
    setLocal(K_CATEGORIES, this.swapItem(cats, idx, direction))
  }
  // User Profile & Preferences
  static getUserProfile(): UserProfile {
    return getLocal<UserProfile>(K_USER_PROFILE, DEFAULT_USER_PROFILE)
  }

  static saveUserProfile(profile: Partial<UserProfile>): UserProfile {
    const current = this.getUserProfile()
    const cleanCurrency = profile.currency
      ? String(profile.currency)
          .replace(/^["']|["']$/g, '')
          .trim()
          .toUpperCase()
      : current.currency
    if (current.currency !== cleanCurrency) this.setRates({})
    const updated: UserProfile = { ...current, ...profile, currency: cleanCurrency }
    setLocal(K_USER_PROFILE, updated)
    if (profile.currency) {
      ledger.setItem(K_DEFAULT_CURRENCY, cleanCurrency)
      window.dispatchEvent(new CustomEvent('folio-currency-change', { detail: cleanCurrency }))
    }
    return updated
  }

  static getDefaultCurrency(): string {
    const profile = this.getUserProfile()
    const raw = profile.currency || ledger.getItem(K_DEFAULT_CURRENCY) || 'INR'
    return (
      String(raw)
        .replace(/^["']|["']$/g, '')
        .trim()
        .toUpperCase() || 'INR'
    )
  }

  static setDefaultCurrency(code: string): void {
    const clean = String(code)
      .replace(/^["']|["']$/g, '')
      .trim()
      .toUpperCase()
    if (clean !== this.getDefaultCurrency()) this.setRates({})
    ledger.setItem(K_DEFAULT_CURRENCY, clean)
    const profile = this.getUserProfile()
    if (profile.currency !== clean) {
      profile.currency = clean
      setLocal(K_USER_PROFILE, profile)
    }
    window.dispatchEvent(new CustomEvent('folio-currency-change', { detail: clean }))
  }
  // Family Members & Sub-Ledger
  static getFamilyMembers(): FamilyMember[] {
    return getLocal<FamilyMember[]>(K_FAMILY_MEMBERS, INITIAL_FAMILY_MEMBERS.slice(0, 1))
  }

  static saveFamilyMember(member: Omit<FamilyMember, 'id'> & { id?: string }): FamilyMember {
    const members = this.getFamilyMembers()
    const id = member.id || crypto.randomUUID()
    const existingIndex = members.findIndex((m) => m.id === id)
    const updated: FamilyMember = { ...member, id }

    if (existingIndex >= 0) {
      members[existingIndex] = updated
    } else {
      members.push(updated)
    }

    setLocal(K_FAMILY_MEMBERS, members)
    return updated
  }

  static deleteFamilyMember(id: string): void {
    if (id === 'mem-self') return // Prevent deleting primary owner
    if (this.getFamilyMembers().some((m) => m.id === id && m.isDefault))
      throw Error('Keep the primary profile.')
    const members = this.getFamilyMembers().filter((m) => m.id !== id)
    setLocal(K_FAMILY_MEMBERS, members)
    // Reassign any member accounts/transactions to self
    const accounts = this.getAccounts('all').map((a) =>
      a.memberId === id ? { ...a, memberId: 'mem-self' } : a,
    )
    setLocal(K_ACCOUNTS, accounts)
    const txs = this.getTransactions('all').map((t) =>
      t.memberId === id ? { ...t, memberId: 'mem-self' } : t,
    )
    setLocal(K_TRANSACTIONS, txs)
    for (const key of [K_GOALS, K_DEBTS, K_TEMPLATES]) {
      const rows = getLocal<{ memberId?: string }[]>(key, [])
      setLocal(
        key,
        rows.map((row) => (row.memberId === id ? { ...row, memberId: 'mem-self' } : row)),
      )
    }
    if (this.getActiveMemberId() === id) {
      this.setActiveMemberId('all')
    }
  }

  static getActiveMemberId(): string {
    return getLocal<string>(K_ACTIVE_MEMBER, 'all')
  }

  static setActiveMemberId(id: string): void {
    setLocal(K_ACTIVE_MEMBER, id)
    window.dispatchEvent(new CustomEvent('folio-member-change', { detail: id }))
  }

  // Transaction Templates
  static getTemplates(): TransactionTemplate[] {
    return getLocal<TransactionTemplate[]>(K_TEMPLATES, [])
  }

  static saveTemplate(template: Omit<TransactionTemplate, 'id'> & { id?: string }): TransactionTemplate {
    const templates = this.getTemplates()
    const id = template.id || crypto.randomUUID()
    const existingIndex = templates.findIndex((t) => t.id === id)
    const updated: TransactionTemplate = { ...template, id }

    if (existingIndex >= 0) {
      templates[existingIndex] = updated
    } else {
      templates.unshift(updated)
    }

    setLocal(K_TEMPLATES, templates)
    return updated
  }

  static deleteTemplate(id: string): void {
    const templates = this.getTemplates().filter((t) => t.id !== id)
    setLocal(K_TEMPLATES, templates)
  }

  // Lent & Borrowed Peer Debts
  static getDebts(memberId?: string): DebtRecord[] {
    const all = getLocal<DebtRecord[]>(K_DEBTS, [])
    const active = memberId !== undefined ? memberId : this.getActiveMemberId()
    if (!active || active === 'all') return all
    return all.filter((d) => d.memberId === active || (!d.memberId && active === 'mem-self'))
  }

  static saveDebt(
    debt: Omit<DebtRecord, 'id' | 'balanceRemaining' | 'payments' | 'settled'> & {
      id?: string
      balanceRemaining?: number
      payments?: DebtPayment[]
      settled?: boolean
    },
  ): DebtRecord {
    const debts = this.getDebts('all')
    const id = debt.id || crypto.randomUUID()
    const existingIndex = debts.findIndex((d) => d.id === id)
    const payments = debt.payments || (existingIndex >= 0 ? debts[existingIndex].payments : [])
    const paidSum = payments.reduce((sum, p) => sum + p.amount, 0)
    const balanceRemaining = Math.max(0, Number((debt.amount - paidSum).toFixed(2)))
    const settled = debt.settled !== undefined ? debt.settled : balanceRemaining <= 0

    const updated: DebtRecord = {
      ...debt,
      id,
      balanceRemaining,
      payments,
      settled,
      currency: debt.currency || this.getDefaultCurrency(),
      created: existingIndex >= 0 ? debts[existingIndex].created : new Date().toISOString(),
      updated: new Date().toISOString(),
    }

    if (existingIndex >= 0) {
      debts[existingIndex] = updated
    } else {
      debts.unshift(updated)
    }

    setLocal(K_DEBTS, debts)
    return updated
  }

  static deleteDebt(id: string): void {
    const debts = this.getDebts('all').filter((d) => d.id !== id)
    setLocal(K_DEBTS, debts)
  }

  static getSplitDefaults() {
    const profile = this.getUserProfile()
    const accounts = this.getAccounts('all')
    const pending = profile.splitPendingAccountId
      ? accounts.find((a) => a.id === profile.splitPendingAccountId && !a.archived)
      : undefined
    const repayment = profile.splitRepaymentAccountId
      ? accounts.find((a) => a.id === profile.splitRepaymentAccountId && !a.archived)
      : undefined
    return {
      pendingAccountId: pending?.id,
      repaymentAccountId: repayment?.id,
      pendingAccount: pending,
      repaymentAccount: repayment,
    }
  }

  static ensureTransferCategory(): string {
    const existing = this.getCategories().find((c) => c.type === 'transfer')
    if (existing) return existing.id
    this.saveCategory({
      id: 'split-transfer',
      name: 'Transfer',
      type: 'transfer',
      color: '#0d9488',
      icon: 'ArrowLeftRight',
    })
    return 'split-transfer'
  }

  static ensureSettlementCategory(type: 'income' | 'expense'): string {
    const categoryId = 'settlement-' + type
    if (!this.getCategories().some((c) => c.id === categoryId)) {
      this.saveCategory({
        id: categoryId,
        name: 'Repayments',
        color: '#0d9488',
        icon: 'Wallet',
        type,
      })
    }
    return categoryId
  }

  static ensurePendingSplitsAccount(currency?: string): Account {
    const cur = (currency || this.getDefaultCurrency()).toUpperCase()
    const defaultCur = this.getDefaultCurrency().toUpperCase()
    const profile = this.getUserProfile()
    const accounts = this.getAccounts('all')

    if (profile.splitPendingAccountId) {
      const configured = accounts.find(
        (a) => a.id === profile.splitPendingAccountId && !a.archived && a.currency === cur,
      )
      if (configured) return configured
    }

    const expectedName = cur === defaultCur ? 'Pending Splits' : `Pending Splits (${cur})`
    const named = accounts.find(
      (a) => !a.archived && a.currency === cur && a.name.trim().toLowerCase() === expectedName.toLowerCase(),
    )
    if (named) {
      if (cur === defaultCur && profile.splitPendingAccountId !== named.id) {
        this.saveUserProfile({ splitPendingAccountId: named.id })
      }
      return named
    }

    const created = this.saveAccount({
      name: expectedName,
      type: 'bank',
      currency: cur,
      balance: 0,
      color: '#0D9488',
      icon: 'HandCoins',
      notes: 'Tracks pending bill splits owed to you until repaid.',
    })
    if (cur === defaultCur) {
      this.saveUserProfile({ splitPendingAccountId: created.id })
    }
    return created
  }

  static saveSplitTransaction(
    tx: Omit<Transaction, 'id'> & { id?: string },
    peerDebts: { contactName: string; amount: number; note: string; repaymentAccountId?: string }[],
  ): Transaction {
    const validDebts = peerDebts
      .map((d) => ({ ...d, contactName: d.contactName.trim(), cents: Math.round(d.amount * 100) }))
      .filter((d) => d.contactName && d.cents > 0)

    if (!validDebts.length) return this.saveTransaction(tx)
    if (tx.type !== 'expense') throw Error('Bill splits apply to expenses only.')
    if (!tx.date || !Number.isFinite(Date.parse(tx.date))) throw Error('Check the date.')

    const accounts = this.getAccounts('all')
    const source = accounts.find((a) => a.id === tx.accountId)
    if (!source) throw Error('Select a valid payment account.')

    const totalCents = Math.round(tx.amount * 100)
    const lentCents = validDebts.reduce((sum, d) => sum + d.cents, 0)
    if (totalCents <= 0 || lentCents > totalCents) throw Error('Check the split amounts.')

    const pendingAccount = this.ensurePendingSplitsAccount(source.currency)
    if (pendingAccount.id === source.id) {
      throw Error('Choose a payment account other than Pending Splits.')
    }

    const yourShareCents = totalCents - lentCents
    const transferCategoryId = this.ensureTransferCategory()
    const defaultRepaymentId = this.getSplitDefaults().repaymentAccountId

    let expenseTx: Transaction | undefined
    if (yourShareCents > 0) {
      expenseTx = this.saveTransaction({
        ...tx,
        amount: yourShareCents / 100,
        splits: undefined,
      })
    } else if (tx.id) {
      this.deleteTransaction(tx.id)
    }

    const baseTags = Array.from(new Set([...(tx.tags || []), 'split']))
    let firstTransfer: Transaction | undefined

    for (const d of validDebts) {
      const shareAmount = d.cents / 100
      const transferTx = this.saveTransaction({
        accountId: source.id,
        transferToAccountId: pendingAccount.id,
        type: 'transfer',
        amount: shareAmount,
        receivedAmount: shareAmount,
        currency: source.currency,
        categoryId: transferCategoryId,
        date: tx.date,
        time: tx.time,
        payee: d.contactName,
        place: tx.place,
        note: tx.note ? `Split: ${tx.note}` : `Bill split (${d.contactName})`,
        tags: baseTags,
      })
      firstTransfer ??= transferTx

      const targetRepaymentId =
        d.repaymentAccountId &&
        this.getAccounts('all').some(
          (a) =>
            a.id === d.repaymentAccountId &&
            !a.archived &&
            a.currency === source.currency &&
            a.id !== pendingAccount.id,
        )
          ? d.repaymentAccountId
          : defaultRepaymentId &&
              this.getAccounts('all').some(
                (a) =>
                  a.id === defaultRepaymentId &&
                  !a.archived &&
                  a.currency === source.currency &&
                  a.id !== pendingAccount.id,
              )
            ? defaultRepaymentId
            : undefined

      this.saveDebt({
        contactName: d.contactName,
        type: 'lent',
        amount: shareAmount,
        currency: source.currency,
        date: tx.date,
        notes: d.note || (tx.note ? `Split: ${tx.note}` : undefined),
        memberId: source.memberId || 'mem-self',
        transactionId: expenseTx?.id,
        splitTransferId: transferTx.id,
        sourceAccountId: pendingAccount.id,
        repaymentAccountId: targetRepaymentId,
      })
    }

    return expenseTx ?? firstTransfer!
  }

  static recordDebtPayment(
    debtId: string,
    amount: number,
    note?: string,
    accountId?: string,
  ): DebtRecord | null {
    const debts = this.getDebts('all')
    const idx = debts.findIndex((d) => d.id === debtId)
    if (idx < 0) return null

    const debt = debts[idx]
    const pmt: DebtPayment = {
      id: crypto.randomUUID(),
      amount,
      date: dateKey(),
      note,
    }

    if (!Number.isFinite(amount) || amount <= 0 || amount > debt.balanceRemaining + 0.005)
      throw Error('Check the outstanding amount.')
    const clampedAmount = Math.min(Math.round(amount * 100) / 100, debt.balanceRemaining)
    pmt.amount = clampedAmount

    if (accountId) {
      const target = this.getAccounts('all').find((a) => a.id === accountId && !a.archived)
      if (!target || target.currency !== debt.currency)
        throw Error('Select an active account in the debt currency.')

      if (debt.sourceAccountId && debt.type === 'lent') {
        const source = this.getAccounts('all').find((a) => a.id === debt.sourceAccountId)
        if (!source) throw Error('The Pending Splits account for this debt is missing.')
        if (source.id === target.id)
          throw Error('Select a different account to receive the repayment.')
        const categoryId = this.ensureTransferCategory()
        const tx = this.saveTransaction({
          accountId: source.id,
          transferToAccountId: target.id,
          type: 'transfer',
          amount: clampedAmount,
          receivedAmount: clampedAmount,
          currency: debt.currency,
          date: pmt.date,
          categoryId,
          note: note || `Split repaid: ${debt.contactName}`,
          payee: debt.contactName,
          tags: ['settlement', 'split'],
        })
        pmt.transactionId = tx.id
      } else {
        const type = debt.type === 'lent' ? 'income' : 'expense'
        const categoryId = this.ensureSettlementCategory(type)
        const tx = this.saveTransaction({
          accountId: target.id,
          type,
          amount: clampedAmount,
          date: pmt.date,
          categoryId,
          note: note || 'Repayment',
          payee: debt.contactName,
          tags: ['settlement'],
        })
        pmt.transactionId = tx.id
      }
    }
    const payments = [...(debt.payments || []), pmt]
    const paidSum = payments.reduce((sum, p) => sum + p.amount, 0)
    const balanceRemaining = Math.max(0, Number((debt.amount - paidSum).toFixed(2)))
    const settled = balanceRemaining <= 0

    const updated: DebtRecord = {
      ...debt,
      payments,
      balanceRemaining,
      settled,
      updated: new Date().toISOString(),
    }

    debts[idx] = updated
    setLocal(K_DEBTS, debts)
    return updated
  }

  static settleAllForContact(
    contactName: string,
    currency: string,
    accountId?: string,
    note?: string,
  ): {
    count: number
    totalLent: number
    totalBorrowed: number
    transactions: Transaction[]
  } {
    const normalized = contactName.trim().toLowerCase()
    if (!normalized) throw Error('Invalid contact name.')

    const activeDebts = this.getDebts().filter(
      (d) =>
        !d.settled &&
        d.balanceRemaining > 0 &&
        d.currency === currency &&
        d.contactName.trim().toLowerCase() === normalized,
    )
    if (!activeDebts.length) {
      return { count: 0, totalLent: 0, totalBorrowed: 0, transactions: [] }
    }

    const displayName = activeDebts[0].contactName.trim()
    const target = accountId
      ? this.getAccounts('all').find((a) => a.id === accountId && !a.archived)
      : undefined
    if (accountId && (!target || target.currency !== currency)) {
      throw Error('Select an active account in the debt currency.')
    }

    // Validate all split transfer source accounts before writing any transactions.
    if (target) {
      for (const d of activeDebts) {
        if (d.type === 'lent' && d.sourceAccountId) {
          const source = this.getAccounts('all').find((a) => a.id === d.sourceAccountId)
          if (!source) throw Error('The Pending Splits account for one of these debts is missing.')
          if (source.id === target.id) {
            throw Error('Select a different account to receive the repayment.')
          }
        }
      }
    }

    const today = dateKey()
    const now = new Date().toISOString()
    const transactions: Transaction[] = []
    const txIdByDebtId = new Map<string, string | undefined>()

    const lentBySource = new Map<string, DebtRecord[]>()
    const legacyLent: DebtRecord[] = []
    const borrowed: DebtRecord[] = []

    for (const d of activeDebts) {
      if (d.type === 'lent' && d.sourceAccountId) {
        const list = lentBySource.get(d.sourceAccountId) || []
        list.push(d)
        lentBySource.set(d.sourceAccountId, list)
      } else if (d.type === 'lent') {
        legacyLent.push(d)
      } else {
        borrowed.push(d)
      }
    }

    const sumCents = (items: DebtRecord[]) =>
      items.reduce((sum, d) => sum + Math.round(d.balanceRemaining * 100), 0)

    if (target) {
      for (const [sourceAccountId, group] of lentBySource.entries()) {
        const total = sumCents(group) / 100
        const categoryId = this.ensureTransferCategory()
        const tx = this.saveTransaction({
          accountId: sourceAccountId,
          transferToAccountId: target.id,
          type: 'transfer',
          amount: total,
          receivedAmount: total,
          currency,
          date: today,
          categoryId,
          note:
            note ||
            (group.length === 1
              ? `Split repaid: ${displayName}`
              : `Settled ${group.length} splits with ${displayName}`),
          payee: displayName,
          tags: ['settlement', 'split'],
        })
        transactions.push(tx)
        for (const d of group) txIdByDebtId.set(d.id, tx.id)
      }

      if (legacyLent.length) {
        const total = sumCents(legacyLent) / 100
        const categoryId = this.ensureSettlementCategory('income')
        const tx = this.saveTransaction({
          accountId: target.id,
          type: 'income',
          amount: total,
          date: today,
          categoryId,
          note:
            note ||
            (legacyLent.length === 1
              ? `Repayment: ${displayName}`
              : `Settled ${legacyLent.length} loans with ${displayName}`),
          payee: displayName,
          tags: ['settlement'],
        })
        transactions.push(tx)
        for (const d of legacyLent) txIdByDebtId.set(d.id, tx.id)
      }

      if (borrowed.length) {
        const total = sumCents(borrowed) / 100
        const categoryId = this.ensureSettlementCategory('expense')
        const tx = this.saveTransaction({
          accountId: target.id,
          type: 'expense',
          amount: total,
          date: today,
          categoryId,
          note:
            note ||
            (borrowed.length === 1
              ? `Repaid: ${displayName}`
              : `Settled ${borrowed.length} borrowed items with ${displayName}`),
          payee: displayName,
          tags: ['settlement'],
        })
        transactions.push(tx)
        for (const d of borrowed) txIdByDebtId.set(d.id, tx.id)
      }
    }

    const activeIds = new Set(activeDebts.map((d) => d.id))
    const allDebts = this.getDebts('all').map((d) => {
      if (!activeIds.has(d.id)) return d
      const pmt: DebtPayment = {
        id: crypto.randomUUID(),
        amount: d.balanceRemaining,
        date: today,
        note: note || `Bulk settled (${displayName})`,
        transactionId: txIdByDebtId.get(d.id),
      }
      return {
        ...d,
        payments: [...(d.payments || []), pmt],
        balanceRemaining: 0,
        settled: true,
        updated: now,
      }
    })
    setLocal(K_DEBTS, allDebts)

    return {
      count: activeDebts.length,
      totalLent: sumCents(activeDebts.filter((d) => d.type === 'lent')) / 100,
      totalBorrowed: sumCents(borrowed) / 100,
      transactions,
    }
  }
  // Financial Goals
  static getGoals(memberId?: string): FinancialGoal[] {
    const goals = getLocal<FinancialGoal[]>(K_GOALS, [])
    const accounts = this.getAccounts('all')
    const active = memberId !== undefined ? memberId : this.getActiveMemberId()

    const filtered =
      !active || active === 'all'
        ? goals
        : goals.filter((g) => g.memberId === active || (!g.memberId && active === 'mem-self'))

    return filtered.map((g) => {
      if (g.linkedAccountId) {
        const acc = accounts.find((a) => a.id === g.linkedAccountId)
        if (acc) {
          return { ...g, currentAmount: Math.max(0, acc.balance) }
        }
      }
      return g
    })
  }

  static saveGoal(goal: Omit<FinancialGoal, 'id'> & { id?: string }): FinancialGoal {
    const goals = this.getGoals('all')
    const id = goal.id || crypto.randomUUID()
    const existingIndex = goals.findIndex((g) => g.id === id)

    const updated: FinancialGoal = {
      memberId:
        goals[existingIndex]?.memberId ||
        (this.getActiveMemberId() === 'all' ? 'mem-self' : this.getActiveMemberId()),
      ...goal,
      id,
      currency: goal.currency || this.getDefaultCurrency(),
      created: existingIndex >= 0 ? goals[existingIndex].created : new Date().toISOString(),
      updated: new Date().toISOString(),
    }

    if (existingIndex >= 0) {
      goals[existingIndex] = updated
    } else {
      goals.push(updated)
    }

    setLocal(K_GOALS, goals)
    return updated
  }

  static deleteGoal(id: string): void {
    const goals = this.getGoals('all').filter((g) => g.id !== id)
    setLocal(K_GOALS, goals)
  }

  // Overview Widgets Configuration
  static getOverviewWidgets(): OverviewWidgetConfig {
    return { ...DEFAULT_OVERVIEW_WIDGETS, ...getLocal<OverviewWidgetConfig>(K_OVERVIEW_WIDGETS, DEFAULT_OVERVIEW_WIDGETS) }
  }

  static saveOverviewWidgets(config: Partial<OverviewWidgetConfig>): OverviewWidgetConfig {
    const current = this.getOverviewWidgets()
    const updated = { ...current, ...config }
    setLocal(K_OVERVIEW_WIDGETS, updated)
    window.dispatchEvent(new CustomEvent('folio-widgets-change', { detail: updated }))
    return updated
  }
}
