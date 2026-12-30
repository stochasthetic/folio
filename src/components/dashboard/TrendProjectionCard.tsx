import { useMemo } from 'react'
import { Flame, AlertTriangle, ShieldCheck } from 'lucide-react'
import { usePrivacy } from '@/lib/privacy'
import { useCurrency } from '@/lib/currency'
import type { Transaction } from '@/lib/types'

interface Props {
  transactions: Transaction[]
  totalMonthlyBudget: number
  liquidCash: number
}

export function TrendProjectionCard({
  transactions,
  totalMonthlyBudget,
  liquidCash,
}: Props) {
  const {formatAmount:formatCurrency}=usePrivacy()
  const { defaultCurrency } = useCurrency()

  const {
    currentMonthSpend,
    dailyBurnRate,
    daysRemaining,
    projectedSpend,
    isOverBudget,
    projectedVariance,
    runwayMonths,
    pctProjectedUsed,
  } = useMemo(() => {
    const now = new Date()
    const year = now.getFullYear()
    const month = now.getMonth()
    const currentDay = now.getDate()
    const totalDaysInMonth = new Date(year, month + 1, 0).getDate()
    const daysLeft = totalDaysInMonth - currentDay

    // Current month spend
    const currentMonthPrefix = `${year}-${String(month + 1).padStart(2, '0')}`
    const currentMonthTxs = transactions.filter(
      (t) => t.type === 'expense' && t.date.startsWith(currentMonthPrefix)
    )
    const monthSpend = currentMonthTxs.reduce((sum, t) => sum + t.amount, 0)

    // Last 30 days spend for rolling velocity
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)
    const thirtyDaysSpend = transactions
      .filter((t) => t.type === 'expense' && new Date(t.date) >= thirtyDaysAgo)
      .reduce((sum, t) => sum + t.amount, 0)

    const dailyBurn = thirtyDaysSpend > 0 ? thirtyDaysSpend / 30 : (monthSpend / Math.max(1, currentDay))
    const proj = monthSpend + (dailyBurn * daysLeft)

    const over = totalMonthlyBudget > 0 && proj > totalMonthlyBudget
    const variance = totalMonthlyBudget > 0 ? proj - totalMonthlyBudget : 0
    const runway = dailyBurn > 0 ? Math.round((liquidCash / (dailyBurn * 30)) * 10) / 10 : 99

    const pctUsed = totalMonthlyBudget > 0 ? Math.round((proj / totalMonthlyBudget) * 100) : 0

    return {
      currentMonthSpend: monthSpend,
      dailyBurnRate: dailyBurn,
      daysRemaining: daysLeft,
      projectedSpend: proj,
      isOverBudget: over,
      projectedVariance: variance,
      runwayMonths: runway,
      pctProjectedUsed: pctUsed,
    }
  }, [transactions, totalMonthlyBudget, liquidCash])

  const cur = defaultCurrency

  return (
    <div className="rounded-xl border border-border bg-card p-4 sm:p-5 space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between pb-3 border-b border-border/60">
        <div className="flex items-center gap-2.5">
          <div className="h-7 w-7 rounded-md bg-amber-500/10 text-amber-500 flex items-center justify-center">
            <Flame className="h-4 w-4" />
          </div>
          <div>
            <h3 className="font-mono text-sm font-bold text-foreground">
              Expense Velocity & Forecast
            </h3>
            <p className="text-[11px] text-muted-foreground font-mono">
              Rolling 30-day burn rate and end-of-month pacing
            </p>
          </div>
        </div>

        <span className={`text-[10px] font-mono px-2 py-0.5 rounded-full font-bold uppercase flex items-center gap-1 ${
          isOverBudget
            ? 'bg-destructive/15 text-destructive border border-destructive/20'
            : 'bg-emerald-500/15 text-emerald-500 border border-emerald-500/20'
        }`}>
          {isOverBudget ? (
            <>
              <AlertTriangle className="h-3 w-3" />
              <span>Over Pacing</span>
            </>
          ) : (
            <>
              <ShieldCheck className="h-3 w-3" />
              <span>On Track</span>
            </>
          )}
        </span>
      </div>

      {/* KPI Metric Triad */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono">
        <div className="p-3 rounded-lg border border-border bg-muted/30">
          <span className="text-[10px] uppercase text-muted-foreground block">
            Daily Burn Velocity
          </span>
          <div className="mt-1 text-base font-bold text-foreground tnum">
            {formatCurrency(dailyBurnRate, cur)}/day
          </div>
          <span className="text-[10px] text-muted-foreground block mt-0.5">
            {daysRemaining} days remaining in month
          </span>
        </div>

        <div className="p-3 rounded-lg border border-border bg-muted/30">
          <span className="text-[10px] uppercase text-muted-foreground block">
            Projected Month-End
          </span>
          <div className={`mt-1 text-base font-bold tnum ${isOverBudget ? 'text-destructive' : 'text-foreground'}`}>
            {formatCurrency(projectedSpend, cur)}
          </div>
          <span className="text-[10px] text-muted-foreground block mt-0.5">
            {!totalMonthlyBudget?'No single monthly cap':isOverBudget
              ? `+${formatCurrency(projectedVariance, cur)} over cap`
              : `${formatCurrency(Math.max(0, totalMonthlyBudget - projectedSpend), cur)} buffer`}
          </span>
        </div>

        <div className="p-3 rounded-lg border border-border bg-muted/30">
          <span className="text-[10px] uppercase text-muted-foreground block">
            Liquid Cash Runway
          </span>
          <div className="mt-1 text-base font-bold text-primary tnum">
            {runwayMonths >= 99 ? '99+ mos' : `${runwayMonths} mos`}
          </div>
          <span className="text-[10px] text-muted-foreground block mt-0.5">
            Based on {formatCurrency(liquidCash, cur)} liquid
          </span>
        </div>
      </div>

      {/* Pacing Visual Bar */}
      {totalMonthlyBudget > 0 && (
        <div className="space-y-1.5 pt-1">
          <div className="flex items-center justify-between text-xs font-mono">
            <span className="text-muted-foreground">
              Current Spend ({formatCurrency(currentMonthSpend, cur)}) + Projected Pacing
            </span>
            <span className="font-bold text-foreground">
              {pctProjectedUsed}% of {formatCurrency(totalMonthlyBudget, cur)} cap
            </span>
          </div>

          <div className="w-full bg-muted rounded-full h-2.5 overflow-hidden flex">
            {/* Current spend segment */}
            <div
              className="bg-primary h-full transition-all"
              style={{ width: `${Math.min(100, Math.round((currentMonthSpend / totalMonthlyBudget) * 100))}%` }}
              title={`Current Spend: ${formatCurrency(currentMonthSpend, cur)}`}
            />
            {/* Projected segment */}
            <div
              className={`h-full opacity-60 transition-all ${isOverBudget ? 'bg-destructive' : 'bg-primary/50'}`}
              style={{
                width: `${Math.min(
                  Math.max(0, 100 - Math.round((currentMonthSpend / totalMonthlyBudget) * 100)),
                  Math.max(0, pctProjectedUsed - Math.round((currentMonthSpend / totalMonthlyBudget) * 100))
                )}%`,
              }}
              title={`Projected additions: ${formatCurrency(projectedSpend - currentMonthSpend, cur)}`}
            />
          </div>
        </div>
      )}
    </div>
  )
}
