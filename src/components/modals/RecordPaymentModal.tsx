import { useEffect, useState } from 'react'
import { HandCoins } from 'lucide-react'
import { AdaptiveSheet } from '@/components/ui/adaptive-sheet'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useRecordDebtPayment, useAccounts, useUserProfile } from '@/lib/queries'
import { useCurrency, formatCurrency } from '@/lib/currency'
import type { DebtRecord } from '@/lib/types'

interface Props {
  open: boolean
  onClose: () => void
  debt: DebtRecord | null
}

export function RecordPaymentModal({ open, onClose, debt }: Props) {
  const { data: accounts = [] } = useAccounts()
  const { data: profile } = useUserProfile()
  const [accountId, selectAccount] = useState('')
  const recordPayment = useRecordDebtPayment()
  const { defaultCurrency } = useCurrency()

  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')

  useEffect(() => {
    if (!open || !debt) return
    const cur = debt.currency || defaultCurrency
    const preferred = debt.repaymentAccountId || profile?.splitRepaymentAccountId || ''
    const valid = accounts.some(
      (a) => a.id === preferred && !a.archived && a.currency === cur && a.id !== debt.sourceAccountId,
    )
    selectAccount(valid ? preferred : '')
  }, [open, debt, accounts, profile?.splitRepaymentAccountId, defaultCurrency])

  if (!debt) return null
  const cur = debt.currency || defaultCurrency
  const sourceAccount = debt.sourceAccountId
    ? accounts.find((a) => a.id === debt.sourceAccountId)
    : undefined
  const selectableAccounts = accounts.filter(
    (a) => a.currency === cur && !a.archived && a.id !== debt.sourceAccountId,
  )
  const selectedAccount = selectableAccounts.find((a) => a.id === accountId)

  const handlePayFull = () => {
    setAmount(String(debt.balanceRemaining))
  }

  const handleSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault()
    const num = parseFloat(amount)
    if (isNaN(num) || num <= 0) return

    recordPayment.mutate(
      {
        debtId: debt.id,
        accountId: accountId || undefined,
        amount: Math.min(num, debt.balanceRemaining),
        note: note.trim() || undefined,
      },
      {
        onSuccess: () => {
          selectAccount('')
          setAmount('')
          setNote('')
          onClose()
        },
      },
    )
  }

  return (
    <AdaptiveSheet
      open={open}
      onClose={onClose}
      title="Record Repayment"
      subtitle={`${debt.contactName} • ${debt.type === 'lent' ? 'Incoming Payment' : 'Outgoing Payment'}`}
      icon={<HandCoins className="h-4 w-4" />}
      onSave={handleSubmit}
      saveLabel="Record Payment"
      isSaving={recordPayment.isPending}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Debt Info Card */}
        <div className="p-3 rounded-lg border border-border bg-muted/40 space-y-1.5">
          <div className="flex items-center justify-between text-xs font-mono">
            <span className="text-muted-foreground">Original Principal:</span>
            <span className="font-bold text-foreground">{formatCurrency(debt.amount, cur)}</span>
          </div>
          <div className="flex items-center justify-between text-xs font-mono">
            <span className="text-muted-foreground">Remaining Balance:</span>
            <span className="font-bold text-primary text-sm">
              {formatCurrency(debt.balanceRemaining, cur)}
            </span>
          </div>
        </div>

        {/* Repayment Amount */}
        <div>
          <div className="flex items-center justify-between">
            <Label htmlFor="pmt-amount" className="text-xs font-mono text-muted-foreground uppercase">
              Payment Amount ({cur})
            </Label>
            <button
              type="button"
              onClick={handlePayFull}
              className="text-[11px] font-mono text-primary hover:underline cursor-pointer"
            >
              Pay Full ({formatCurrency(debt.balanceRemaining, cur)})
            </button>
          </div>
          <Input
            id="pmt-amount"
            type="number"
            step="0.01"
            max={debt.balanceRemaining}
            required
            placeholder="0.00"
            value={amount}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setAmount(e.target.value)}
            className="mt-1 text-base font-mono font-bold h-11"
            autoFocus
          />
        </div>

        <label className="block text-sm">
          {sourceAccount && debt.type === 'lent'
            ? `Deposit into (transfers from ${sourceAccount.name})`
            : 'Also record in an account'}
          <select
            value={accountId}
            onChange={(e) => selectAccount(e.target.value)}
            className="w-full mt-1 bg-muted p-2 rounded"
          >
            <option value="">Settlement history only</option>
            {selectableAccounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
          {selectedAccount && sourceAccount && debt.type === 'lent' && (
            <span className="block mt-1 text-[11px] font-mono text-muted-foreground">
              Creates a transfer: {sourceAccount.name} → {selectedAccount.name}
            </span>
          )}
        </label>
        {/* Payment Method / Note */}
        <div>
          <Label htmlFor="pmt-note" className="text-xs font-mono text-muted-foreground uppercase">
            Payment Method / Note
          </Label>
          <Input
            id="pmt-note"
            placeholder="e.g. UPI, Cash, Bank transfer"
            value={note}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setNote(e.target.value)}
            className="mt-1 text-xs font-mono h-10"
          />
        </div>
      </form>
    </AdaptiveSheet>
  )
}
