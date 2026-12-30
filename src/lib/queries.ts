import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { FolioStore } from './store'
import type {
  Account,
  Category,
  Transaction,
  Budget,
  BudgetTreeItem,
  RecurringSubscription,
  CategorySpendSummary,
  Holding,
  PortfolioSummary,
  FolioBackupPayload,
  AccountTypeDefinition,
  UserProfile,
  FamilyMember,
  TransactionTemplate,
  DebtRecord,
  TimeframeRange,
  FinancialGoal,
  OverviewWidgetConfig,
} from './types'

export function useAccounts() {
  return useQuery<Account[]>({
    queryKey: ['accounts'],
    queryFn: () => FolioStore.getAccounts(),
  })
}

export function useTransactions() {
  return useQuery<Transaction[]>({
    queryKey: ['transactions'],
    queryFn: () => FolioStore.getTransactions(),
  })
}

export function useCategories() {
  return useQuery<Category[]>({
    queryKey: ['categories'],
    queryFn: () => FolioStore.getCategories(),
  })
}

export function useNetWorth() {
  return useQuery({
    queryKey: ['net-worth'],
    queryFn: () => FolioStore.getNetWorthSummary(),
  })
}

export function useCashflowTrends(range: TimeframeRange = '6M') {
  return useQuery({
    queryKey: ['cashflow-trends', range],
    queryFn: () => FolioStore.getCashflowTrends(range),
  })
}

export function useNetWorthHistory(range: TimeframeRange = '6M') {
  return useQuery({
    queryKey: ['net-worth-history', range],
    queryFn: () => FolioStore.getNetWorthHistory(range),
  })
}

export function useAddTransaction() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({
      peerDebts = [],
      ...tx
    }: Omit<Transaction, 'id'> & {
      id?: string
      peerDebts?: { contactName: string; amount: number; note: string; repaymentAccountId?: string }[]
    }) => {
      if (peerDebts.length > 0) {
        return Promise.resolve(FolioStore.saveSplitTransaction(tx, peerDebts))
      }
      return Promise.resolve(FolioStore.saveTransaction(tx))
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['transactions'] })
      qc.invalidateQueries({ queryKey: ['accounts'] })
      qc.invalidateQueries({ queryKey: ['debts'] })
      qc.invalidateQueries({ queryKey: ['categories'] })
      qc.invalidateQueries({ queryKey: ['net-worth'] })
      qc.invalidateQueries({ queryKey: ['budget-summaries'] })
    },
  })
}

export function useDeleteTransaction() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => {
      FolioStore.deleteTransaction(id)
      return Promise.resolve()
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['transactions'] })
      qc.invalidateQueries({ queryKey: ['accounts'] })
      qc.invalidateQueries({ queryKey: ['net-worth'] })
    },
  })
}

export function useAddAccount() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (acc: Omit<Account, 'id'> & { id?: string }) => {
      return Promise.resolve(FolioStore.saveAccount(acc))
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['accounts'] })
      qc.invalidateQueries({ queryKey: ['net-worth'] })
    },
  })
}

export function useDeleteAccount() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => {
      FolioStore.deleteAccount(id)
      return Promise.resolve()
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['accounts'] })
      qc.invalidateQueries({ queryKey: ['transactions'] })
      qc.invalidateQueries({ queryKey: ['net-worth'] })
    },
  })
}

// Phase 2: Budgets
export function useBudgets() {
  return useQuery<Budget[]>({
    queryKey: ['budgets'],
    queryFn: () => FolioStore.getBudgets(),
  })
}

export function useBudgetSummaries() {
  return useQuery<CategorySpendSummary[]>({
    queryKey: ['budget-summaries'],
    queryFn: () => FolioStore.getBudgetSummaries(),
  })
}

export function useBudgetTree(memberId?: string) {
  return useQuery<BudgetTreeItem[]>({
    queryKey: ['budget-tree', memberId],
    queryFn: () => FolioStore.getBudgetTree(memberId),
  })
}

export function useSaveBudget() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (b: Omit<Budget, 'id'> & { id?: string }) => {
      return Promise.resolve(FolioStore.saveBudget(b))
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['budgets'] })
      qc.invalidateQueries({ queryKey: ['budget-summaries'] })
      qc.invalidateQueries({ queryKey: ['budget-tree'] })
    },
  })
}

export function useDeleteBudget() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => {
      FolioStore.deleteBudget(id)
      return Promise.resolve()
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['budgets'] })
      qc.invalidateQueries({ queryKey: ['budget-summaries'] })
      qc.invalidateQueries({ queryKey: ['budget-tree'] })
    },
  })
}

// Phase 2: Subscriptions
export function useSubscriptions() {
  return useQuery<RecurringSubscription[]>({
    queryKey: ['subscriptions'],
    queryFn: () => FolioStore.getSubscriptions(),
  })
}

export function useSaveSubscription() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (sub: Omit<RecurringSubscription, 'id'> & { id?: string }) => {
      return Promise.resolve(FolioStore.saveSubscription(sub))
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['subscriptions'] })
    },
  })
}

