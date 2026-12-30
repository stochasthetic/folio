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
import { Landmark } from 'lucide-react'
import { useCurrency, formatCurrency } from '@/lib/currency'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

type Frequency = 'annually' | 'semi-annually' | 'quarterly' | 'monthly' | 'daily'

export function CompoundInterestTool() {
  const { defaultCurrency, symbol } = useCurrency()

  const [principal, setPrincipal] = useState<number>(() => (defaultCurrency === 'INR' ? 100000 : 10000))
  const [rate, setRate] = useState<number>(8.5)
  const [years, setYears] = useState<number>(10)
  const [frequency, setFrequency] = useState<Frequency>('monthly')
  const [monthlyContribution, setMonthlyContribution] = useState<number>(() => (defaultCurrency === 'INR' ? 5000 : 200))

  const cur = defaultCurrency

  const freqMap: Record<Frequency, number> = {
    annually: 1,
    'semi-annually': 2,
    quarterly: 4,
    monthly: 12,
    daily: 365,
  }

  const calculation = useMemo(() => {
    const P = Number(principal) || 0
    const r = (Number(rate) || 0) / 100
    const t = Number(years) || 1
    const n = freqMap[frequency]
    const PMT = Number(monthlyContribution) || 0

    const yearlyData = []
    let currentBalance = P
    let totalInvested = P

    for (let y = 1; y <= t; y++) {
      // Monthly contributions compounded
      for (let m = 1; m <= 12; m++) {
        currentBalance = (currentBalance + PMT) * Math.pow(1 + r / n, n / 12)
        totalInvested += PMT
      }

      yearlyData.push({
        year: y,
        invested: Math.round(totalInvested),
        interest: Math.round(Math.max(0, currentBalance - totalInvested)),
        total: Math.round(currentBalance),
      })
    }

    const finalPoint = yearlyData[yearlyData.length - 1] || { invested: P, interest: 0, total: P }

    // Compare with other compounding frequencies
    const freqComparisons = (['annually', 'quarterly', 'monthly', 'daily'] as Frequency[]).map((f) => {
      const fN = freqMap[f]
      let bal = P
      for (let m = 1; m <= t * 12; m++) {
        bal = (bal + PMT) * Math.pow(1 + r / fN, fN / 12)
      }
      return {
        freq: f,
        amount: Math.round(bal),
      }
    })

    return {
      totalInvested: finalPoint.invested,
      totalInterest: finalPoint.interest,
      finalBalance: finalPoint.total,
      yearlyData,
      freqComparisons,
    }
  }, [principal, rate, years, frequency, monthlyContribution])

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Controls Card */}
        <div className="xl:col-span-1 rounded-xl border border-border bg-card p-5 space-y-4">
          <div className="flex items-center gap-2 pb-2 border-b border-border/60">
            <Landmark className="h-4 w-4 text-primary" />
            <h3 className="font-mono text-sm font-bold text-foreground">
              Compound Parameters
            </h3>
          </div>

          {/* Initial Principal */}
          <div className="space-y-1.5">
            <Label htmlFor="ci-principal" className="text-muted-foreground uppercase text-[10px] font-mono">
              Initial Principal ({symbol})
            </Label>
            <Input
              id="ci-principal"
              type="number"
              step="500"
              value={principal || ''}
              onChange={(e) => setPrincipal(parseFloat(e.target.value) || 0)}
              className="font-mono font-bold text-sm h-10"
            />
          </div>

          {/* Additional Monthly Deposit */}
          <div className="space-y-1.5">
            <Label htmlFor="ci-pmt" className="text-muted-foreground uppercase text-[10px] font-mono">
              Monthly Contribution ({symbol})
            </Label>
            <Input
              id="ci-pmt"
              type="number"
              step="50"
              value={monthlyContribution || ''}
              onChange={(e) => setMonthlyContribution(parseFloat(e.target.value) || 0)}
              className="font-mono font-bold text-sm h-10"
            />
          </div>

          {/* Interest Rate Slider */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs font-mono">
              <Label className="text-muted-foreground uppercase text-[10px]">
                Interest Rate (APY / CAGR)
              </Label>
              <span className="font-bold text-primary">{rate}%</span>
            </div>
            <input
              type="range"
              min="2"
              max="20"
              step="0.25"
              value={rate}
              onChange={(e) => setRate(parseFloat(e.target.value))}
              className="w-full accent-primary cursor-pointer"
            />
          </div>

          {/* Tenure in Years */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs font-mono">
              <Label className="text-muted-foreground uppercase text-[10px]">
                Time in Years
              </Label>
              <span className="font-bold text-foreground">{years} Years</span>
            </div>
            <input
              type="range"
              min="1"
              max="30"
              value={years}
              onChange={(e) => setYears(parseInt(e.target.value, 10))}
              className="w-full accent-primary cursor-pointer"
            />
          </div>

          {/* Compounding Frequency */}
          <div className="space-y-1.5 pt-2 border-t border-border/50">
            <Label className="text-muted-foreground uppercase text-[10px] font-mono">
              Compounding Frequency
            </Label>
            <select
              value={frequency}
              onChange={(e) => setFrequency(e.target.value as Frequency)}
              className="w-full h-10 rounded-md border border-input bg-background px-3 text-xs font-mono text-foreground focus:ring-1 focus:ring-ring cursor-pointer capitalize"
            >
              <option value="annually">Annually (1x/yr)</option>
              <option value="semi-annually">Semi-Annually (2x/yr)</option>
              <option value="quarterly">Quarterly (4x/yr)</option>
              <option value="monthly">Monthly (12x/yr)</option>
              <option value="daily">Daily (365x/yr)</option>
            </select>
          </div>
        </div>

        {/* Chart & KPI Overview */}
        <div className="xl:col-span-2 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono">
            <div className="p-3.5 rounded-xl border border-border bg-card">
              <span className="text-[10px] uppercase text-muted-foreground block">Total Invested</span>
              <div className="mt-1 text-lg font-bold text-foreground tnum">{formatCurrency(calculation.totalInvested, cur)}</div>
            </div>

            <div className="p-3.5 rounded-xl border border-border bg-card">
              <span className="text-[10px] uppercase text-muted-foreground block">Interest Earned</span>
              <div className="mt-1 text-lg font-bold text-emerald-500 tnum">+{formatCurrency(calculation.totalInterest, cur)}</div>
            </div>

            <div className="p-3.5 rounded-xl border border-border bg-card">
              <span className="text-[10px] uppercase text-muted-foreground block">Final Future Balance</span>
              <div className="mt-1 text-lg font-bold text-primary tnum">{formatCurrency(calculation.finalBalance, cur)}</div>
            </div>
          </div>

          {/* Area Chart */}
          <div className="rounded-xl border border-border bg-card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="font-mono text-xs font-bold text-foreground uppercase tracking-wider">
                  Compounding Trajectory
                </h4>
                <p className="text-[11px] text-muted-foreground font-mono">
                  Principal capital vs. compounding interest earnings
                </p>
              </div>

              <div className="flex items-center gap-3 text-[10px] font-mono">
                <span className="flex items-center gap-1.5 text-muted-foreground">
                  <span className="h-2 w-2 rounded-full bg-blue-500/50" />
                  <span>Principal</span>
                </span>
                <span className="flex items-center gap-1.5 text-emerald-400 font-bold">
                  <span className="h-2 w-2 rounded-full bg-emerald-500" />
                  <span>Interest</span>
                </span>
              </div>
            </div>

            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={calculation.yearlyData}>
                  <defs>
                    <linearGradient id="ciCapital" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#3B82F6" stopOpacity={0.4} />
                      <stop offset="95%" stopColor="#3B82F6" stopOpacity={0.0} />
                    </linearGradient>
                    <linearGradient id="ciInterest" x1="0" y1="0" x2="0" y2="1">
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
                      name === 'invested' ? 'Total Invested' : 'Compound Interest',
                    ]}
                  />
                  <Area type="monotone" dataKey="invested" stackId="1" stroke="#3B82F6" fill="url(#ciCapital)" />
                  <Area type="monotone" dataKey="interest" stackId="1" stroke="#10B981" fill="url(#ciInterest)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
