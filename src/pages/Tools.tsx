import {Review} from '@/components/Review'
import { useState } from 'react'
import { Coins, Flame, CreditCard, Landmark, Calculator } from 'lucide-react'
import { SipCalculator } from '@/components/tools/SipCalculator'
import { FireSimulator } from '@/components/tools/FireSimulator'
import { DebtPayoffCalculator } from '@/components/tools/DebtPayoffCalculator'
import { CompoundInterestTool } from '@/components/tools/CompoundInterestTool'
import { useNetWorth, useCashflowTrends } from '@/lib/queries'
import { useCurrency, formatCurrency } from '@/lib/currency'

type ToolTab = 'sip' | 'fire' | 'debt' | 'compound'

export function Tools() {
  const [activeTab, setActiveTab] = useState<ToolTab>('sip')
  const { data: nw } = useNetWorth()
  const { data: cashflow = [] } = useCashflowTrends('6M')
  const { defaultCurrency } = useCurrency()

  const liveNetWorth = nw?.netWorth || 0
  const cur = defaultCurrency

  const latestMonth = cashflow[cashflow.length - 1]
  const monthlyBurn = latestMonth ? latestMonth.expenses : 0

  const tabs: { id: ToolTab; label: string; icon: React.ReactNode; desc: string }[] = [
    {
      id: 'sip',
      label: 'SIP & Wealth Builder',
      icon: <Coins className="h-4 w-4" />,
      desc: 'Monthly systematic investment with annual salary step-ups',
    },
    {
      id: 'fire',
      label: 'FIRE Simulator',
      icon: <Flame className="h-4 w-4" />,
      desc: 'Financial independence targets and retirement age projection',
    },
    {
      id: 'debt',
      label: 'Debt Snowball / Avalanche',
      icon: <CreditCard className="h-4 w-4" />,
      desc: 'Compare payoff speed and total interest savings',
    },
    {
      id: 'compound',
      label: 'Compound Interest',
      icon: <Landmark className="h-4 w-4" />,
      desc: 'Lump-sum & recurring compounding with custom frequency',
    },
  ]

  return (
    <div className="space-y-6 animate-fade-in">
      <Review/>
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 pb-1 border-b border-border/60">
        <div className="flex items-center gap-2">
          <div className="h-7 w-7 rounded-md bg-primary/10 text-primary flex items-center justify-center">
            <Calculator className="h-4 w-4" />
          </div>
          <div>
            <span className="font-mono text-xs font-bold text-foreground uppercase tracking-wider block">
              Financial Modeling & Calculators
            </span>
            <span className="text-[10px] font-mono text-muted-foreground">
              Live context: Net Worth {formatCurrency(liveNetWorth, cur)} • Burn {formatCurrency(monthlyBurn, cur)}/mo
            </span>
          </div>
        </div>

        {/* Tab Switcher Pills */}
        <div className="flex flex-wrap items-center gap-1 bg-muted/60 p-1 rounded-lg border border-border/80 max-w-full">
          {tabs.map((tab) => {
            const isActive = activeTab === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-mono transition-all cursor-pointer whitespace-nowrap ${
                  isActive
                    ? 'bg-card text-foreground font-bold shadow-xs border border-border'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                <span className={isActive ? 'text-primary' : 'text-muted-foreground'}>{tab.icon}</span>
                <span>{tab.label}</span>
              </button>
            )
          })}
        </div>
      </div>

      {/* Active Calculator Surface */}
      <div className="animate-in fade-in-0 duration-200">
        {activeTab === 'sip' && <SipCalculator />}
        {activeTab === 'fire' && <FireSimulator />}
        {activeTab === 'debt' && <DebtPayoffCalculator />}
        {activeTab === 'compound' && <CompoundInterestTool />}
      </div>
    </div>
  )
}