export function useDeleteSubscription() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => {
      FolioStore.deleteSubscription(id)
      return Promise.resolve()
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['subscriptions'] })
    },
  })
}

export function useMonthlyRecurringCommitment() {
  return useQuery<number>({
    queryKey: ['subscriptions', 'commitment'],
    queryFn: () => FolioStore.getMonthlyRecurringCommitment(),
  })
}

// Phase 3: Investments & Portfolio
export function useHoldings() {
  return useQuery<Holding[]>({
    queryKey: ['holdings'],
    queryFn: () => FolioStore.getHoldings(),
  })
}

export function usePortfolioSummary() {
  return useQuery<PortfolioSummary>({
    queryKey: ['portfolio-summary'],
    queryFn: () => FolioStore.getPortfolioSummary(),
  })
}

export function useSaveHolding() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (h: Omit<Holding, 'id'> & { id?: string }) => {
      return Promise.resolve(FolioStore.saveHolding(h))
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['holdings'] })
      qc.invalidateQueries({ queryKey: ['portfolio-summary'] })
      qc.invalidateQueries({ queryKey: ['net-worth'] })
    },
  })
}

export function useDeleteHolding() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => {
      FolioStore.deleteHolding(id)
      return Promise.resolve()
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['holdings'] })
      qc.invalidateQueries({ queryKey: ['portfolio-summary'] })
      qc.invalidateQueries({ queryKey: ['net-worth'] })
    },
  })
}

export function useUpdateHoldingPrice() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, newPrice }: { id: string; newPrice: number }) => {
      FolioStore.updateHoldingPrice(id, newPrice)
      return Promise.resolve()
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['holdings'] })
      qc.invalidateQueries({ queryKey: ['portfolio-summary'] })
      qc.invalidateQueries({ queryKey: ['net-worth'] })
    },
  })
}

// Phase 4: Batch Import & Data Portability
export function useBatchImportTransactions() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (txs: (Omit<Transaction, 'id'> & { id?: string })[]) => {
      return Promise.resolve(FolioStore.batchAddTransactions(txs))
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['transactions'] })
      qc.invalidateQueries({ queryKey: ['accounts'] })
      qc.invalidateQueries({ queryKey: ['net-worth'] })
      qc.invalidateQueries({ queryKey: ['budget-summaries'] })
    },
  })
}

export function useRestoreBackup() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (payload: FolioBackupPayload) => {
      FolioStore.restoreBackup(payload)
      return Promise.resolve()
    },
    onSuccess: () => {
      qc.invalidateQueries()
    },
  })
}

// Reordering Mutations
export function useMoveAccount() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, direction }: { id: string; direction: 'up' | 'down' }) => {
      FolioStore.moveAccount(id, direction)
      return Promise.resolve()
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['accounts'] })
    },
  })
}

export function useMoveBudget() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, direction }: { id: string; direction: 'up' | 'down' }) => {
      FolioStore.moveBudget(id, direction)
      return Promise.resolve()
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['budgets'] })
      qc.invalidateQueries({ queryKey: ['budget-summaries'] })
    },
  })
}

export function useMoveHolding() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, direction }: { id: string; direction: 'up' | 'down' }) => {
      FolioStore.moveHolding(id, direction)
      return Promise.resolve()
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['holdings'] })
      qc.invalidateQueries({ queryKey: ['portfolio-summary'] })
    },
  })
}

export function useMoveSubscription() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, direction }: { id: string; direction: 'up' | 'down' }) => {
      FolioStore.moveSubscription(id, direction)
      return Promise.resolve()
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['subscriptions'] })
    },
  })
}

export function useMoveCategory() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, direction }: { id: string; direction: 'up' | 'down' }) => {
      FolioStore.moveCategory(id, direction)
      return Promise.resolve()
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['categories'] })
      qc.invalidateQueries({ queryKey: ['budget-summaries'] })
    },
  })
}

// Account Types Hooks
export function useAccountTypes() {
  return useQuery<AccountTypeDefinition[]>({
    queryKey: ['account-types'],
    queryFn: () => FolioStore.getAccountTypes(),
  })
}

export function useSaveAccountType() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (def: AccountTypeDefinition) => {
      FolioStore.saveAccountType(def)
      return Promise.resolve()
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['account-types'] })
      qc.invalidateQueries({ queryKey: ['accounts'] })
      qc.invalidateQueries({ queryKey: ['net-worth'] })
    },
  })
}

export function useDeleteAccountType() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => {
      FolioStore.deleteAccountType(id)
      return Promise.resolve()
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['account-types'] })
      qc.invalidateQueries({ queryKey: ['accounts'] })
      qc.invalidateQueries({ queryKey: ['net-worth'] })
    },
  })
}
export function useUserProfile() {
  return useQuery<UserProfile>({
    queryKey: ['user-profile'],
    queryFn: () => FolioStore.getUserProfile(),
  })
}

