import { FolioMark } from './FolioMark'
import { NavLink } from 'react-router-dom'
import {
  LayoutDashboard,
  Receipt,
  WalletCards,
  Target,
  Settings,
  TrendingUp,
  PlusCircle,

  Eye,
  EyeOff,
  BarChart3,
  Calculator,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { useNetWorth } from '@/lib/queries'
import { ThemePicker } from '@/components/theme/ThemePicker'
import { usePrivacy } from '@/lib/privacy'

interface Props {
  onOpenNewTransaction: () => void
}

export function Sidebar({ onOpenNewTransaction }: Props) {
  const { data: nw } = useNetWorth()
  const { isMasked, togglePrivacy, formatAmount } = usePrivacy()

  const links = [
    { to: '/', label: 'Overview', icon: LayoutDashboard },
    { to: '/reports', label: 'Reports & Analytics', icon: BarChart3 },
    { to: '/investments', label: 'Investments', icon: TrendingUp },
    { to: '/transactions', label: 'Transactions', icon: Receipt },
    { to: '/budgets', label: 'Budgets & Bills', icon: Target },
    { to: '/accounts', label: 'Accounts & Assets', icon: WalletCards },
    { to: '/planner', label: 'Planner', icon: Target },
    { to: '/tools', label: 'Calculators & FIRE', icon: Calculator },
    { to: '/settings', label: 'Settings', icon: Settings },
  ]

  return (
    <aside className="w-64 border-r border-border bg-card flex flex-col justify-between h-screen overflow-y-auto sticky top-0 shrink-0 select-none">
      <div>
        {/* Brand Header */}
        <div className="h-16 px-5 border-b border-border flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <FolioMark />
            <div>
              <span className="font-mono font-bold tracking-tight text-foreground block text-sm">
                FOLIO
              </span>
              <span className="text-[10px] text-muted-foreground block -mt-0.5 tracking-wider font-mono">
                WEALTH & CASHFLOW
              </span>
            </div>
          </div>

          <button
            onClick={togglePrivacy}
            className={`p-1.5 rounded-md border text-xs flex items-center transition-colors cursor-pointer ${
              isMasked
                ? 'bg-primary/15 text-primary border-primary/30'
                : 'bg-muted/60 text-muted-foreground border-border hover:text-foreground'
            }`}
            title={isMasked ? 'Unhide numbers' : 'Hide numbers (Privacy Mode)'}
            aria-label="Toggle Privacy Mode"
          >
            {isMasked ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
          </button>
        </div>

        {/* Quick Net Worth Card in Sidebar */}
        <div className="p-4 mx-3 my-3 rounded-lg bg-background/60 border border-border">
          <span className="text-[10px] font-mono tracking-wider uppercase text-muted-foreground block">
            TOTAL NET WORTH
          </span>
          <div className="text-xl font-bold font-mono tracking-tight text-foreground mt-0.5 tnum">
            {nw ? formatAmount(nw.netWorth) : formatAmount(0)}
          </div>
          <div className="flex items-center justify-between text-[11px] text-muted-foreground mt-2 pt-2 border-t border-border/50">
            <span>Assets: <strong className="text-[var(--color-income)] font-mono">{nw ? formatAmount(nw.totalAssets) : formatAmount(0)}</strong></span>
          </div>
        </div>

        {/* Quick Action Button */}
        <div className="px-3 mb-2">
          <button
            onClick={onOpenNewTransaction}
            className="w-full h-9 rounded-md bg-primary text-primary-foreground font-mono text-xs font-semibold flex items-center justify-center gap-2 shadow-xs hover:opacity-90 active:scale-[0.98] transition-all cursor-pointer"
          >
            <PlusCircle className="h-4 w-4" />
            <span>Record Flow</span>
          </button>
        </div>

        {/* Navigation */}
        <nav className="p-3 space-y-1">
          {links.map((link) => {
            const Icon = link.icon
            return (
              <NavLink
                key={link.to}
                to={link.to}
                end={link.to === '/'}
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-3 px-3 py-2.5 rounded-md text-xs font-medium transition-colors',
                    isActive
                      ? 'bg-secondary text-primary font-semibold shadow-2xs'
                      : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                  )
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{link.label}</span>
              </NavLink>
            )
          })}
        </nav>
      </div>

      {/* Theme quick switcher & Origin link in footer */}
      <div className="p-3 border-t border-border space-y-2">
        <div className="px-1 flex items-center justify-between text-[11px] font-mono text-muted-foreground">
          <span>THEME</span>
          <NavLink to="/settings" className="hover:text-primary transition-colors">
            Palette →
          </NavLink>
        </div>
        <ThemePicker compact />
      </div>
    </aside>
  )
}
