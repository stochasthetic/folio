import { useState, useMemo, useEffect } from 'react'
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  ReferenceLine,
} from 'recharts'
import { Flame, ShieldCheck, Sparkles, RefreshCw } from 'lucide-react'
import { useNetWorth, useCashflowTrends } from '@/lib/queries'
import { useCurrency, formatCurrency } from '@/lib/currency'
import { calculateFireMilestones } from '@/lib/math/fire'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

export function FireSimulator() {
  const { data: nw } = useNetWorth()
  const { data: cashflow = [] } = useCashflowTrends('6M')
  const { defaultCurrency, symbol } = useCurrency()

  const liveNetWorth = nw?.netWorth || 0
  const avgExpense = useMemo(() => {
    if (cashflow.length === 0) return 2500
    const sum = cashflow.reduce((s, c) => s + c.expenses, 0)
    return Math.round(sum / cashflow.length)
  }, [cashflow])

  const avgSavings = useMemo(() => {
    if (cashflow.length === 0) return 3500
    const sum = cashflow.reduce((s, c) => s + Math.max(0, c.net), 0)
    return Math.round(sum / cashflow.length)
  }, [cashflow])

  // Simulator State
  const [currentAge, setCurrentAge] = useState<number>(28)
  const [targetAge, setTargetAge] = useState<number>(45)
  const [netWorth, setNetWorth] = useState<number>(liveNetWorth || 97000)
  const [monthlySpend, setMonthlySpend] = useState<number>(avgExpense)
  const [monthlySave, setMonthlySave] = useState<number>(avgSavings)
  const [swrPercent, setSwrPercent] = useState<number>(4.0)
  const [expectedReturn, setExpectedReturn] = useState<number>(8.0)
  const [inflation, setInflation] = useState<number>(3.0)

  // Sync with live net worth when loaded
  useEffect(() => {
    if (liveNetWorth > 0) {
      setNetWorth(liveNetWorth)
    }
  }, [liveNetWorth])

  const milestones = useMemo(() => {
    return calculateFireMilestones({
      currentAge: Number(currentAge) || 20,
      targetRetirementAge: Number(targetAge) || 50,
      currentNetWorth: Number(netWorth) || 0,
      monthlyExpenses: Number(monthlySpend) || 0,
      monthlySavings: Number(monthlySave) || 0,
      safeWithdrawalRatePercent: Number(swrPercent) || 4.0,
      expectedReturnRatePercent: Number(expectedReturn) || 7.0,
      inflationRatePercent: Number(inflation) || 2.5,
    })
  }, [currentAge, targetAge, netWorth, monthlySpend, monthlySave, swrPercent, expectedReturn, inflation])

  const cur = defaultCurrency

  const handleResetToLive = () => {
    setNetWorth(liveNetWorth)
    setMonthlySpend(avgExpense)
    setMonthlySave(avgSavings)
  }

  const fireProgressPct = milestones.traditionalFireNumber > 0
    ? Math.min(100, Math.round((netWorth / milestones.traditionalFireNumber) * 100))
    : 0

  return (
    <div className="space-y-6">
      {/* Controls & Inputs Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Sliders Card */}
        <div className="xl:col-span-1 rounded-xl border border-border bg-card p-5 space-y-4">
          <div className="flex items-center justify-between pb-2 border-b border-border/60">
            <div className="flex items-center gap-2">
              <Flame className="h-4 w-4 text-amber-500" />
              <h3 className="font-mono text-sm font-bold text-foreground">
                FIRE Assumptions
              </h3>
            </div>
            <button
              type="button"
              onClick={handleResetToLive}
              className="text-[10px] font-mono text-primary hover:underline flex items-center gap-1 cursor-pointer"
              title="Sync with live ledger data"
            >
              <RefreshCw className="h-3 w-3" />
              <span>Live Data</span>
            </button>
          </div>

          {/* Current Net Worth */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs font-mono">
              <Label htmlFor="fire-nw" className="text-muted-foreground uppercase text-[10px]">
                Current Net Worth ({symbol})
              </Label>
              <span className="font-bold text-foreground">{formatCurrency(netWorth, cur)}</span>
            </div>
            <Input
              id="fire-nw"
              type="number"
              step="1000"
              value={netWorth || ''}
              onChange={(e) => setNetWorth(parseFloat(e.target.value) || 0)}
              className="font-mono font-bold text-sm h-10"
            />
          </div>

          {/* Monthly Expenses */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs font-mono">
              <Label htmlFor="fire-exp" className="text-muted-foreground uppercase text-[10px]">
                Monthly Living Cost ({symbol})
              </Label>
              <span className="font-bold text-red-500">{formatCurrency(monthlySpend, cur)}/mo</span>
            </div>
            <Input
              id="fire-exp"
              type="number"
              step="100"
              value={monthlySpend || ''}
              onChange={(e) => setMonthlySpend(parseFloat(e.target.value) || 0)}
              className="font-mono font-bold text-sm h-10"
            />
          </div>

          {/* Monthly Savings */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs font-mono">
              <Label htmlFor="fire-save" className="text-muted-foreground uppercase text-[10px]">
                Monthly Investment Contribution
              </Label>
              <span className="font-bold text-emerald-500">{formatCurrency(monthlySave, cur)}/mo</span>
            </div>
            <Input
              id="fire-save"
              type="number"
              step="100"
              value={monthlySave || ''}
              onChange={(e) => setMonthlySave(parseFloat(e.target.value) || 0)}
              className="font-mono font-bold text-sm h-10"
            />
          </div>

          {/* Ages Grid */}
          <div className="grid grid-cols-2 gap-3 pt-2 border-t border-border/50">
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[10px] font-mono">
                <span className="text-muted-foreground uppercase">Current Age</span>
                <span className="font-bold text-foreground">{currentAge}</span>
              </div>
              <input
                type="range"
                min="18"
                max="65"
                value={currentAge}
                onChange={(e) => setCurrentAge(parseInt(e.target.value, 10))}
                className="w-full accent-primary cursor-pointer"
              />
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-[10px] font-mono">
                <span className="text-muted-foreground uppercase">Target Age</span>
                <span className="font-bold text-primary">{targetAge}</span>
              </div>
              <input
                type="range"
                min={currentAge + 1}
                max="75"
                value={targetAge}
                onChange={(e) => setTargetAge(parseInt(e.target.value, 10))}
                className="w-full accent-primary cursor-pointer"
              />
            </div>
          </div>

          {/* Safe Withdrawal Rate Slider */}
          <div className="space-y-1.5 pt-2 border-t border-border/50">
            <div className="flex items-center justify-between text-xs font-mono">
              <Label className="text-muted-foreground uppercase text-[10px]">
                Safe Withdrawal Rate (SWR)
              </Label>
              <span className="font-bold text-amber-500">{swrPercent}%</span>
            </div>
            <input
              type="range"
              min="3.0"
              max="5.0"
              step="0.1"
              value={swrPercent}
              onChange={(e) => setSwrPercent(parseFloat(e.target.value))}
              className="w-full accent-amber-500 cursor-pointer"
            />
            <div className="flex justify-between text-[10px] font-mono text-muted-foreground">
              <span>Ultra-Safe 3.25%</span>
              <span>Trinity 4.0%</span>
              <span>5.0%</span>
            </div>
          </div>

          {/* Expected Return & Inflation */}
          <div className="grid grid-cols-2 gap-3 pt-2 border-t border-border/50 text-xs font-mono">
            <div>
              <span className="text-[10px] text-muted-foreground uppercase block">Expected CAGR</span>
              <span className="font-bold text-foreground">{expectedReturn}%</span>
              <input
                type="range"
                min="4"
                max="16"
                step="0.5"
                value={expectedReturn}
                onChange={(e) => setExpectedReturn(parseFloat(e.target.value))}
                className="w-full accent-primary mt-1"
              />
            </div>

            <div>
              <span className="text-[10px] text-muted-foreground uppercase block">Inflation</span>
              <span className="font-bold text-foreground">{inflation}%</span>
              <input
                type="range"
                min="1"
                max="8"
                step="0.5"
                value={inflation}
                onChange={(e) => setInflation(parseFloat(e.target.value))}
                className="w-full accent-primary mt-1"
              />
            </div>
          </div>
        </div>

        {/* Projections & Milestone Cards */}
        <div className="xl:col-span-2 space-y-4">
          {/* Milestone Cards Quad */}
          <div className="grid grid-cols-1 min-[440px]:grid-cols-2 2xl:grid-cols-4 [overflow-wrap:anywhere] gap-3">
            {/* Lean FIRE */}
            <div className="p-3.5 rounded-xl border border-border bg-card space-y-1">
              <div className="flex items-center justify-between text-[10px] font-mono uppercase text-muted-foreground">
                <span>Lean FIRE (75%)</span>
                <span className="text-emerald-500">Basic</span>
              </div>
              <div className="text-base sm:text-lg font-mono font-bold text-foreground tnum">
                {formatCurrency(milestones.leanFireNumber, cur)}
              </div>
              <span className="text-[10px] font-mono text-muted-foreground block">
                {formatCurrency(monthlySpend * 0.75, cur)}/mo
              </span>
            </div>

            {/* Traditional FIRE */}
            <div className="p-3.5 rounded-xl border border-primary/40 bg-primary/5 space-y-1">
              <div className="flex items-center justify-between text-[10px] font-mono uppercase text-primary">
                <span>Traditional (100%)</span>
                <ShieldCheck className="h-3 w-3" />
              </div>
              <div className="text-base sm:text-lg font-mono font-bold text-primary tnum">
                {formatCurrency(milestones.traditionalFireNumber, cur)}
              </div>
              <span className="text-[10px] font-mono text-muted-foreground block">
                {formatCurrency(monthlySpend, cur)}/mo
              </span>
            </div>

            {/* Fat FIRE */}
            <div className="p-3.5 rounded-xl border border-border bg-card space-y-1">
              <div className="flex items-center justify-between text-[10px] font-mono uppercase text-muted-foreground">
                <span>Fat FIRE (150%)</span>
                <span className="text-amber-500">Luxury</span>
              </div>
              <div className="text-base sm:text-lg font-mono font-bold text-foreground tnum">
                {formatCurrency(milestones.fatFireNumber, cur)}
              </div>
              <span className="text-[10px] font-mono text-muted-foreground block">
                {formatCurrency(monthlySpend * 1.5, cur)}/mo
              </span>
            </div>

            {/* Coast FIRE */}
            <div className="p-3.5 rounded-xl border border-border bg-card space-y-1">
              <div className="flex items-center justify-between text-[10px] font-mono uppercase text-muted-foreground">
                <span>Coast FIRE (Zero Save)</span>
                <Sparkles className="h-3 w-3 text-purple-400" />
              </div>
              <div className="text-base sm:text-lg font-mono font-bold text-purple-400 tnum">
                {formatCurrency(milestones.coastFireNumber, cur)}
              </div>
              <span className="text-[10px] font-mono text-muted-foreground block">
                {netWorth >= milestones.coastFireNumber ? 'Achieved ✓' : `${formatCurrency(Math.max(0, milestones.coastFireNumber - netWorth), cur)} left`}
              </span>
            </div>
          </div>

          {/* Retirement Age & Timeline Banner */}
          <div className="p-4 rounded-xl border border-border bg-card flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <span className="text-[10px] font-mono uppercase text-muted-foreground block">
                Projected Independence Horizon
              </span>
              <div className="flex items-baseline gap-2">
                <span className="text-2xl font-mono font-bold text-emerald-500">
                  {milestones.isAlreadyFire ? 'Financial Independence Reached!' : `${milestones.yearsToFire} Years`}
                </span>
                {!milestones.isAlreadyFire && (
                  <span className="text-xs font-mono text-muted-foreground">
                    (Age {milestones.projectedRetirementAge})
                  </span>
                )}
              </div>
            </div>

            <div className="sm:text-right space-y-1">
              <span className="text-[10px] font-mono uppercase text-muted-foreground block">
                Current Progress to Target
              </span>
              <div className="flex items-center sm:justify-end gap-2 font-mono text-xs">
                <div className="w-32 bg-muted rounded-full h-2 overflow-hidden">
                  <div
                    className="bg-primary h-full rounded-full transition-all"
                    style={{ width: `${fireProgressPct}%` }}
                  />
                </div>
                <span className="font-bold text-foreground">{fireProgressPct}%</span>
              </div>
            </div>
          </div>

          {/* Crossover Trajectory Chart */}
          <div className="rounded-xl border border-border bg-card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="font-mono text-xs font-bold text-foreground uppercase tracking-wider">
                  Portfolio Wealth vs. FIRE Threshold Crossover
                </h4>
                <p className="text-[11px] text-muted-foreground font-mono">
                  Inflation-adjusted real portfolio trajectory crossing target line
                </p>
              </div>

              <div className="flex items-center gap-3 text-[10px] font-mono">
                <span className="flex items-center gap-1.5 text-primary font-bold">
                  <span className="h-2 w-2 rounded-full bg-primary" />
                  <span>Portfolio</span>
                </span>
                <span className="flex items-center gap-1.5 text-amber-400 font-bold">
                  <span className="h-0.5 w-3 bg-amber-400" />
                  <span>FIRE Goal</span>
                </span>
              </div>
            </div>

            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={milestones.projectionCurve}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                  <XAxis dataKey="age" stroke="#64748B" fontSize={11} tickFormatter={(a) => `Age ${a}`} />
                  <YAxis stroke="#64748B" fontSize={11} tickFormatter={(v) => formatCurrency(v, cur).replace(/\.00$/, '')} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'var(--card)',
                      borderColor: 'var(--border)',
                      borderRadius: '0.75rem',
                      fontFamily: 'var(--font-mono)',
                      fontSize: '11px',
                    }}
                    formatter={(val, name) => [
                      formatCurrency(Number(val) || 0, cur),
                      name === 'portfolioValue' ? 'Portfolio Wealth' : 'FIRE Threshold',
                    ]}
                    labelFormatter={(label) => `At Age ${label}`}
                  />
                  <ReferenceLine
                    y={milestones.traditionalFireNumber}
                    stroke="#F59E0B"
                    strokeDasharray="4 4"
                  />
                  <Line
                    type="monotone"
                    dataKey="portfolioValue"
                    stroke="#38BDF8"
                    strokeWidth={2.5}
                    dot={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
