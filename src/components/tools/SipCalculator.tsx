import { useState, useMemo } from 'react'
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts'
import { Coins } from 'lucide-react'
import { useCurrency, formatCurrency } from '@/lib/currency'
import { calculateSip } from '@/lib/math/sip'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

export function SipCalculator() {
  const { defaultCurrency, symbol } = useCurrency()

  const [monthly, setMonthly] = useState<number>(() => (defaultCurrency === 'INR' ? 10000 : 500))
  const [returnRate, setReturnRate] = useState<number>(12)
  const [years, setYears] = useState<number>(15)
  const [stepUp, setStepUp] = useState<number>(10)
  const [initialLump, setInitialLump] = useState<number>(0)
  const [adjustInflation, setAdjustInflation] = useState<boolean>(true)
  const [inflationRate, setInflationRate] = useState<number>(() => (defaultCurrency === 'INR' ? 6 : 3))

  const results = useMemo(() => {
    return calculateSip({
      monthlyInvestment: Number(monthly) || 0,
      annualReturnRate: Number(returnRate) || 0,
      tenureYears: Number(years) || 1,
      annualStepUpPercent: Number(stepUp) || 0,
      initialLumpsum: Number(initialLump) || 0,
      annualInflationRate: adjustInflation ? Number(inflationRate) || 0 : 0,
    })
  }, [monthly, returnRate, years, stepUp, initialLump, adjustInflation, inflationRate])

  const cur = defaultCurrency

  return (
    <div className="space-y-6">
      {/* Controls & Inputs Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Controls Card */}
        <div className="xl:col-span-1 rounded-xl border border-border bg-card p-5 space-y-4">
          <div className="flex items-center gap-2 pb-2 border-b border-border/60">
            <Coins className="h-4 w-4 text-primary" />
            <h3 className="font-mono text-sm font-bold text-foreground">
              SIP Parameters
            </h3>
          </div>
          {/* Initial Lumpsum */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs font-mono">
              <Label htmlFor="sip-lump" className="text-muted-foreground uppercase text-[10px]">
                Initial Lumpsum ({symbol})
              </Label>
              <span className="font-bold text-foreground">{formatCurrency(initialLump, cur)}</span>
            </div>
            <Input
              id="sip-lump"
              type="number"
              step="500"
              placeholder="0.00"
              value={initialLump || ''}
              onChange={(e) => setInitialLump(parseFloat(e.target.value) || 0)}
              className="font-mono font-bold text-sm h-10"
            />
          </div>

          {/* Monthly Investment */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs font-mono">
              <Label htmlFor="sip-monthly" className="text-muted-foreground uppercase text-[10px]">
                Monthly Deposit ({symbol})
              </Label>
              <span className="font-bold text-foreground">{formatCurrency(monthly, cur)}</span>
            </div>
            <Input
              id="sip-monthly"
              type="number"
              step="50"
              min="10"
              value={monthly || ''}
              onChange={(e) => setMonthly(parseFloat(e.target.value) || 0)}
              className="font-mono font-bold text-sm h-10"
            />
          </div>

          {/* Expected Return Rate */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs font-mono">
              <Label className="text-muted-foreground uppercase text-[10px]">
                Expected Annual Return (CAGR)
              </Label>
              <span className="font-bold text-primary">{returnRate}%</span>
            </div>
            <input
              type="range"
              min="4"
              max="25"
              step="0.5"
              value={returnRate}
              onChange={(e) => setReturnRate(parseFloat(e.target.value))}
              className="w-full accent-primary cursor-pointer"
            />
            <div className="flex justify-between text-[10px] font-mono text-muted-foreground">
              <span>Conservative 6%</span>
              <span>Index 12%</span>
              <span>Aggressive 18%</span>
            </div>
          </div>

          {/* Investment Tenure */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs font-mono">
              <Label className="text-muted-foreground uppercase text-[10px]">
                Investment Horizon
              </Label>
              <span className="font-bold text-foreground">{years} Years</span>
            </div>
            <input
              type="range"
              min="1"
              max="35"
              step="1"
              value={years}
              onChange={(e) => setYears(parseInt(e.target.value, 10))}
              className="w-full accent-primary cursor-pointer"
            />
            <div className="flex justify-between text-[10px] font-mono text-muted-foreground">
              <span>5 yrs</span>
              <span>15 yrs</span>
              <span>30 yrs</span>
            </div>
          </div>

          {/* Annual Step-up SIP */}
          <div className="space-y-1.5 pt-2 border-t border-border/50">
            <div className="flex items-center justify-between text-xs font-mono">
              <Label className="text-muted-foreground uppercase text-[10px]">
                Annual Step-Up (% / year)
              </Label>
              <span className="font-bold text-amber-500">{stepUp}%</span>
            </div>
            <input
              type="range"
              min="0"
              max="25"
              step="1"
              value={stepUp}
              onChange={(e) => setStepUp(parseInt(e.target.value, 10))}
              className="w-full accent-amber-500 cursor-pointer"
            />
            <p className="text-[10px] font-mono text-muted-foreground">
              Simulates salary raises: increases monthly SIP by {stepUp}% every year.
            </p>
          </div>

          {/* Inflation Toggle */}
          <div className="space-y-2 pt-2 border-t border-border/50">
            <div className="flex items-center justify-between">
              <Label htmlFor="sip-inf-toggle" className="text-xs font-mono cursor-pointer flex items-center gap-1.5">
                <span>Adjust for Inflation</span>
              </Label>
              <input
                id="sip-inf-toggle"
                type="checkbox"
                checked={adjustInflation}
                onChange={(e) => setAdjustInflation(e.target.checked)}
                className="rounded border-input text-primary focus:ring-primary cursor-pointer"
              />
            </div>
            {adjustInflation && (
              <div className="flex items-center justify-between gap-2 text-xs font-mono">
                <span className="text-muted-foreground text-[10px]">Estimated Inflation:</span>
                <span className="font-bold text-foreground">{inflationRate}%</span>
                <input
                  type="range"
                  min="2"
                  max="10"
                  step="0.5"
                  value={inflationRate}
                  onChange={(e) => setInflationRate(parseFloat(e.target.value))}
                  className="w-24 accent-primary"
                />
              </div>
            )}
          </div>
        </div>

        {/* Chart & KPI Overview */}
        <div className="xl:col-span-2 space-y-4">
          {/* KPI Quad */}
          <div className="grid grid-cols-1 min-[440px]:grid-cols-2 2xl:grid-cols-4 [overflow-wrap:anywhere] gap-3">
            <div className="p-3 rounded-xl border border-border bg-card">
              <span className="text-[10px] font-mono uppercase text-muted-foreground block">
                Total Invested
              </span>
              <div className="mt-1 text-base sm:text-lg font-mono font-bold text-foreground tnum">
                {formatCurrency(results.totalInvested, cur)}
              </div>
            </div>

            <div className="p-3 rounded-xl border border-border bg-card">
              <span className="text-[10px] font-mono uppercase text-muted-foreground block">
                Wealth Returns
              </span>
              <div className="mt-1 text-base sm:text-lg font-mono font-bold text-emerald-500 tnum">
                +{formatCurrency(results.estimatedReturns, cur)}
              </div>
            </div>

            <div className="p-3 rounded-xl border border-border bg-card">
              <span className="text-[10px] font-mono uppercase text-muted-foreground block">
                Maturity Value
              </span>
              <div className="mt-1 text-base sm:text-lg font-mono font-bold text-primary tnum">
                {formatCurrency(results.maturityValue, cur)}
              </div>
            </div>

            <div className="p-3 rounded-xl border border-border bg-card">
              <span className="text-[10px] font-mono uppercase text-muted-foreground block">
                Real Purchasing Power
              </span>
              <div className="mt-1 text-base sm:text-lg font-mono font-bold text-foreground tnum">
                {formatCurrency(results.inflationAdjustedValue, cur)}
              </div>
            </div>
          </div>

          {/* Growth Stacked Area Chart */}
          <div className="rounded-xl border border-border bg-card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="font-mono text-xs font-bold text-foreground uppercase tracking-wider">
                  Wealth Compounding Trajectory
                </h4>
                <p className="text-[11px] text-muted-foreground font-mono">
                  Multiplier: <strong className="text-emerald-500">{results.wealthGainMultiplier}x</strong> original capital
                </p>
              </div>

              <div className="flex items-center gap-3 text-[10px] font-mono">
                <span className="flex items-center gap-1.5 text-muted-foreground">
                  <span className="h-2 w-2 rounded-full bg-blue-500/50" />
                  <span>Invested</span>
                </span>
                <span className="flex items-center gap-1.5 text-emerald-400 font-bold">
                  <span className="h-2 w-2 rounded-full bg-emerald-500" />
                  <span>Returns</span>
                </span>
              </div>
            </div>

            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={results.yearlyBreakdown}>
                  <defs>
                    <linearGradient id="sipCapital" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#3B82F6" stopOpacity={0.4} />
                      <stop offset="95%" stopColor="#3B82F6" stopOpacity={0.0} />
                    </linearGradient>
                    <linearGradient id="sipReturns" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10B981" stopOpacity={0.5} />
                      <stop offset="95%" stopColor="#10B981" stopOpacity={0.05} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                  <XAxis dataKey="year" stroke="#64748B" fontSize={11} tickFormatter={(y) => `Yr ${y}`} />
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
                      name === 'investedCapital' ? 'Invested Capital' : 'Estimated Gain',
                    ]}
                  />
                  <Area
                    type="monotone"
                    dataKey="investedCapital"
                    stackId="1"
                    stroke="#3B82F6"
                    fill="url(#sipCapital)"
                  />
                  <Area
                    type="monotone"
                    dataKey="estimatedReturns"
                    stackId="1"
                    stroke="#10B981"
                    fill="url(#sipReturns)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>

      {/* Yearly Milestone Amortization Table */}
      <div className="rounded-xl border border-border bg-card p-5 space-y-3">
        <h4 className="font-mono text-xs font-bold text-foreground uppercase tracking-wider">
          Yearly Amortization Schedule
        </h4>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs font-mono">
            <thead>
              <tr className="border-b border-border bg-muted/40 text-[10px] uppercase text-muted-foreground">
                <th className="py-2.5 px-3">Year</th>
                <th className="py-2.5 px-3 text-right">Invested Capital</th>
                <th className="py-2.5 px-3 text-right">Estimated Gain</th>
                <th className="py-2.5 px-3 text-right">Portfolio Value</th>
                <th className="py-2.5 px-3 text-right">Real Value (Inflation-Adjusted)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {results.yearlyBreakdown.filter((_, idx) => idx < 10 || idx % 2 === 1).map((pt) => (
                <tr key={pt.year} className="hover:bg-muted/30">
                  <td className="py-2 px-3 font-bold text-foreground">Year {pt.year}</td>
                  <td className="py-2 px-3 text-right text-muted-foreground tnum">{formatCurrency(pt.investedCapital, cur)}</td>
                  <td className="py-2 px-3 text-right text-emerald-500 font-bold tnum">+{formatCurrency(pt.estimatedReturns, cur)}</td>
                  <td className="py-2 px-3 text-right font-bold text-primary tnum">{formatCurrency(pt.totalValue, cur)}</td>
                  <td className="py-2 px-3 text-right text-muted-foreground tnum">{formatCurrency(pt.inflationAdjustedValue, cur)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
