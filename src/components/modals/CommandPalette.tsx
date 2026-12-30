import { matchesTransaction } from '@/lib/search'
import { useState, useEffect, useMemo, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Search,
  LayoutDashboard,
  BarChart3,
  TrendingUp,
  Receipt,
  Target,
  WalletCards,
  Settings,
  PlusCircle,
  Eye,
  EyeOff,
  Download,
  Coins,
  ArrowRight,
  Calculator,
  Flame,
} from 'lucide-react'
import { useTransactions, useAccounts, useCategories, usePortfolioSummary } from '@/lib/queries'
import { usePrivacy } from '@/lib/privacy'
import { useCurrency } from '@/lib/currency'


interface Props {
  open: boolean
  onClose: () => void
  onOpenNewTransaction: () => void
}

interface CommandItem {
  id: string
  title: string
  subtitle?: string
  category: 'Navigation' | 'Actions' | 'Transactions' | 'Accounts' | 'Holdings'
  icon: React.ReactNode
  onSelect: () => void
}

export function CommandPalette({ open, onClose, onOpenNewTransaction }: Props) {
  const navigate = useNavigate()
  const { data: transactions = [] } = useTransactions()
  const { data: accounts = [] } = useAccounts()
  const { data: categories = [] } = useCategories()
  const { data: summary } = usePortfolioSummary()
  const { isMasked, togglePrivacy } = usePrivacy()
  const { formatCurrency } = useCurrency()

  const [query, setQuery] = useState('')
  const [selectedIndex, setSelectedIndex] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (open) {
      setQuery('')
      setSelectedIndex(0)
      setTimeout(() => inputRef.current?.focus(), 50)
    }
  }, [open])

  const staticCommands: CommandItem[] = useMemo(() => [
    {
      id: 'nav-overview',
      title: 'Overview',
      subtitle: 'Net worth & financial pulse',
      category: 'Navigation',
      icon: <LayoutDashboard className="h-4 w-4 text-primary" />,
      onSelect: () => { navigate('/'); onClose() },
    },
    {
      id: 'nav-reports',
      title: 'Reports & Analytics',
      subtitle: 'Income vs outflow breakdowns',
      category: 'Navigation',
      icon: <BarChart3 className="h-4 w-4 text-emerald-500" />,
      onSelect: () => { navigate('/reports'); onClose() },
    },
    {
      id: 'nav-investments',
      title: 'Investments',
      subtitle: 'Portfolio holdings & asset allocation',
      category: 'Navigation',
      icon: <TrendingUp className="h-4 w-4 text-purple-500" />,
      onSelect: () => { navigate('/investments'); onClose() },
    },
    {
      id: 'nav-transactions',
      title: 'Transactions Ledger',
      subtitle: 'All cash flow records',
      category: 'Navigation',
      icon: <Receipt className="h-4 w-4 text-blue-500" />,
      onSelect: () => { navigate('/transactions'); onClose() },
    },
    {
      id: 'nav-budgets',
      title: 'Budgets & Bills',
      subtitle: 'Monthly limits & subscriptions',
      category: 'Navigation',
      icon: <Target className="h-4 w-4 text-amber-500" />,
      onSelect: () => { navigate('/budgets'); onClose() },
    },
    {
      id: 'nav-accounts',
      title: 'Accounts & Assets',
      subtitle: 'Liquid balances and brokerages',
      category: 'Navigation',
      icon: <WalletCards className="h-4 w-4 text-cyan-500" />,
      onSelect: () => { navigate('/accounts'); onClose() },
    },
    {
      id: 'nav-tools',
      title: 'Financial Tools & Calculators',
      subtitle: 'SIP wealth planner, FIRE simulator, and debt payoff',
      category: 'Navigation',
      icon: <Calculator className="h-4 w-4 text-emerald-400" />,
      onSelect: () => { navigate('/tools'); onClose() },
    },
    {
      id: 'nav-settings',
      title: 'Settings & Appearance',
      subtitle: 'Themes, backend, backups',
      category: 'Navigation',
      icon: <Settings className="h-4 w-4 text-muted-foreground" />,
      onSelect: () => { navigate('/settings'); onClose() },
    },
    {
      id: 'act-fire',
      title: 'Open FIRE Simulator',
      subtitle: 'Calculate financial freedom milestones & retirement age',
      category: 'Actions',
      icon: <Flame className="h-4 w-4 text-amber-500" />,
      onSelect: () => { navigate('/tools'); onClose() },
    },
    {
      id: 'act-new-tx',
      title: 'Record New Transaction',
      subtitle: 'Quick income, expense, or transfer entry',
      category: 'Actions',
      icon: <PlusCircle className="h-4 w-4 text-primary" />,
      onSelect: () => { onClose(); onOpenNewTransaction() },
    },
    {
      id: 'act-privacy',
      title: isMasked ? 'Unhide Numbers (Disable Privacy Mode)' : 'Hide Numbers (Enable Privacy Mode)',
      subtitle: 'Toggle sensitive balance visibility',
      category: 'Actions',
      icon: isMasked ? <Eye className="h-4 w-4 text-primary" /> : <EyeOff className="h-4 w-4 text-primary" />,
      onSelect: () => { togglePrivacy(); onClose() },
    },
    {
      id: 'act-export',
      title: 'Export data',
      subtitle: 'Download or share a backup or spreadsheet',
      category: 'Actions',
      icon: <Download className="h-4 w-4 text-emerald-500" />,
      onSelect: () => {
        navigate('/settings#export')
        onClose()
      },
    },
  ], [navigate, onClose, onOpenNewTransaction, isMasked, togglePrivacy])

  const searchResults: CommandItem[] = useMemo(() => {
    if (!query.trim()) return staticCommands

    const q = query.toLowerCase()
    const items: CommandItem[] = []

    // 1. Matched Navigation & Actions
    for (const cmd of staticCommands) {
      if (cmd.title.toLowerCase().includes(q) || cmd.subtitle?.toLowerCase().includes(q)) {
        items.push(cmd)
      }
    }

    // 2. Search Accounts
    for (const acc of accounts) {
      if (acc.name.toLowerCase().includes(q) || acc.type.toLowerCase().includes(q)) {
        items.push({
          id: `acc-${acc.id}`,
          title: acc.name,
          subtitle: `${acc.type.toUpperCase()} • Balance: ${formatCurrency(acc.balance, acc.currency)}`,
          category: 'Accounts',
          icon: <WalletCards className="h-4 w-4" style={{ color: acc.color }} />,
          onSelect: () => { navigate('/accounts'); onClose() },
        })
      }
    }

    // 3. Search Holdings
    const holdings = summary?.holdings || []
    for (const h of holdings) {
      if (h.symbol.toLowerCase().includes(q) || h.name.toLowerCase().includes(q)) {
        items.push({
          id: `hold-${h.id}`,
          title: `${h.symbol} • ${h.name}`,
          subtitle: `${h.quantity} units • Current: ${formatCurrency(h.currentValue)} (${h.unrealizedPnL >= 0 ? '+' : ''}${formatCurrency(h.unrealizedPnL)})`,
          category: 'Holdings',
          icon: <Coins className="h-4 w-4 text-purple-500" />,
          onSelect: () => { navigate('/investments'); onClose() },
        })
      }
    }

    // 4. Search Transactions (up to 8)
    let txCount = 0
    for (const tx of transactions) {
      if (txCount >= 8) break
      const cat = categories.find((c) => c.id === tx.categoryId)
      if (matchesTransaction(tx,q,cat?.name,accounts.filter(a=>a.id===tx.accountId||a.id===tx.transferToAccountId).map(a=>a.name).join(' '))) {
        txCount++
        items.push({
          id: `tx-${tx.id}`,
          title: tx.note || 'Untitled',
          subtitle: `${tx.date} • ${cat?.name || 'General'} • ${tx.type === 'income' ? '+' : '-'}${formatCurrency(tx.amount, tx.currency)}`,
          category: 'Transactions',
          icon: <Receipt className="h-4 w-4 text-blue-500" />,
          onSelect: () => { navigate('/transactions?q='+encodeURIComponent(query.trim())); onClose() },
        })
      }
    }

    return items
  }, [query, staticCommands, accounts, summary, transactions, categories, formatCurrency, navigate, onClose])

  // Key navigation
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setSelectedIndex((prev) => (prev + 1) % Math.max(1, searchResults.length))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setSelectedIndex((prev) => (prev - 1 + searchResults.length) % Math.max(1, searchResults.length))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      if (searchResults[selectedIndex]) {
        searchResults[selectedIndex].onSelect()
      }
    } else if (e.key === 'Escape') {
      onClose()
    }
  }

  // Scroll active item into view
  useEffect(() => {
    const activeEl = listRef.current?.querySelector(`[data-index="${selectedIndex}"]`)
    if (activeEl) {
      activeEl.scrollIntoView({ block: 'nearest' })
    }
  }, [selectedIndex])

  if (!open) return null

  return (
    <div
      onClick={(e) => { if (e.target === e.currentTarget) onClose() }}
      className="fixed inset-0 z-50 flex items-start justify-center pt-16 sm:pt-24 px-3 bg-black/70 backdrop-blur-xs animate-in fade-in-0"
    >
      <div className="w-full max-w-xl rounded-xl border border-border bg-card shadow-2xl overflow-hidden flex flex-col max-h-[75vh]">
        {/* Search Input */}
        <div className="flex items-center gap-2.5 px-4 border-b border-border bg-muted/30">
          <Search className="h-4 w-4 text-primary shrink-0" />
          <input
            ref={inputRef}
            type="text"
            placeholder="Search commands, ledger, accounts, holdings... (Type to filter)"
            value={query}
            onChange={(e) => { setQuery(e.target.value); setSelectedIndex(0) }}
            onKeyDown={handleKeyDown}
            className="w-full h-12 bg-transparent text-sm font-mono text-foreground placeholder:text-muted-foreground outline-hidden"
          />
          <kbd className="hidden sm:inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded border border-border bg-muted text-[10px] font-mono text-muted-foreground">
            ESC
          </kbd>
        </div>

        {/* Results List */}
        <div ref={listRef} className="flex-1 overflow-y-auto p-2 space-y-1">
          {searchResults.length === 0 ? (
            <div className="py-12 text-center text-xs font-mono text-muted-foreground">
              No results found for "{query}".
            </div>
          ) : (
            searchResults.map((item, idx) => {
              const isSelected = idx === selectedIndex

              return (
                <div
                  key={item.id}
                  data-index={idx}
                  onClick={item.onSelect}
                  onMouseEnter={() => setSelectedIndex(idx)}
                  className={`flex items-center justify-between px-3 py-2.5 rounded-lg text-xs font-mono cursor-pointer transition-colors ${
                    isSelected ? 'bg-primary/15 text-primary' : 'hover:bg-muted/50 text-foreground'
                  }`}
                >
                  <div className="flex items-center gap-3 truncate">
                    <div className="shrink-0 p-1.5 rounded-md bg-muted/60">{item.icon}</div>
                    <div className="truncate">
                      <div className="font-semibold text-foreground truncate">{item.title}</div>
                      {item.subtitle && (
                        <div className="text-[11px] text-muted-foreground truncate">{item.subtitle}</div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 text-muted-foreground ml-2">
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-muted/80 uppercase font-mono">
                      {item.category}
                    </span>
                    {isSelected && <ArrowRight className="h-3 w-3 text-primary" />}
                  </div>
                </div>
              )
            })
          )}
        </div>

        {/* Footer shortcuts */}
        <div className="px-4 py-2 border-t border-border bg-muted/20 flex items-center justify-between text-[11px] font-mono text-muted-foreground">
          <div className="flex items-center gap-3">
            <span>↑↓ Navigate</span>
            <span>↵ Select</span>
            <span>Esc Close</span>
          </div>
          <span className="text-primary font-semibold">Folio Cmd+K</span>
        </div>
      </div>
    </div>
  )
}
