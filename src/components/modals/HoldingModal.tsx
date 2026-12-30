import { DepositFields } from './PlanningFields'
import { useState, useEffect } from 'react'
import { TrendingUp } from 'lucide-react'
import { useAccounts, useSaveHolding, useDeleteHolding } from '@/lib/queries'
import type { Holding, AssetClass } from '@/lib/types'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useCurrency } from '@/lib/currency'
import { AdaptiveSheet } from '@/components/ui/adaptive-sheet'
import { ConfirmModal } from '@/components/modals/ConfirmModal'
import { useUndo } from '@/lib/undo'
import { FolioStore } from '@/lib/store'
import { useQueryClient } from '@tanstack/react-query'

interface Props {
  open: boolean
  onClose: () => void
  holding?: Holding | null
}

export function HoldingModal({ open, onClose, holding }: Props) {
  const { data: accounts = [] } = useAccounts()
  const saveHolding = useSaveHolding()
  const deleteHolding = useDeleteHolding()
  const { showUndo } = useUndo()
  const qc = useQueryClient()
  const { defaultCurrency } = useCurrency()

  const isEditing = !!holding

  const investmentAccounts = accounts.filter(
    (a) => a.type === 'investment' || a.type === 'bank'
  )

  const firstAccount = investmentAccounts[0]?.id || accounts[0]?.id || ''
  const [symbol, setSymbol] = useState('')
  const [plan, setPlan] = useState<Partial<Holding>>({})
  const [name, setName] = useState('')
  const [assetClass, setAssetClass] = useState<AssetClass>('equity')
  const [accountId, setAccountId] = useState('')
  const [quantity, setQuantity] = useState('')
  const [avgCostBasis, setAvgCostBasis] = useState('')
  const [currentPrice, setCurrentPrice] = useState('')
  const [notes, setNotes] = useState('')
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false)

  useEffect(() => {
    setPlan(holding || {})
    if (holding) {
      setSymbol(holding.symbol)
      setName(holding.name)
      setAssetClass(holding.assetClass)
      setAccountId(holding.accountId)
      setQuantity(String(holding.quantity))
      setAvgCostBasis(String(holding.avgCostBasis))
      setCurrentPrice(String(holding.currentPrice))
      setNotes(holding.notes || '')
    } else {
      setSymbol('')
      setName('')
      setAssetClass('equity')
      setAccountId(firstAccount)
      setQuantity('')
      setAvgCostBasis('')
      setCurrentPrice('')
      setNotes('')
    }
  }, [holding, open, firstAccount])

  if (!open) return null

  const handleSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault()
    const qtyNum = parseFloat(quantity)
    const costNum = parseFloat(avgCostBasis)
    const priceNum = parseFloat(currentPrice)

    if (!symbol.trim() || isNaN(qtyNum) || isNaN(costNum) || isNaN(priceNum)) return

    if (!accountId || qtyNum<=0 || costNum<0 || priceNum<0 || (plan.startDate && plan.maturityDate && plan.startDate>=plan.maturityDate)) return alert('Check account, values and maturity dates.')
    saveHolding.mutate(
      {
        ...plan,
        id: holding?.id,
        symbol: symbol.trim().toUpperCase(),
        name: name.trim() || symbol.trim().toUpperCase(),
        assetClass,
        accountId: accountId || investmentAccounts[0]?.id || accounts[0]?.id || '',
        quantity: qtyNum,
        avgCostBasis: costNum,
        currentPrice: priceNum,
        currency: accounts.find(a=>a.id===accountId)?.currency || holding?.currency || defaultCurrency,
        notes: notes.trim(),
        lastPriceUpdate: new Date().toISOString().split('T')[0],
      },
      {
        onSuccess: () => {
          onClose()
        },
      }
    )
  }

  const handleConfirmDelete = () => {
    if (!holding) return
    const backup = { ...holding }
    deleteHolding.mutate(holding.id, {
      onSuccess: () => {
        onClose()
        showUndo(`Removed position ${backup.symbol}`, () => {
          FolioStore.saveHolding(backup)
          qc.invalidateQueries({ queryKey: ['holdings'] })
          qc.invalidateQueries({ queryKey: ['portfolio-summary'] })
          qc.invalidateQueries({ queryKey: ['net-worth'] })
        })
      },
    })
  }

  return (
    <>
      <AdaptiveSheet
      open={open}
      onClose={onClose}
      title={isEditing ? 'Edit Investment Position' : 'Add Investment Position'}
      subtitle={isEditing ? 'Adjust shares, cost basis, or asset classification' : 'Track stock, ETF, crypto, or commodity holdings'}
      icon={<TrendingUp className="h-4 w-4" />}
      onSave={handleSubmit}
      saveLabel={isEditing ? 'Update Position' : 'Add Holding'}
      isSaving={saveHolding.isPending}
      onDelete={isEditing ? () => setConfirmDeleteOpen(true) : undefined}
      deleteLabel="Delete Position"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <Label htmlFor="h-symbol" className="text-xs font-mono text-muted-foreground uppercase">
              Symbol / Ticker
            </Label>
            <Input
              id="h-symbol"
              placeholder="e.g. VOO, BTC"
              required
              value={symbol}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => setSymbol(e.target.value)}
              className="mt-1 text-sm font-mono uppercase font-bold h-11"
              autoFocus={!isEditing}
            />
          </div>

          <div>
            <Label htmlFor="h-class" className="text-xs font-mono text-muted-foreground uppercase">
              Asset Class
            </Label>
            <select
              id="h-class"
              value={assetClass}
              onChange={(e) => setAssetClass(e.target.value as AssetClass)}
              className="mt-1 w-full h-11 rounded-md border border-input bg-background px-3 text-xs font-mono text-foreground focus:outline-hidden focus:ring-2 focus:ring-ring"
            >
              <option value="equity">Equity (Stock/ETF)</option>
              <option value="crypto">Crypto</option>
              <option value="fixed_income">Fixed Income / Bond</option>
              <option value="commodity">Commodity / Gold</option>
              <option value="real_estate">Real Estate</option>
              <option value="cash">Cash Equivalent</option>
            </select>
          </div>
        </div>

        <div>
          <Label htmlFor="h-name" className="text-xs font-mono text-muted-foreground uppercase">
            Asset Name
          </Label>
          <Input
            id="h-name"
            placeholder="e.g. Vanguard S&P 500 ETF"
            value={name}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setName(e.target.value)}
            className="mt-1 text-sm h-10"
          />
        </div>

        <div>
          <Label htmlFor="h-acc" className="text-xs font-mono text-muted-foreground uppercase">
            Custody Account
          </Label>
          <select
            id="h-acc"
            value={accountId}
            onChange={(e) => setAccountId(e.target.value)}
            className="mt-1 w-full h-10 rounded-md border border-input bg-background px-3 text-xs text-foreground font-mono focus:outline-hidden focus:ring-2 focus:ring-ring"
          >
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name} ({a.type})
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <div>
            <Label htmlFor="h-qty" className="text-xs font-mono text-muted-foreground uppercase">
              Quantity
            </Label>
            <Input
              id="h-qty"
              type="number"
              step="any"
              required
              placeholder="10"
              value={quantity}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => setQuantity(e.target.value)}
              className="mt-1 text-sm font-mono font-bold h-10"
            />
          </div>

          <div>
            <Label htmlFor="h-cost" className="text-xs font-mono text-muted-foreground uppercase">
              Avg Cost ({accounts.find(a=>a.id===accountId)?.currency || defaultCurrency})
            </Label>
            <Input
              id="h-cost"
              type="number"
              step="any"
              required
              placeholder="450.00"
              value={avgCostBasis}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => setAvgCostBasis(e.target.value)}
              className="mt-1 text-sm font-mono font-bold h-10"
            />
          </div>

          <div>
            <Label htmlFor="h-price" className="text-xs font-mono text-muted-foreground uppercase">
              Current Price ({accounts.find(a=>a.id===accountId)?.currency || defaultCurrency})
            </Label>
            <Input
              id="h-price"
              type="number"
              step="any"
              required
              placeholder="520.00"
              value={currentPrice}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => setCurrentPrice(e.target.value)}
              className="mt-1 text-sm font-mono font-bold h-10"
            />
          </div>
        </div>

        {assetClass === 'fixed_income' && <DepositFields value={plan} change={setPlan}/>}
        <div>
          <Label htmlFor="h-notes" className="text-xs font-mono text-muted-foreground uppercase">
            Notes / Strategy
          </Label>
          <Input
            id="h-notes"
            placeholder="e.g. DCA strategy, Cold storage"
            value={notes}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setNotes(e.target.value)}
            className="mt-1 text-xs h-10"
          />
        </div>
      </form>
      </AdaptiveSheet>

      {/* Confirm Delete Dialog */}
      <ConfirmModal
        open={confirmDeleteOpen}
        onClose={() => setConfirmDeleteOpen(false)}
        onConfirm={handleConfirmDelete}
        title={`Delete Position ${holding?.symbol}?`}
        description={`Are you sure you want to remove ${holding?.name} from your portfolio? You can undo this action.`}
      />
    </>
  )
}
