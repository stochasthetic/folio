import { useState } from 'react'
import {
  TrendingUp,
  PlusCircle,
  RefreshCw,
  PieChart,
  Trash2,
  ArrowUpRight,
  ArrowDownRight,
  Coins,
} from 'lucide-react'
import { usePortfolioSummary, useDeleteHolding, useMoveHolding } from '@/lib/queries'
import { useQueryClient } from '@tanstack/react-query'
import { useUndo } from '@/lib/undo'
import { FolioStore } from '@/lib/store'
import { ConfirmModal } from '@/components/modals/ConfirmModal'
import { CollapsibleSection } from '@/components/ui/collapsible-section'
import { ReorderButtons } from '@/components/ui/reorder-buttons'
import { useCurrency } from '@/lib/currency'
import { HoldingModal } from '@/components/modals/HoldingModal'
import { PriceUpdateModal } from '@/components/modals/PriceUpdateModal'
import { AssetAllocationDonut } from '@/components/charts/AssetAllocationDonut'
import type { Holding } from '@/lib/types'

export function Investments() {
  const { data: summary } = usePortfolioSummary()
  const deleteHolding = useDeleteHolding()
  const moveHolding = useMoveHolding()
  const { showUndo } = useUndo()
  const qc = useQueryClient()
  const { formatCurrency } = useCurrency()
  const [deletingHolding, setDeletingHolding] = useState<Holding | null>(null)

  const handleConfirmDelete = () => {
    if (!deletingHolding) return
    const backup = { ...deletingHolding }
    deleteHolding.mutate(deletingHolding.id, {
      onSuccess: () => {
        showUndo(`Removed position ${backup.symbol}`, () => {
          FolioStore.saveHolding(backup)
          qc.invalidateQueries({ queryKey: ['holdings'] })
          qc.invalidateQueries({ queryKey: ['portfolio-summary'] })
          qc.invalidateQueries({ queryKey: ['net-worth'] })
        })
      },
    })
  }
  const [holdingModalOpen, setHoldingModalOpen] = useState(false)
  const [editingPriceHolding, setEditingPriceHolding] = useState<Holding | null>(null)
  const [editingHolding, setEditingHolding] = useState<Holding | null>(null)

  const [sortBy, setSortBy] = useState<'value' | 'pnl' | 'symbol' | 'weight'>('value')
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc')

  const handleSort = (field: 'value' | 'pnl' | 'symbol' | 'weight') => {
    if (sortBy === field) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc')
    } else {
      setSortBy(field)
      setSortOrder(field === 'symbol' ? 'asc' : 'desc')
    }
  }

  const rawHoldings = summary?.holdings || []
  const holdings = [...rawHoldings].sort((a, b) => {
    let cmp = 0
    if (sortBy === 'value') cmp = a.currentValue - b.currentValue
    else if (sortBy === 'pnl') cmp = a.unrealizedPnL - b.unrealizedPnL
    else if (sortBy === 'symbol') cmp = a.symbol.localeCompare(b.symbol)
    else if (sortBy === 'weight') cmp = a.portfolioWeight - b.portfolioWeight
    return sortOrder === 'asc' ? cmp : -cmp
  })
  const isPositive = (summary?.totalUnrealizedPnL || 0) >= 0

  return (
    <div className="space-y-8 animate-fade-in">
      {FolioStore.getHoldings().some(h=>h.currency!==FolioStore.getDefaultCurrency()&&!FolioStore.getRates()[h.currency])&&<p role="alert">Some holdings do not have conversion rates. Add rates in Settings to include them in totals.</p>}
      {/* Compact Action Bar */}
      <div className="flex items-center justify-between gap-2 pb-1">
        <span className="font-mono text-xs font-bold text-muted-foreground uppercase tracking-wider">
          Portfolio Holdings
        </span>
        <button
          onClick={() => setHoldingModalOpen(true)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-primary text-primary-foreground font-mono text-xs font-semibold hover:opacity-90 shadow-xs cursor-pointer"
        >
          <PlusCircle className="h-3.5 w-3.5" />
          <span>Add Position</span>
        </button>
      </div>

      {/* KPI Top Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {/* Total Portfolio Value */}
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-center justify-between text-xs font-mono text-muted-foreground">
            <span>PORTFOLIO VALUE</span>
            <TrendingUp className="h-4 w-4 text-primary" />
          </div>
          <div className="mt-2 text-2xl font-mono font-bold text-foreground tnum">
            {summary ? formatCurrency(summary.totalPortfolioValue) : formatCurrency(0)}
          </div>
          <div className="mt-1 text-[11px] text-muted-foreground font-mono">
            Across {holdings.length} tracked assets
          </div>
        </div>

        {/* Total Cost Basis */}
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-center justify-between text-xs font-mono text-muted-foreground">
            <span>TOTAL COST BASIS</span>
            <Coins className="h-4 w-4 text-muted-foreground" />
          </div>
          <div className="mt-2 text-2xl font-mono font-bold text-foreground tnum">
            {summary ? formatCurrency(summary.totalCostBasis) : formatCurrency(0)}
          </div>
          <div className="mt-1 text-[11px] text-muted-foreground font-mono">
            Capital invested
          </div>
        </div>

        {/* Unrealized Gain/Loss ($) */}
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-center justify-between text-xs font-mono text-muted-foreground">
            <span>TOTAL GAIN / LOSS</span>
            {isPositive ? (
              <ArrowUpRight className="h-4 w-4 text-[var(--color-income)]" />
            ) : (
              <ArrowDownRight className="h-4 w-4 text-[var(--color-destructive)]" />
            )}
          </div>
          <div
            className={`mt-2 text-2xl font-mono font-bold tnum ${
              isPositive ? 'text-[var(--color-income)]' : 'text-[var(--color-destructive)]'
            }`}
          >
            {isPositive ? '+' : ''}
            {summary ? formatCurrency(summary.totalUnrealizedPnL) : formatCurrency(0)}
          </div>
          <div className="mt-1 text-[11px] font-mono text-muted-foreground">
            All-time profit / loss
          </div>
        </div>

        {/* Total Return (%) */}
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-center justify-between text-xs font-mono text-muted-foreground">
            <span>TOTAL RETURN</span>
            <span
              className={`font-mono text-xs font-bold ${
                isPositive ? 'text-[var(--color-income)]' : 'text-[var(--color-destructive)]'
              }`}
            >
              {isPositive ? 'Profit' : 'Loss'}
            </span>
          </div>
          <div
            className={`mt-2 text-2xl font-mono font-bold tnum ${
              isPositive ? 'text-[var(--color-income)]' : 'text-[var(--color-destructive)]'
            }`}
          >
            {isPositive ? '+' : ''}
            {summary ? summary.totalReturnPercent.toFixed(2) : '0.00'}%
          </div>
          <div className="mt-1 text-[11px] text-muted-foreground font-mono">
            Net return on invested capital
          </div>
        </div>
      </div>

      {/* Main Grid: Allocation Donut on Left + Holdings Ledger on Right */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: Asset Allocation Donut */}
        <div className="rounded-xl border border-border bg-card p-5">
          <CollapsibleSection
            id="investments-allocation"
            title="Asset Allocation"
            subtitle="Capital distribution across asset classes"
            icon={<PieChart className="h-4 w-4 text-primary" />}
            defaultOpen={true}
          >
            {summary && <div className="pt-2"><AssetAllocationDonut summary={summary} /></div>}
          </CollapsibleSection>
        </div>

        {/* Right Column: Holdings Performance Ledger */}
        <div className="lg:col-span-2 rounded-xl border border-border bg-card p-5">
          <CollapsibleSection
            id="investments-holdings"
            title="Holdings Ledger"
            subtitle="Click row to edit, click price to quick-update"
            badge={<span className="text-[10px] bg-muted px-1.5 py-0.5 rounded font-mono text-muted-foreground">{holdings.length}</span>}
            icon={<TrendingUp className="h-4 w-4 text-purple-500" />}
            defaultOpen={true}
          >
            {/* Desktop Table View (>= 768px) */}
            <div className="hidden md:block overflow-x-auto pt-2">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-border bg-muted/40 font-mono text-[11px] text-muted-foreground uppercase tracking-wider select-none">
                    <th onClick={() => handleSort('symbol')} className="py-3 px-4 cursor-pointer hover:text-foreground">
                      Asset {sortBy === 'symbol' && (sortOrder === 'asc' ? '▲' : '▼')}
                    </th>
                    <th className="py-3 px-4">Class</th>
                    <th className="py-3 px-4 text-right">Shares / Units</th>
                    <th className="py-3 px-4 text-right">Avg Cost</th>
                    <th className="py-3 px-4 text-right">Price</th>
                    <th onClick={() => handleSort('value')} className="py-3 px-4 text-right cursor-pointer hover:text-foreground">
                      Value {sortBy === 'value' && (sortOrder === 'asc' ? '▲' : '▼')}
                    </th>
                    <th onClick={() => handleSort('pnl')} className="py-3 px-4 text-right cursor-pointer hover:text-foreground">
                      Gain / Loss {sortBy === 'pnl' && (sortOrder === 'asc' ? '▲' : '▼')}
                    </th>
                    <th onClick={() => handleSort('weight')} className="py-3 px-4 text-right cursor-pointer hover:text-foreground">
                      Weight {sortBy === 'weight' && (sortOrder === 'asc' ? '▲' : '▼')}
                    </th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border text-xs">
                  {holdings.map((h, idx) => {
                    const hPositive = h.unrealizedPnL >= 0

                    return (
                      <tr
                        key={h.id}
                        onClick={() => setEditingHolding(h)}
                        className="hover:bg-muted/40 transition-colors cursor-pointer"
                        title="Click to view or edit position"
                      >
                        <td className="py-3.5 px-4">
                          <div className="font-mono font-bold text-foreground text-sm">
                            {h.symbol}
                          </div>
                          <div className="text-[11px] text-muted-foreground truncate max-w-[140px]">
                            {h.name}
                          </div>
                        </td>

                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span className="text-[10px] bg-muted px-2 py-0.5 rounded font-mono uppercase text-muted-foreground">
                            {h.assetClass.replace('_', ' ')}
                          </span>
                        </td>

                        <td className="py-3.5 px-4 text-right font-mono font-medium text-foreground tnum">
                          {h.quantity < 1 ? h.quantity.toFixed(4) : h.quantity.toLocaleString()}
                        </td>

                        <td className="py-3.5 px-4 text-right font-mono text-muted-foreground tnum">
                          {formatCurrency(h.avgCostBasis)}
                        </td>

                        <td className="py-3.5 px-4 text-right">
                          <button
                            onClick={(e) => {
                              e.stopPropagation()
                              setEditingPriceHolding(h)
                            }}
                            className="font-mono font-bold text-foreground hover:text-primary transition-colors tnum underline decoration-dotted"
                            title="Click to update price"
                          >
                            {formatCurrency(h.currentPrice)}
                          </button>
                        </td>

                        <td className="py-3.5 px-4 text-right font-mono font-bold text-foreground tnum">
                          {formatCurrency(h.currentValue)}
                        </td>

                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <div
                            className={`font-mono font-bold tnum ${
                              hPositive ? 'text-[var(--color-income)]' : 'text-[var(--color-destructive)]'
                            }`}
                          >
                            {hPositive ? '+' : ''}
                            {formatCurrency(h.unrealizedPnL)}
                          </div>
                          <div
                            className={`text-[10px] font-mono ${
                              hPositive ? 'text-[var(--color-income)]' : 'text-[var(--color-destructive)]'
                            }`}
                          >
                            {hPositive ? '+' : ''}
                            {h.unrealizedPnLPercent.toFixed(1)}%
                          </div>
                        </td>

                        <td className="py-3.5 px-4 text-right font-mono text-muted-foreground tnum">
                          {h.portfolioWeight.toFixed(1)}%
                        </td>

                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <div className="flex items-center justify-end gap-1">
                            <ReorderButtons
                              onMoveUp={() => moveHolding.mutate({ id: h.id, direction: 'up' })}
                              onMoveDown={() => moveHolding.mutate({ id: h.id, direction: 'down' })}
                              canMoveUp={idx > 0}
                              canMoveDown={idx < holdings.length - 1}
                            />
                            <button
                              onClick={(e) => {
                                e.stopPropagation()
                                setEditingPriceHolding(h)
                              }}
                              className="p-1 rounded text-muted-foreground hover:text-foreground transition-colors"
                              title="Update price"
                            >
                              <RefreshCw className="h-3.5 w-3.5" />
                            </button>
                            <button
                              onClick={(e) => {
                                e.stopPropagation()
                                setDeletingHolding(h)
                              }}
                              className="p-1 rounded text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
                              title="Delete position"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile High-Density Holding Cards (Zero horizontal scroll) */}
            <div className="md:hidden divide-y divide-border">
              {holdings.map((h, idx) => {
                const hPositive = h.unrealizedPnL >= 0

                return (
                  <div
                    key={h.id}
                    onClick={() => setEditingHolding(h)}
                    className="p-3.5 space-y-2 hover:bg-muted/40 transition-colors cursor-pointer"
                    title="Tap to edit position"
                  >
                    {/* Line 1: Ticker & Name (left) | Total Value & Portfolio Weight (right) */}
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono font-bold text-foreground text-sm">{h.symbol}</span>
                          <span className="text-[10px] bg-muted px-1.5 py-0.2 rounded font-mono uppercase text-muted-foreground">
                            {h.assetClass.replace('_', ' ')}
                          </span>
                        </div>
                        <div className="text-[11px] text-muted-foreground line-clamp-1 mt-0.5">{h.name}</div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-mono text-sm font-bold text-foreground tnum">
                          {formatCurrency(h.currentValue)}
                        </div>
                        <div className="text-[10px] font-mono text-muted-foreground">
                          {h.portfolioWeight.toFixed(1)}% of assets
                        </div>
                      </div>
                    </div>

                    {/* Line 2: Shares & Price (left) | Return $ & % (right) */}
                    <div className="flex items-center justify-between text-xs font-mono pt-1 border-t border-border/50">
                      <div className="text-[11px] text-muted-foreground">
                        <span>{h.quantity < 1 ? h.quantity.toFixed(4) : h.quantity.toLocaleString()} units</span>
                        <span> • </span>
                        <span>Price: </span>
                        <button
                          onClick={(e) => {
                            e.stopPropagation()
                            setEditingPriceHolding(h)
                          }}
                          className="text-foreground font-bold hover:text-primary underline decoration-dotted"
                        >
                          {formatCurrency(h.currentPrice)}
                        </button>
                      </div>

                      <div
                        className={`font-mono text-xs font-bold tnum flex items-center gap-1 shrink-0 ${
                          hPositive ? 'text-[var(--color-income)]' : 'text-[var(--color-destructive)]'
                        }`}
                      >
                        <span>{hPositive ? '+' : ''}{formatCurrency(h.unrealizedPnL)}</span>
                        <span className="text-[10px] font-normal">({hPositive ? '+' : ''}{h.unrealizedPnLPercent.toFixed(1)}%)</span>
                      </div>
                    </div>

                    {/* Line 3: Cost basis & Fast Actions */}
                    <div className="flex items-center justify-between text-[11px] text-muted-foreground font-mono pt-0.5">
                      <span>Cost: {formatCurrency(h.avgCostBasis)}/unit</span>
                      <div className="flex items-center gap-1.5">
                        <ReorderButtons
                          onMoveUp={() => moveHolding.mutate({ id: h.id, direction: 'up' })}
                          onMoveDown={() => moveHolding.mutate({ id: h.id, direction: 'down' })}
                          canMoveUp={idx > 0}
                          canMoveDown={idx < holdings.length - 1}
                        />
                        <button
                          onClick={(e) => {
                            e.stopPropagation()
                            setEditingPriceHolding(h)
                          }}
                          className="px-2 py-0.5 rounded bg-muted hover:bg-muted/80 text-foreground text-[10px] flex items-center gap-1 font-mono transition-colors"
                        >
                          <RefreshCw className="h-2.5 w-2.5" />
                          <span>Update</span>
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation()
                            setDeletingHolding(h)
                          }}
                          className="p-1 -mr-1 rounded text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
                          title="Delete holding"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          </CollapsibleSection>
        </div>
      </div>

      {/* Modals */}
      <HoldingModal
        open={holdingModalOpen || !!editingHolding}
        onClose={() => {
          setHoldingModalOpen(false)
          setEditingHolding(null)
        }}
        holding={editingHolding}
      />
      <PriceUpdateModal
        holding={editingPriceHolding}
        onClose={() => setEditingPriceHolding(null)}
      />

      {/* Confirm Delete Dialog */}
      <ConfirmModal
        open={!!deletingHolding}
        onClose={() => setDeletingHolding(null)}
        onConfirm={handleConfirmDelete}
        title={`Delete Position ${deletingHolding?.symbol}?`}
        description={`Are you sure you want to remove ${deletingHolding?.name} from your portfolio? You can undo this action.`}
      />
    </div>
  )
}
