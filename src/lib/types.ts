export type AccountNature = 'asset' | 'liability'

export interface AccountTypeDefinition {
  id: string
  label: string
  nature: AccountNature
  color?: string
  icon?: string
  isDefault?: boolean
}

export type AccountType = 'bank' | 'credit' | 'investment' | 'cash' | 'loan' | string

export interface Account {
  excluded?: boolean
  id: string
  name: string
  type: AccountType
  currency: string
  balance: number
  color: string
  icon?: string
  archived?: boolean
  notes?: string
  memberId?: string
  created?: string
  updated?: string
  creditLimit?: number
  statementDay?: number
  dueDay?: number
  dueReminderDays?: number
  holderName?: string
  bankName?: string
  accountNumber?: string
  parentId?: string
  annualRate?: number
  installment?: number
}

export type CategoryType = 'income' | 'expense' | 'transfer'

export interface Category {
  id: string
  name: string
  type: CategoryType
  parentId?: string
  color: string
  icon: string
}

export type TransactionType = 'income' | 'expense' | 'transfer'

export interface TransactionAttachment {
  id: string
  name: string
  type: string // 'image/jpeg' | 'image/png' | 'application/pdf'
  size: number // bytes
  dataUrl: string // compressed base64 data URI
  uploadedAt: string
}

export interface TransactionSplit {
  id: string
  categoryId: string
  amount: number
  note?: string
}

export interface Transaction {
  id: string
  accountId: string
  categoryId: string
  budgetId?: string
  amount: number
  currency?: string
  type: TransactionType
  date: string // YYYY-MM-DD
  time?: string // HH:mm (e.g. "14:35")
  note: string
  payee?: string // Person or merchant name
  place?: string // Location / venue
  memberId?: string // Assigned family member
  tags: string[]
  splits?: TransactionSplit[]
  attachments?: TransactionAttachment[]
  receivedAmount?: number
  exchangeRate?: number
  recurringId?: string
  refundOfId?: string
  transferToAccountId?: string
  created?: string
}

export interface DebtPayment {
  transactionId?: string
  id: string
  amount: number
  date: string
  note?: string
}

export interface DebtRecord {
  transactionId?: string
  splitTransferId?: string
  sourceAccountId?: string
  repaymentAccountId?: string
  id: string
  contactName: string
  type: 'lent' | 'borrowed'
  amount: number
  balanceRemaining: number
  currency: string
  date: string
  dueDate?: string
  notes?: string
  settled: boolean
  payments: DebtPayment[]
  memberId?: string
  created?: string
  updated?: string
}

export interface FamilyMember {
  id: string
  name: string
  relationship: 'self' | 'partner' | 'child' | 'parent' | 'other'
  avatarColor: string
  isDefault?: boolean
}

export interface TransactionTemplate {
  budgetId?: string
  transferToAccountId?: string
  receivedAmount?: number
  id: string
  name: string
  type: TransactionType
  amount: number
  categoryId: string
  accountId: string
  currency?: string
  payee?: string
  place?: string
  tags: string[]
  memberId?: string
}
export interface UserProfile {
  planningBuffers?: Record<string, number>
  splitPendingAccountId?: string
  splitRepaymentAccountId?: string
  name: string
  email: string
  role?: string
  currency: string
  avatarColor?: string
}

export const DEFAULT_USER_PROFILE: UserProfile = {
  name: 'Owner',
  email: '',
  role: 'Owner & Admin',
  currency: 'INR',
  avatarColor: '#8B5CF6',
}

export type AssetClass = 'equity' | 'crypto' | 'fixed_income' | 'commodity' | 'real_estate' | 'cash'

export interface Holding {
  id: string
  accountId: string
  symbol: string
  name: string
  assetClass: AssetClass
  quantity: number
  avgCostBasis: number
  currentPrice: number
  currency: string
  notes?: string
  lastPriceUpdate?: string
  created?: string
  updated?: string
  annualRate?: number
  maturityDate?: string
  startDate?: string
  compoundsPerYear?: number
}

export interface HoldingPerformance extends Holding {
  totalCost: number
  currentValue: number
  unrealizedPnL: number
  unrealizedPnLPercent: number
  portfolioWeight: number
}

export interface PortfolioSummary {
  totalPortfolioValue: number
  totalCostBasis: number
  totalUnrealizedPnL: number
  totalReturnPercent: number
  assetClassAllocation: {
    assetClass: AssetClass
    label: string
    value: number
    percent: number
    color: string
  }[]
  holdings: HoldingPerformance[]
}

export type TimeframeRange = '1M' | '3M' | '6M' | '1Y' | 'YTD' | 'ALL'

export interface NetWorthPoint {
  date: string
  netWorth: number
  assets: number
  liabilities: number
}

export interface CashflowPoint {
  month: string
  income: number
  expenses: number
  net: number
}

export interface FinancialGoal {
  id: string
  title: string
  targetAmount: number
  currentAmount: number
  currency?: string
  targetDate: string
  linkedAccountId?: string
  category: 'savings' | 'debt_payoff' | 'investment' | 'purchase'
  color: string
  icon: string
  memberId?: string
  notes?: string
  created?: string
  updated?: string
}

export interface OverviewWidgetConfig {
  repeatYesterday: boolean
  lastMonthFlow: boolean
  weeklyHabits: boolean
  accountStrip: boolean
  reportLinks: boolean
  trackedBudgets: boolean
  compactHome: boolean
  stackHome: boolean
  showIncome: boolean
  showExpense: boolean
  showNet: boolean
  kpiCards: boolean
  insightsAlerts: boolean
  financialGoals: boolean
  calendarHeatmap: boolean
  trendProjections: boolean
  durationCharts: boolean
  recentTransactions: boolean
  achievements: boolean
}

