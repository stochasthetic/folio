import { BankFields } from './PlanningFields'
import { useState, useEffect } from 'react'
import { Landmark } from 'lucide-react'
import { useAddAccount, useDeleteAccount, useAccountTypes } from '@/lib/queries'
import type { Account, AccountType } from '@/lib/types'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useCurrency } from '@/lib/currency'
import { AdaptiveSheet } from '@/components/ui/adaptive-sheet'
import { ConfirmModal } from '@/components/modals/ConfirmModal'
import { useUndo } from '@/lib/undo'
import { FolioStore } from '@/lib/store'
import { useQueryClient } from '@tanstack/react-query'
import { ColorPicker } from '@/components/ui/color-picker'
import { IconPicker } from '@/components/ui/icon-picker'
import { DynamicIcon } from '@/components/ui/dynamic-icon'

interface Props {
  open: boolean
  onClose: () => void
  account?: Account | null
}

export function AccountModal({ open, onClose, account }: Props) {
  const saveAccount = useAddAccount()
  const deleteAccount = useDeleteAccount()
  const { showUndo } = useUndo()
  const qc = useQueryClient()
  const { defaultCurrency } = useCurrency()
  const { data: accountTypes = [] } = useAccountTypes()

  const liability=(t:string)=>t==='credit'||t==='loan'||accountTypes.some(a=>a.id===t&&a.nature==='liability')
  const isEditing = !!account

  const [plan, setPlan] = useState<Partial<Account>>({})
  const [name, setName] = useState('')
  const [type, setType] = useState<AccountType>('bank')
  const [balance, setBalance] = useState('')
  const [notes, setNotes] = useState('')
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false)
  const [color, setColor] = useState('#3B82F6')
  const [icon, setIcon] = useState('Landmark')
  useEffect(() => {
    setPlan(account || {currency:defaultCurrency})
    if (account) {
      setName(account.name)
      setType(account.type)
      setBalance(String(liability(account.type) ? -account.balance : account.balance))
      setNotes(account.notes || '')
      setColor(account.color || '#3B82F6')
      setIcon(account.icon || 'Landmark')
    } else {
      setName('')
      setType('bank')
      setBalance('')
      setNotes('')
      setColor('#3B82F6')
      setIcon('Landmark')
    }
  }, [account, open, defaultCurrency, accountTypes.length])

  if (!open) return null

  const handleSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault()
    if (!name.trim()) return
    if ([plan.dueDay,plan.statementDay].some(d=>d!=null && (!Number.isInteger(d)||d<1||d>31)) || (plan.dueReminderDays ?? 0)<0 || (plan.creditLimit ?? 0)<0 || (plan.annualRate ?? 0)<0 || (plan.installment ?? 0)<0) return alert('Check amounts and days. Days must be between 1 and 31.')
    if (account && account.currency !== plan.currency && FolioStore.getTransactions('all').some(t=>t.accountId===account.id || t.transferToAccountId===account.id)) return alert('Create a separate account for a new currency. The existing ledger is denominated in '+account.currency+'.')
    const balNum = parseFloat(balance) || 0

    saveAccount.mutate(
      {
        ...plan,
        id: account?.id,
        name: name.trim(),
        type,
        currency: plan.currency || defaultCurrency,
        balance: liability(type) ? -balNum : balNum,
        color,
        icon,
        notes: notes.trim(),
      },
      {
        onSuccess: () => {
          onClose()
        },
      }
    )
  }

  const handleConfirmDelete = () => {
    if (!account) return
    const backupAccount = { ...account }

    deleteAccount.mutate(account.id, {
      onSuccess: () => {
        onClose()
        showUndo(`Deleted account "${backupAccount.name}"`, () => {
          FolioStore.saveAccount(backupAccount)
          qc.invalidateQueries({ queryKey: ['accounts'] })
          qc.invalidateQueries({ queryKey: ['transactions'] })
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
      title={isEditing ? 'Edit Account' : 'New Account or Asset'}
      subtitle={isEditing ? 'Update balance, rename account, or modify notes' : 'Add a bank account, credit line, or investment brokerage'}
      icon={<Landmark className="h-4 w-4" />}
      onSave={handleSubmit}
      saveLabel={isEditing ? 'Update Account' : 'Create Account'}
      isSaving={saveAccount.isPending}
      onDelete={isEditing ? () => setConfirmDeleteOpen(true) : undefined}
      deleteLabel="Delete Account"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <Label htmlFor="acc-name" className="text-xs font-mono text-muted-foreground uppercase">
            Account Name
          </Label>
          <Input
            id="acc-name"
            placeholder="e.g. Chase Sapphire, Vanguard Roth"
            required
            value={name}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setName(e.target.value)}
            className="mt-1 text-sm h-11"
            autoFocus={!isEditing}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <Label htmlFor="acc-type" className="text-xs font-mono text-muted-foreground uppercase">
              Account Type
            </Label>
            <select
              id="acc-type"
              value={type}
              onChange={(e) => {
                const selected = e.target.value
                setType(selected)
                const typeDef = accountTypes.find((t) => t.id === selected)
                if (typeDef?.color && !isEditing) setColor(typeDef.color)
                if (typeDef?.icon && !isEditing) setIcon(typeDef.icon)
              }}
              className="mt-1 w-full h-10 rounded-md border border-input bg-background px-3 text-xs text-foreground font-mono focus:outline-hidden focus:ring-2 focus:ring-ring"
            >
              {accountTypes.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label} ({t.nature === 'liability' ? 'Liability' : 'Asset'})
                </option>
              ))}
            </select>
          </div>
          <div>
            <Label htmlFor="acc-bal" className="text-xs font-mono text-muted-foreground uppercase">
              {liability(type) ? `Current Debt (${plan.currency || defaultCurrency})` : `Current Balance (${plan.currency || defaultCurrency})`}
            </Label>
            <Input
              id="acc-bal"
              type="number"
              step="0.01"
              placeholder="0.00"
              value={balance}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => setBalance(e.target.value)}
              className="mt-1 text-base font-mono font-bold h-10"
            />
          </div>
        </div>

        <BankFields value={plan} change={setPlan} type={type}/>
        <div>
          <Label htmlFor="acc-notes" className="text-xs font-mono text-muted-foreground uppercase">
            Notes / Institution
          </Label>
          <Input
            id="acc-notes"
            placeholder="e.g. 4.8% APY, rewards card"
            value={notes}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setNotes(e.target.value)}
            className="mt-1 text-xs h-10"
          />
        </div>

        {/* Color Customization */}
        <div className="space-y-1.5 pt-2 border-t border-border/50">
          <Label className="text-xs font-mono text-muted-foreground uppercase">
            Account Theme Color
          </Label>
          <ColorPicker color={color} onChange={setColor} />
        </div>

        {/* Icon Customization */}
        <div className="space-y-1.5 pt-2 border-t border-border/50">
          <div className="flex items-center justify-between">
            <Label className="text-xs font-mono text-muted-foreground uppercase">
              Account Icon
            </Label>
            <div className="flex items-center gap-1.5 text-xs font-mono text-foreground">
              <DynamicIcon name={icon} className="h-4 w-4" style={{ color }} />
              <span>{icon}</span>
            </div>
          </div>
          <IconPicker icon={icon} color={color} onChange={setIcon} />
        </div>
      </form>
      </AdaptiveSheet>

      {/* Confirm Delete Dialog */}
      <ConfirmModal
        open={confirmDeleteOpen}
        onClose={() => setConfirmDeleteOpen(false)}
        onConfirm={handleConfirmDelete}
        title={`Delete Account "${account?.name}"?`}
        description="This will remove this account and all associated transactions. You can undo this action."
      />
    </>
  )
}
