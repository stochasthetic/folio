import type { Transaction, Budget, Holding, DebtRecord } from './types'

export interface Achievement {
  id: string
  title: string
  description: string
  icon: string
  unlocked: boolean
  progress: number // 0 - 100
  badge: string
}

export function computeAchievements(
  transactions: Transaction[],
  budgets: Budget[],
  holdings: Holding[],
  debts: DebtRecord[],
  savingsRate: number
): Achievement[] {
  const txCount = transactions.length
  const settledDebtsCount = debts.filter((d) => d.settled).length
  const totalDebtsCount = debts.length
  const holdingsCount = holdings.length

  const hasMultiCurrency = new Set(transactions.map(t=>t.currency).filter(Boolean)).size>1

  return [
    {
      id: 'first-entry',
      title: 'First Flow',
      description: 'Logged your first transaction in Folio',
      icon: 'Zap',
      unlocked: txCount >= 1,
      progress: Math.min(100, txCount * 100),
      badge: 'Starter',
    },
    {
      id: 'ledger-regular',
      title: 'Ledger Habit',
      description: 'Logged 10 or more transactions',
      icon: 'Receipt',
      unlocked: txCount >= 10,
      progress: Math.min(100, Math.round((txCount / 10) * 100)),
      badge: 'Habit',
    },
    {
      id: 'high-saver',
      title: 'Savings Hero',
      description: 'Achieved a monthly savings rate of 30% or higher',
      icon: 'ShieldCheck',
      unlocked: savingsRate >= 30,
      progress: Math.min(100, Math.round((savingsRate / 30) * 100)),
      badge: 'Wealth',
    },
    {
      id: 'portfolio-investor',
      title: 'Capital Allocator',
      description: 'Tracked 3 or more asset positions in portfolio',
      icon: 'TrendingUp',
      unlocked: holdingsCount >= 3,
      progress: Math.min(100, Math.round((holdingsCount / 3) * 100)),
      badge: 'Investor',
    },
    {
      id: 'peer-reliability',
      title: 'Clean Slate',
      description: 'All peer loans and borrowed funds settled',
      icon: 'HandCoins',
      unlocked: totalDebtsCount > 0 && settledDebtsCount === totalDebtsCount,
      progress: totalDebtsCount > 0 ? Math.round((settledDebtsCount / totalDebtsCount) * 100) : 0,
      badge: 'Honor',
    },
    {
      id: 'disciplined-budget',
      title: 'Under Cap',
      description: 'Active budgets defined to control lifestyle expenses',
      icon: 'Target',
      unlocked: budgets.length >= 3,
      progress: Math.min(100, Math.round((budgets.length / 3) * 100)),
      badge: 'Budget',
    },
    {
      id: 'multi-curr-trader',
      title: 'Global Citizen',
      description: 'Recorded transactions in foreign currencies',
      icon: 'Coins',
      unlocked: hasMultiCurrency,
      progress: hasMultiCurrency ? 100 : 0,
      badge: 'Global',
    },
    {
      id: 'centurion',
      title: 'Century Club',
      description: 'Logged 100+ transactions in your command center',
      icon: 'Award',
      unlocked: txCount >= 100,
      progress: Math.min(100, Math.round((txCount / 100) * 100)),
      badge: 'Veteran',
    },
  ]
}
