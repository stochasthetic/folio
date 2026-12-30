import { useLanguage } from '@/lib/language'
import { useState } from 'react'
import { NavLink } from 'react-router-dom'
import {
  LayoutDashboard,
  Receipt,
  WalletCards,
  Target,
  TrendingUp,
  Plus,
  BarChart3,
  Calculator,
  Menu,
  Settings,
  CalendarDays,
} from 'lucide-react'
import { ledger } from '@/lib/sync'

const pages = [
  ['/', 'Home', LayoutDashboard],
  ['/transactions', 'History', Receipt],
  ['/reports', 'Reports', BarChart3],
  ['/planner', 'Planner', CalendarDays],
  ['/investments', 'Portfolio', TrendingUp],
  ['/budgets', 'Budgets', Target],
  ['/accounts', 'Accounts', WalletCards],
  ['/tools', 'Tools', Calculator],
  ['/settings', 'Settings', Settings],
] as const
export function MobileNav({ onOpenNewTransaction }: { onOpenNewTransaction: () => void }) {
  const translate = useLanguage()
  const [open, setOpen] = useState(false)
  const [shortcut, setShortcut] = useState(() => ledger.getItem('folio_nav') || '/reports')
  const link = ([path, title, Icon]: (typeof pages)[number]) => (
    <NavLink
      key={path}
      to={path}
      onClick={() => setOpen(false)}
      className={({ isActive }) =>
        'min-w-0 flex flex-col gap-1 items-center justify-center min-h-12 text-[11px] ' +
        (isActive ? 'text-primary' : 'text-muted-foreground')
      }
    >
      <Icon size={19} />
      <span className="max-w-full truncate">{translate(title)}</span>
    </NavLink>
  )
  return (
    <div className="lg:hidden">
      {open && (
        <>
          <button
            aria-label="Close menu"
            className="fixed inset-0 bg-black/40 z-40"
            onClick={() => setOpen(false)}
          />
          <section className="fixed bottom-[calc(4rem+env(safe-area-inset-bottom))] inset-x-2 z-50 rounded-xl border bg-card p-4 shadow-xl max-h-[70dvh] overflow-auto">
            <div className="grid grid-cols-3 gap-4">{pages.slice(2).map(link)}</div>
            <label className="flex items-center justify-between border-t mt-4 pt-3 text-xs">
              {translate('Pinned shortcut')}
              <select
                value={shortcut}
                onChange={(e) => {
                  setShortcut(e.target.value)
                  ledger.setItem('folio_nav', e.target.value)
                }}
                className="p-2 rounded-md bg-muted"
              >
                {pages.slice(2).map(([path, name]) => (
                  <option key={path} value={path}>
                    {translate(name)}
                  </option>
                ))}
              </select>
            </label>
          </section>
        </>
      )}
      <nav
        aria-label="Mobile"
        className="fixed bottom-0 inset-x-0 z-50 grid grid-cols-5 items-center py-2 bg-card border-t"
        style={{ paddingBottom: 'calc(0.5rem + env(safe-area-inset-bottom))' }}
      >
        {link(pages[0])}
        {link(pages[1])}
        <button
          aria-label={translate('Add transaction')}
          onClick={() => {
            setOpen(false)
            onOpenNewTransaction()
          }}
          className="mx-auto size-12 grid place-items-center rounded-full bg-primary text-primary-foreground"
        >
          <Plus />
        </button>
        {link(pages.find((p) => p[0] === shortcut) || pages[2])}
        <button
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="flex flex-col gap-1 items-center justify-center text-[11px] min-h-12"
        >
          <Menu size={19} />
          {translate('More')}
        </button>
      </nav>
    </div>
  )
}
