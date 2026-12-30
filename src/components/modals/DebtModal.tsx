import { FolioStore } from '@/lib/store'
import { useState, useEffect } from 'react'
import { HandCoins, ArrowUpRight, ArrowDownRight } from 'lucide-react'
import { AdaptiveSheet } from '@/components/ui/adaptive-sheet'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useSaveDebt } from '@/lib/queries'
import { useCurrency, getCurrencySymbol, SUPPORTED_CURRENCIES } from '@/lib/currency'
import type { DebtRecord } from '@/lib/types'

interface Props {
  open: boolean
  onClose: () => void
  debt?: DebtRecord | null
}

export function DebtModal({ open, onClose, debt }: Props) {
  const saveDebt = useSaveDebt()
  const { defaultCurrency } = useCurrency()

  const isEditing = !!debt
  const [contactName, setContactName] = useState('')
  const [type, setType] = useState<'lent' | 'borrowed'>('lent')
  const [amount, setAmount] = useState('')
  const [currency, setCurrency] = useState(defaultCurrency)
  const [date, setDate] = useState(new Date().toISOString().split('T')[0])
  const [dueDate, setDueDate] = useState('')
  const [notes, setNotes] = useState('')

  useEffect(() => {
    if (debt) {
      setContactName(debt.contactName)
      setType(debt.type)
      setAmount(String(debt.amount))
      setCurrency(debt.currency || defaultCurrency)
      setDate(debt.date)
      setDueDate(debt.dueDate || '')
      setNotes(debt.notes || '')
    } else {
      setContactName('')
      setType('lent')
      setAmount('')
      setCurrency(defaultCurrency)
      setDate(new Date().toISOString().split('T')[0])
      setDueDate('')
      setNotes('')
    }
  }, [debt, open, defaultCurrency])

  const handleSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault()
    const num = parseFloat(amount)
    if (!contactName.trim() || isNaN(num) || num <= 0) return

    if (debt?.payments?.length && (currency !== debt.currency || num < debt.payments.reduce((n,p)=>n+p.amount,0))) return alert('Review existing payments before changing the principal or currency.')
    const member=FolioStore.getActiveMemberId()
    saveDebt.mutate(
      {
        id: debt?.id,
        memberId: debt?.memberId || (member==='all'?'mem-self':member),
        contactName: contactName.trim(),
        type,
        amount: num,
        currency,
        date,
        dueDate: dueDate || undefined,
        notes: notes.trim() || undefined,
      },
      {
        onSuccess: () => {
          onClose()
        },
      }
    )
  }

  return (
    <AdaptiveSheet
      open={open}
      onClose={onClose}
      title={isEditing ? 'Edit Peer Debt' : 'Add Loan / Debt Entry'}
      subtitle={type === 'lent' ? 'Money you gave to someone that should be repaid' : 'Money you borrowed from someone that you owe'}
      icon={<HandCoins className="h-4 w-4" />}
      onSave={handleSubmit}
      saveLabel={isEditing ? 'Update Entry' : 'Record Entry'}
      isSaving={saveDebt.isPending}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Direction Toggle */}
        <div className="grid grid-cols-2 gap-1 bg-muted p-1 rounded-lg">
          <button
            type="button"
            onClick={() => setType('lent')}
            className={`py-2 rounded-md text-xs font-mono font-medium flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              type === 'lent'
                ? 'bg-card text-emerald-500 shadow-xs font-bold'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <ArrowUpRight className="h-3.5 w-3.5" />
            <span>Lent (They Owe Me)</span>
          </button>
          <button
            type="button"
            onClick={() => setType('borrowed')}
            className={`py-2 rounded-md text-xs font-mono font-medium flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              type === 'borrowed'
                ? 'bg-card text-amber-500 shadow-xs font-bold'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <ArrowDownRight className="h-3.5 w-3.5" />
            <span>Borrowed (I Owe Them)</span>
          </button>
        </div>

        {/* Contact Name */}
        <div>
          <Label htmlFor="debt-contact" className="text-xs font-mono text-muted-foreground uppercase">
            Person / Contact Name
          </Label>
          <Input
            id="debt-contact"
            required
            placeholder="e.g. Sarah Jenkins, David Chen"
            value={contactName}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setContactName(e.target.value)}
            className="mt-1 text-sm h-11"
            autoFocus={!isEditing}
          />
        </div>

        {/* Amount & Currency */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <div className="sm:col-span-2">
            <Label htmlFor="debt-amount" className="text-xs font-mono text-muted-foreground uppercase">
              Principal Amount ({getCurrencySymbol(currency)})
            </Label>
            <Input
              id="debt-amount"
              type="number"
              step="0.01"
              required
              placeholder="0.00"
              value={amount}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => setAmount(e.target.value)}
              className="mt-1 text-sm font-mono font-bold h-11"
            />
          </div>

          <div>
            <Label htmlFor="debt-curr" className="text-xs font-mono text-muted-foreground uppercase">
              Currency
            </Label>
            <select
              id="debt-curr"
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              className="mt-1 w-full h-11 rounded-md border border-input bg-background px-2.5 text-xs font-mono text-foreground focus:ring-1 focus:ring-ring cursor-pointer"
            >
              {SUPPORTED_CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} ({c.symbol})
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Dates Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <Label htmlFor="debt-date" className="text-xs font-mono text-muted-foreground uppercase">
              Date Given / Borrowed
            </Label>
            <Input
              id="debt-date"
              type="date"
              required
              value={date}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => setDate(e.target.value)}
              className="mt-1 text-xs font-mono h-10"
            />
          </div>

          <div>
            <Label htmlFor="debt-due" className="text-xs font-mono text-muted-foreground uppercase">
              Repayment Due Date (Optional)
            </Label>
            <Input
              id="debt-due"
              type="date"
              value={dueDate}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => setDueDate(e.target.value)}
              className="mt-1 text-xs font-mono h-10"
            />
          </div>
        </div>

        {/* Notes */}
        <div>
          <Label htmlFor="debt-notes" className="text-xs font-mono text-muted-foreground uppercase">
            Purpose / Notes
          </Label>
          <Input
            id="debt-notes"
            placeholder="e.g. Flight ticket split, Weekend trip Airbnb share"
            value={notes}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setNotes(e.target.value)}
            className="mt-1 text-xs font-mono h-10"
          />
        </div>
      </form>
    </AdaptiveSheet>
  )
}
