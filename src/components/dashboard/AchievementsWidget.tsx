import { useMemo } from 'react'
import { Award, Zap, Receipt, ShieldCheck, TrendingUp, HandCoins, CheckCircle2, Lock } from 'lucide-react'
import { useTransactions, useBudgets, useDebts, useCashflowTrends, usePortfolioSummary } from '@/lib/queries'
import { computeAchievements } from '@/lib/achievements'

export function AchievementsWidget() {
  const { data: transactions = [] } = useTransactions()
  const { data: budgets = [] } = useBudgets()
  const { data: debts = [] } = useDebts()
  const { data: summary } = usePortfolioSummary()
  const { data: cashflow = [] } = useCashflowTrends('6M')

  const latestMonth = cashflow[cashflow.length - 1]
  const savingsRate = latestMonth && latestMonth.income > 0
    ? Math.round((latestMonth.net / latestMonth.income) * 100)
    : 0

  const holdings = summary?.holdings || []

  const achievements = useMemo(() => {
    return computeAchievements(transactions, budgets, holdings, debts, savingsRate)
  }, [transactions, budgets, holdings, debts, savingsRate])

  const unlockedCount = achievements.filter((a) => a.unlocked).length

  const getIcon = (name: string) => {
    switch (name) {
      case 'Zap': return <Zap className="h-4 w-4 text-amber-500" />
      case 'Receipt': return <Receipt className="h-4 w-4 text-blue-500" />
      case 'ShieldCheck': return <ShieldCheck className="h-4 w-4 text-emerald-500" />
      case 'TrendingUp': return <TrendingUp className="h-4 w-4 text-purple-500" />
      case 'HandCoins': return <HandCoins className="h-4 w-4 text-cyan-500" />
      default: return <Award className="h-4 w-4 text-primary" />
    }
  }

  return (
    <div className="rounded-xl border border-border bg-card p-4 sm:p-5 space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between pb-3 border-b border-border/60">
        <div className="flex items-center gap-2.5">
          <div className="h-7 w-7 rounded-md bg-primary/10 text-primary flex items-center justify-center">
            <Award className="h-4 w-4" />
          </div>
          <div>
            <h3 className="font-mono text-sm font-bold text-foreground">
              Financial Milestones & Badges
            </h3>
            <p className="text-[11px] text-muted-foreground font-mono">
              {unlockedCount} of {achievements.length} achievements unlocked
            </p>
          </div>
        </div>

        <span className="text-[10px] font-mono px-2 py-0.5 rounded-full font-bold uppercase bg-primary/15 text-primary border border-primary/20">
          Level {Math.max(1, Math.floor(unlockedCount / 2) + 1)}
        </span>
      </div>

      {/* Badges Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
        {achievements.map((item) => (
          <div
            key={item.id}
            className={`p-3 rounded-lg border flex flex-col justify-between text-center relative transition-all ${
              item.unlocked
                ? 'bg-card border-border hover:border-primary/50 shadow-xs'
                : 'bg-muted/20 border-border/50 opacity-60'
            }`}
          >
            <div className="flex flex-col items-center gap-1.5">
              <div className={`h-8 w-8 rounded-full flex items-center justify-center ${
                item.unlocked ? 'bg-primary/10' : 'bg-muted'
              }`}>
                {item.unlocked ? getIcon(item.icon) : <Lock className="h-3.5 w-3.5 text-muted-foreground" />}
              </div>

              <div className="font-mono text-xs font-bold text-foreground leading-tight">
                {item.title}
              </div>

              <p className="text-[10px] text-muted-foreground line-clamp-2 leading-tight">
                {item.description}
              </p>
            </div>

            <div className="mt-2.5 pt-2 border-t border-border/40">
              {item.unlocked ? (
                <span className="text-[9px] font-mono font-bold text-emerald-500 flex items-center justify-center gap-0.5">
                  <CheckCircle2 className="h-2.5 w-2.5" /> Unlocked
                </span>
              ) : (
                <div className="space-y-0.5">
                  <div className="w-full bg-muted rounded-full h-1 overflow-hidden">
                    <div
                      className="bg-primary/60 h-full rounded-full"
                      style={{ width: `${item.progress}%` }}
                    />
                  </div>
                  <span className="text-[9px] font-mono text-muted-foreground block">
                    {item.progress}%
                  </span>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
