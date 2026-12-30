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
import { CreditCard, Zap, ShieldCheck, Plus, Trash2 } from 'lucide-react'
import { useAccounts, useDebts } from '@/lib/queries'
import { useCurrency, formatCurrency } from '@/lib/currency'
import { simulateDebtPayoff, type LiabilityItem } from '@/lib/math/debt'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

export function DebtPayoffCalculator() {
  const { data: accounts = [] } = useAccounts()
  const { data: debts = [] } = useDebts()
  const { defaultCurrency, symbol } = useCurrency()

  // Auto-build liabilities from accounts and peer debts
  const initialDebts: LiabilityItem[] = useMemo(() => {
    const list: LiabilityItem[] = []

    // 1. Credit cards and loans from accounts
    for (const a of accounts) {
      if (a.type === 'credit' || a.type === 'loan' || a.balance < 0) {
        const bal = Math.abs(a.balance)
        if (bal > 0) {
          list.push({
            id: a.id,
            name: a.name,
            balance: bal,
            aprPercent: a.type === 'credit' ? 24.99 : 7.5,
            minimumPayment: Math.max(35, Math.round(bal * 0.025)),
          })
        }
      }
    }

    // 2. Peer borrowed funds
    for (const d of debts) {
      if (d.type === 'borrowed' && !d.settled && d.balanceRemaining > 0) {
        list.push({
          id: d.id,
          name: `${d.contactName} (Peer Loan)`,
          balance: d.balanceRemaining,
          aprPercent: 0,
          minimumPayment: Math.max(25, Math.round(d.balanceRemaining * 0.1)),
        })
      }
    }

    // Fallback sample if no liabilities
    if (list.length === 0) {
      list.push(
        { id: 'sample-1', name: 'Sapphire Credit Card', balance: 4500, aprPercent: 24.99, minimumPayment: 120 },
        { id: 'sample-2', name: 'Auto Loan', balance: 12000, aprPercent: 6.5, minimumPayment: 310 },
        { id: 'sample-3', name: 'Personal Student Loan', balance: 8500, aprPercent: 5.8, minimumPayment: 180 }
      )
    }

    return list
  }, [accounts, debts])

  const [activeDebts, setActiveDebts] = useState<LiabilityItem[]>(initialDebts)
  const [extraPayment, setExtraPayment] = useState<number>(() => (defaultCurrency === 'INR' ? 5000 : 250))
  const [activeTab, setActiveTab] = useState<'snowball' | 'avalanche'>('avalanche')

  const cur = defaultCurrency

  const simulation = useMemo(() => {
    return simulateDebtPayoff({
      debts: activeDebts,
      extraMonthlyPayment: Number(extraPayment) || 0,
    })
  }, [activeDebts, extraPayment])

  const totalDebtBalance = activeDebts.reduce((s, d) => s + d.balance, 0)
  const totalMinPayment = activeDebts.reduce((s, d) => s + d.minimumPayment, 0)

  const handleUpdateDebt = (id: string, field: keyof LiabilityItem, val: number | string) => {
    setActiveDebts((prev) =>
      prev.map((d) => (d.id === id ? { ...d, [field]: val } : d))
    )
  }

  const handleRemoveDebt = (id: string) => {
    setActiveDebts((prev) => prev.filter((d) => d.id !== id))
  }

  const handleAddDebt = () => {
    setActiveDebts((prev) => [
      ...prev,
      {
        id: `debt-custom-${Date.now()}`,
        name: 'New Debt / Card',
        balance: 2000,
        aprPercent: 19.99,
        minimumPayment: 60,
      },
    ])
  }

  const activeResult = activeTab === 'snowball' ? simulation.snowball : simulation.avalanche

  return (
    <div className="space-y-6">
      {/* Strategy Comparison Header */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Avalanche Card (Optimal) */}
        <div
          onClick={() => setActiveTab('avalanche')}
          className={`p-5 rounded-xl border transition-all cursor-pointer space-y-2 relative ${
            activeTab === 'avalanche'
              ? 'border-emerald-500/60 bg-emerald-500/5 shadow-md ring-2 ring-emerald-500/30'
              : 'border-border bg-card hover:border-emerald-500/30'
          }`}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Zap className="h-4 w-4 text-emerald-500" />
              <h4 className="font-mono text-sm font-bold text-foreground">
                Debt Avalanche (Highest APR First)
              </h4>
            </div>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-500 font-bold uppercase">
              Mathematically Optimal
            </span>
          </div>

          <p className="text-xs text-muted-foreground font-mono">
            Targets highest interest rate debts first to minimize total interest paid.
          </p>

          <div className="grid grid-cols-2 gap-3 pt-2 font-mono">
            <div>
              <span className="text-[10px] uppercase text-muted-foreground block">Debt-Free In</span>
              <span className="text-lg font-bold text-emerald-500">{simulation.avalanche.monthsToDebtFree} Months</span>
            </div>
            <div>
              <span className="text-[10px] uppercase text-muted-foreground block">Total Interest Paid</span>
              <span className="text-lg font-bold text-foreground">{formatCurrency(simulation.avalanche.totalInterestPaid, cur)}</span>
            </div>
          </div>
        </div>

        {/* Snowball Card (Momentum) */}
        <div
          onClick={() => setActiveTab('snowball')}
          className={`p-5 rounded-xl border transition-all cursor-pointer space-y-2 relative ${
            activeTab === 'snowball'
              ? 'border-primary/60 bg-primary/5 shadow-md ring-2 ring-primary/30'
              : 'border-border bg-card hover:border-primary/30'
          }`}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-primary" />
              <h4 className="font-mono text-sm font-bold text-foreground">
                Debt Snowball (Lowest Balance First)
              </h4>
            </div>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-primary/15 text-primary font-bold uppercase">
              Psychological Wins
            </span>
          </div>

          <p className="text-xs text-muted-foreground font-mono">
            Knocks out smallest balances first to build rapid behavioral momentum.
          </p>

          <div className="grid grid-cols-2 gap-3 pt-2 font-mono">
            <div>
              <span className="text-[10px] uppercase text-muted-foreground block">Debt-Free In</span>
              <span className="text-lg font-bold text-primary">{simulation.snowball.monthsToDebtFree} Months</span>
            </div>
            <div>
              <span className="text-[10px] uppercase text-muted-foreground block">Total Interest Paid</span>
              <span className="text-lg font-bold text-foreground">{formatCurrency(simulation.snowball.totalInterestPaid, cur)}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Main Controls & Debts Management */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Controls Column */}
        <div className="xl:col-span-1 rounded-xl border border-border bg-card p-5 space-y-4">
          <div className="flex items-center justify-between pb-2 border-b border-border/60">
            <h4 className="font-mono text-xs font-bold text-foreground uppercase tracking-wider">
              Payoff Accelerator
            </h4>
            <span className="text-[10px] font-mono text-primary font-bold">
              Total: {formatCurrency(totalDebtBalance, cur)}
            </span>
          </div>

          {/* Extra Monthly Payment Slider */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs font-mono">
              <Label className="text-muted-foreground uppercase text-[10px]">
                Extra Payment / Month ({symbol})
              </Label>
              <span className="font-bold text-emerald-500">+{formatCurrency(extraPayment, cur)}</span>
            </div>
            <input
              type="range"
              min="0"
              max={defaultCurrency === 'INR' ? 50000 : 2000}
              step={defaultCurrency === 'INR' ? 500 : 25}
              value={extraPayment}
              onChange={(e) => setExtraPayment(parseFloat(e.target.value) || 0)}
              className="w-full accent-emerald-500 cursor-pointer"
            />
            <p className="text-[10px] font-mono text-muted-foreground">
              Applied on top of minimum payments to accelerate debt clearance.
            </p>
          </div>

          {/* Monthly Budget Summary */}
          <div className="p-3 rounded-lg border border-border bg-muted/30 space-y-1 text-xs font-mono">
            <div className="flex items-center justify-between text-muted-foreground">
              <span>Required Minimums:</span>
              <span>{formatCurrency(totalMinPayment, cur)}/mo</span>
            </div>
            <div className="flex items-center justify-between text-muted-foreground">
              <span>Extra Accelerator:</span>
              <span className="text-emerald-500 font-bold">+{formatCurrency(extraPayment, cur)}/mo</span>
            </div>
            <div className="pt-1.5 border-t border-border/50 flex items-center justify-between font-bold text-foreground">
              <span>Total Monthly Commitment:</span>
              <span>{formatCurrency(totalMinPayment + extraPayment, cur)}/mo</span>
            </div>
          </div>

          {simulation.interestDifference > 0 && (
            <div className="p-3 rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-xs font-mono space-y-1">
              <span className="font-bold text-emerald-400 block">Interest Savings Insight:</span>
              <p className="text-muted-foreground text-[11px]">
                Avalanche strategy saves <strong className="text-emerald-400">{formatCurrency(simulation.interestDifference, cur)}</strong> in total interest compared to Snowball.
              </p>
            </div>
          )}
        </div>

        {/* Debts Table / Interactive List */}
        <div className="xl:col-span-2 rounded-xl border border-border bg-card p-5 space-y-4">
          <div className="flex items-center justify-between pb-2 border-b border-border/60">
            <div>
              <h4 className="font-mono text-xs font-bold text-foreground uppercase tracking-wider">
                Active Liabilities & Debt Envelopes ({activeDebts.length})
              </h4>
              <p className="text-[11px] text-muted-foreground font-mono">
                Auto-synced from your credit accounts and peer loans
              </p>
            </div>

            <button
              type="button"
              onClick={handleAddDebt}
              className="inline-flex items-center gap-1 text-xs font-mono text-primary font-bold hover:underline cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Debt</span>
            </button>
          </div>

          <div className="space-y-2">
            {activeDebts.map((d) => (
              <div
                key={d.id}
                className="p-3 rounded-lg border border-border bg-muted/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs font-mono"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <CreditCard className="h-4 w-4 text-muted-foreground shrink-0" />
                  <Input
                    value={d.name}
                    onChange={(e) => handleUpdateDebt(d.id, 'name', e.target.value)}
                    className="h-8 text-xs font-mono font-bold bg-background min-w-[140px]"
                  />
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <div className="flex items-center gap-1">
                    <span className="text-[10px] text-muted-foreground">Bal:</span>
                    <Input
                      type="number"
                      value={d.balance}
                      onChange={(e) => handleUpdateDebt(d.id, 'balance', parseFloat(e.target.value) || 0)}
                      className="h-8 w-24 text-xs font-mono font-bold text-foreground bg-background"
                    />
                  </div>

                  <div className="flex items-center gap-1">
                    <span className="text-[10px] text-muted-foreground">APR:</span>
                    <Input
                      type="number"
                      step="0.1"
                      value={d.aprPercent}
                      onChange={(e) => handleUpdateDebt(d.id, 'aprPercent', parseFloat(e.target.value) || 0)}
                      className="h-8 w-16 text-xs font-mono text-red-400 bg-background"
                    />
                    <span className="text-[10px] text-muted-foreground">%</span>
                  </div>

                  <div className="flex items-center gap-1">
                    <span className="text-[10px] text-muted-foreground">Min:</span>
                    <Input
                      type="number"
                      value={d.minimumPayment}
                      onChange={(e) => handleUpdateDebt(d.id, 'minimumPayment', parseFloat(e.target.value) || 0)}
                      className="h-8 w-20 text-xs font-mono bg-background"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() => handleRemoveDebt(d.id)}
                    className="p-1 rounded text-muted-foreground hover:text-destructive transition-colors cursor-pointer"
                    title="Remove debt"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Payoff Timeline Area Chart */}
          <div className="pt-3 border-t border-border/50 space-y-2">
            <div className="flex items-center justify-between text-xs font-mono">
              <span className="font-bold text-foreground uppercase text-[10px]">
                {activeTab === 'avalanche' ? 'Avalanche' : 'Snowball'} Payoff Waterfall
              </span>
              <span className="text-muted-foreground">
                Debt-Free in <strong className="text-emerald-500">{activeResult.monthsToDebtFree} months</strong> ({(activeResult.monthsToDebtFree / 12).toFixed(1)} yrs)
              </span>
            </div>

            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={activeResult.timeline}>
                  <defs>
                    <linearGradient id="debtPayoffGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#EF4444" stopOpacity={0.4} />
                      <stop offset="95%" stopColor="#EF4444" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                  <XAxis dataKey="month" stroke="#64748B" fontSize={11} tickFormatter={(m) => `Mo ${m}`} />
                  <YAxis stroke="#64748B" fontSize={11} tickFormatter={(v) => formatCurrency(v, cur).replace(/\.00$/, '')} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'var(--card)',
                      borderColor: 'var(--border)',
                      borderRadius: '0.75rem',
                      fontFamily: 'var(--font-mono)',
                      fontSize: '11px',
                    }}
                    formatter={(val) => [formatCurrency(Number(val) || 0, cur), 'Remaining Debt Balance']}
                    labelFormatter={(label) => `Month ${label}`}
                  />
                  <Area
                    type="monotone"
                    dataKey="totalRemainingBalance"
                    stroke="#EF4444"
                    fill="url(#debtPayoffGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