export function useSaveUserProfile() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (profile: Partial<UserProfile>) => {
      return Promise.resolve(FolioStore.saveUserProfile(profile))
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['user-profile'] })
      qc.invalidateQueries({ queryKey: ['accounts'] })
      qc.invalidateQueries({ queryKey: ['transactions'] })
      qc.invalidateQueries({ queryKey: ['budgets'] })
      qc.invalidateQueries({ queryKey: ['holdings'] })
      qc.invalidateQueries({ queryKey: ['portfolio-summary'] })
      qc.invalidateQueries({ queryKey: ['net-worth'] })
    },
  })
}
// Debts Hooks (Lent & Borrowed)
export function useDebts(memberId?: string) {
  return useQuery<DebtRecord[]>({
    queryKey: ['debts', memberId],
    queryFn: () => FolioStore.getDebts(memberId),
  })
}

export function useSaveDebt() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (debt: Parameters<typeof FolioStore.saveDebt>[0]) => {
      return Promise.resolve(FolioStore.saveDebt(debt))
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['debts'] })
      qc.invalidateQueries({ queryKey: ['accounts'] })
      qc.invalidateQueries({ queryKey: ['net-worth'] })
    },
  })
}

export function useDeleteDebt() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => {
      FolioStore.deleteDebt(id)
      return Promise.resolve()
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['debts'] })
    },
  })
}

export function useRecordDebtPayment() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({
      debtId,
      amount,
      note,
      accountId,
    }: {
      debtId: string
      amount: number
      note?: string
      accountId?: string
    }) => {
      return Promise.resolve(FolioStore.recordDebtPayment(debtId, amount, note, accountId))
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['debts'] })
      qc.invalidateQueries({ queryKey: ['accounts'] })
      qc.invalidateQueries({ queryKey: ['transactions'] })
      qc.invalidateQueries({ queryKey: ['categories'] })
      qc.invalidateQueries({ queryKey: ['net-worth'] })
    },
  })
}

export function useSettleAllForContact() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({
      contactName,
      currency,
      accountId,
      note,
    }: {
      contactName: string
      currency: string
      accountId?: string
      note?: string
    }) => {
      return Promise.resolve(FolioStore.settleAllForContact(contactName, currency, accountId, note))
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['debts'] })
      qc.invalidateQueries({ queryKey: ['accounts'] })
      qc.invalidateQueries({ queryKey: ['transactions'] })
      qc.invalidateQueries({ queryKey: ['categories'] })
      qc.invalidateQueries({ queryKey: ['net-worth'] })
    },
  })
}

// Family Members & Sub-Ledger Hooks
export function useFamilyMembers() {
  return useQuery<FamilyMember[]>({
    queryKey: ['family-members'],
    queryFn: () => FolioStore.getFamilyMembers(),
  })
}

export function useSaveFamilyMember() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (member: Parameters<typeof FolioStore.saveFamilyMember>[0]) => {
      return Promise.resolve(FolioStore.saveFamilyMember(member))
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['family-members'] })
    },
  })
}

export function useDeleteFamilyMember() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => {
      FolioStore.deleteFamilyMember(id)
      return Promise.resolve()
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['family-members'] })
      qc.invalidateQueries({ queryKey: ['accounts'] })
      qc.invalidateQueries({ queryKey: ['transactions'] })
      qc.invalidateQueries({ queryKey: ['net-worth'] })
    },
  })
}

// Transaction Templates Hooks
export function useTemplates() {
  return useQuery<TransactionTemplate[]>({
    queryKey: ['templates'],
    queryFn: () => FolioStore.getTemplates(),
  })
}

export function useSaveTemplate() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (template: Parameters<typeof FolioStore.saveTemplate>[0]) => {
      return Promise.resolve(FolioStore.saveTemplate(template))
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['templates'] })
    },
  })
}

export function useDeleteTemplate() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => {
      FolioStore.deleteTemplate(id)
      return Promise.resolve()
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['templates'] })
    },
  })
}
// Financial Goals Hooks
export function useGoals(memberId?: string) {
  return useQuery<FinancialGoal[]>({
    queryKey: ['goals', memberId],
    queryFn: () => FolioStore.getGoals(memberId),
  })
}

export function useSaveGoal() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (goal: Parameters<typeof FolioStore.saveGoal>[0]) => {
      return Promise.resolve(FolioStore.saveGoal(goal))
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['goals'] })
    },
  })
}

export function useDeleteGoal() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => {
      FolioStore.deleteGoal(id)
      return Promise.resolve()
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['goals'] })
    },
  })
}

// Overview Widgets Configuration Hooks
export function useOverviewWidgets() {
  return useQuery<OverviewWidgetConfig>({
    queryKey: ['overview-widgets'],
    queryFn: () => FolioStore.getOverviewWidgets(),
  })
}

export function useSaveOverviewWidgets() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (config: Partial<OverviewWidgetConfig>) => {
      return Promise.resolve(FolioStore.saveOverviewWidgets(config))
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['overview-widgets'] })
    },
  })
}