export const DEFAULT_OVERVIEW_WIDGETS: OverviewWidgetConfig = {
  repeatYesterday: true,
  lastMonthFlow: true,
  weeklyHabits: true,
  accountStrip: true,
  reportLinks: true,
  trackedBudgets: true,
  compactHome: false,
  stackHome: false,
  showIncome: true,
  showExpense: true,
  showNet: true,
  kpiCards: true,
  insightsAlerts: true,
  financialGoals: true,
  calendarHeatmap: true,
  trendProjections: true,
  durationCharts: true,
  recentTransactions: true,
  achievements: true,
}

export interface Budget {
  id: string
  name?: string
  categoryId?: string
  amount: number
  period: 'monthly' | 'yearly' | 'weekly' | 'custom'
  parentBudgetId?: string | null
  color?: string
  icon?: string
  notes?: string
  autoSumChildren?: boolean
  order?: number
  isParent?: boolean
  childCategoryIds?: string[]
  created?: string
  updated?: string
  isRolling?: boolean
  customStartDay?: number
  customStartDate?: string
  customEndDate?: string
  alertPercent?: number
  accountIds?: string[]
  excludedCategoryIds?: string[]
  categoryIds?: string[]
  showOnHome?: boolean
  manual?: boolean
  allExpenses?: boolean
}

export interface BudgetTreeItem extends Budget {
  name: string
  color: string
  icon: string
  depth: number
  path: string[]
  uniqueRootSpend: number
  directSpend: number
  totalSpend: number
  carry: number
  effectiveLimit: number
  percentUsed: number
  remaining: number
  status: 'under' | 'warning' | 'over' | 'none'
  children: BudgetTreeItem[]
  transactionCount: number
}

export type BillingFrequency = 'monthly' | 'yearly' | 'weekly' | 'custom'
export type CustomCadenceUnit = 'days' | 'weeks' | 'months' | 'years'

export interface RecurringSubscription {
  id: string
  name: string
  categoryId: string
  accountId: string
  amount: number
  frequency: BillingFrequency
  customInterval?: number
  customUnit?: CustomCadenceUnit
  billingDay: number // 1-31
  nextDueDate: string // YYYY-MM-DD
  active: boolean
  url?: string
  color?: string
  icon?: string
  notes?: string
  autoRecord?: boolean
  type?: TransactionType
  transferToAccountId?: string
  reminderDaysBefore?: number
  pausedUntil?: string
}

export interface CategorySpendSummary {
  categoryId: string
  categoryName: string
  categoryColor: string
  allocatedBudget: number | null
  currentSpend: number
  percentUsed: number
  remaining: number
  status: 'under' | 'warning' | 'over'
  transactionCount: number
  isParent?: boolean
  parentId?: string
  children?: CategorySpendSummary[]
}

export interface CsvColumnMapping {
  dateColumn: string
  descriptionColumn: string
  amountColumn?: string
  debitColumn?: string
  creditColumn?: string
  categoryColumn?: string
}

export interface ParsedCsvRow {
  raw: Record<string, string>
  date: string
  description: string
  amount: number
  type: 'expense' | 'income'
  categoryId: string
  isDuplicate: boolean
  selected: boolean
}

export interface CategorizationRule {
  keyword: string
  categoryId: string
}

export interface FolioBackupPayload {
  migration?: unknown
  familyMembers?: FamilyMember[]
  userProfile?: UserProfile
  accountTypes?: AccountTypeDefinition[]
  defaultCurrency?: string
  overviewWidgets?: OverviewWidgetConfig
  goals?: FinancialGoal[]
  templates?: TransactionTemplate[]
  debts?: DebtRecord[]
  rates?: Record<string, number>
  audit?: AuditEntry[]
  preferences?: Record<string, string>

  version: string
  exportedAt: string
  accounts: Account[]
  transactions: Transaction[]
  categories: Category[]
  budgets: Budget[]
  subscriptions: RecurringSubscription[]
  holdings: Holding[]
}

// Phase 5: Reports & Analytics Engine
export type ReportTimeframePreset =
  'this_month' | 'last_month' | 'last_3_months' | 'ytd' | 'full_year' | 'all_time' | 'custom'

export type FilterSelectionMode = 'include' | 'exclude'

export interface FilterDimension<T = string> {
  mode: FilterSelectionMode
  selected: T[]
}

export interface ReportFilterCriteria {
  preset: ReportTimeframePreset
  startDate: string
  endDate: string
  flowType: 'all' | 'expense' | 'income'
  categories: FilterDimension<string>
  accounts: FilterDimension<string>
  tags: FilterDimension<string>
  people?: FilterDimension<string>
  budgets: FilterDimension<string>
}

export interface ReportCategorySummary {
  categoryId: string
  categoryName: string
  categoryColor: string
  totalAmount: number
  transactionCount: number
  percentOfTotal: number
  averageTransaction: number
}

export interface ReportTagSummary {
  tag: string
  totalAmount: number
  transactionCount: number
  percentOfTotal: number
}

export interface ReportPeriodSummary {
  totalInflow: number
  totalOutflow: number
  netSurplus: number
  savingsRate: number
  transactionCount: number
  categoryBreakdown: ReportCategorySummary[]
  tagBreakdown: ReportTagSummary[]
  timeSeriesData: {
    period: string
    inflow: number
    outflow: number
    net: number
  }[]
}

export interface AuditEntry {
  id: string
  at: string
  action: string
  before?: Transaction
  after?: Transaction
}
