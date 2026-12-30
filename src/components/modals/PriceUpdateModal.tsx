import { useState } from 'react'
import { createPortal } from 'react-dom'
import { X, RefreshCw } from 'lucide-react'
import { useUpdateHoldingPrice } from '@/lib/queries'
import type { Holding } from '@/lib/types'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { formatCurrency } from '@/lib/utils'

interface Props {
  holding: Holding | null
  onClose: () => void
}

export function PriceUpdateModal({ holding, onClose }: Props) {
  const updatePrice = useUpdateHoldingPrice()
  const [price, setPrice] = useState(holding ? String(holding.currentPrice) : '')

  if (!holding) return null

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const num = parseFloat(price)
    if (isNaN(num) || num <= 0) return

    updatePrice.mutate(
      { id: holding.id, newPrice: num },
      {
        onSuccess: () => {
          onClose()
        },
      }
    )
  }

  return createPortal(
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs"
    >
      <div className="w-full max-w-sm rounded-xl border border-border bg-card p-6 shadow-xl relative">
        <button
          onClick={onClose}
          className="absolute right-4 top-4 p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="flex items-center gap-2.5">
          <div className="h-8 w-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
            <RefreshCw className="h-4 w-4" />
          </div>
          <div>
            <h2 className="font-mono text-base font-bold text-foreground">
              Update Market Price
            </h2>
            <p className="text-xs text-muted-foreground font-mono">
              {holding.symbol} • Current: {formatCurrency(holding.currentPrice)}
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 mt-5">
          <div>
            <Label htmlFor="new-price" className="text-xs font-mono">New Price ($)</Label>
            <Input
              id="new-price"
              type="number"
              step="any"
              required
              placeholder="0.00"
              value={price}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => setPrice(e.target.value)}
              className="mt-1 text-base font-mono font-bold"
              autoFocus
            />
          </div>

          <div className="flex gap-2 pt-2">
            <Button type="button" variant="outline" onClick={onClose} className="w-1/2 text-xs font-mono">
              Cancel
            </Button>
            <Button type="submit" className="w-1/2 text-xs font-mono font-bold" disabled={updatePrice.isPending}>
              {updatePrice.isPending ? 'Updating...' : 'Update Price'}
            </Button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  )
}
