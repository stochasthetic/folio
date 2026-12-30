import { FolioStore } from '@/lib/store'
import { addDays,dateKey } from '@/lib/planning'
import { useState, useEffect } from 'react'
import { Target, Check } from 'lucide-react'
import { AdaptiveSheet } from '@/components/ui/adaptive-sheet'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useSaveGoal, useDeleteGoal, useAccounts } from '@/lib/queries'
import { useCurrency } from '@/lib/currency'
import type { FinancialGoal } from '@/lib/types'

interface Props {
  open: boolean
  onClose: () => void
  goal?: FinancialGoal | null
}

const GOAL_COLORS = [
  '#10B981', '#3B82F6', '#8B5CF6', '#EC4899', '#F59E0B', '#06B6D4', '#EF4444', '#6366F1'
]

export function GoalModal({ open, onClose, goal }: Props) {
  const saveGoal = useSaveGoal()
  const deleteGoal = useDeleteGoal()
  const { data: accounts = [] } = useAccounts()
  const { defaultCurrency } = useCurrency()

  const isEditing = !!goal
  const [title, setTitle] = useState('')
  const [targetAmount, setTargetAmount] = useState('')
  const [currentAmount, setCurrentAmount] = useState('')
  const [targetDate, setTargetDate] = useState('')
  const [category, setCategory] = useState<FinancialGoal['category']>('savings')
  const [linkedAccountId, setLinkedAccountId] = useState('')
  const [color, setColor] = useState('#10B981')
  const [notes, setNotes] = useState('')

  useEffect(() => {
    if (goal) {
      setTitle(goal.title)
      setTargetAmount(String(goal.targetAmount))
      setCurrentAmount(String(goal.currentAmount))
      setTargetDate(goal.targetDate)
      setCategory(goal.category)
      setLinkedAccountId(goal.linkedAccountId || '')
      setColor(goal.color || '#10B981')
      setNotes(goal.notes || '')
    } else {
      setTitle('')
      setTargetAmount('')
      setCurrentAmount('')
      setTargetDate(addDays(dateKey(),180))
      setCategory('savings')
      setLinkedAccountId('')
      setColor('#10B981')
      setNotes('')
    }
  }, [goal, open])

  const account = accounts.find(a=>a.id===linkedAccountId)
  const currency=account?.currency || goal?.currency || defaultCurrency

  // If linked account changed, default currentAmount to account balance
  const handleAccountChange = (accId: string) => {
    setLinkedAccountId(accId)
    if (accId) {
      const acc = accounts.find((a) => a.id === accId)
      if (acc) {
        setCurrentAmount(String(Math.max(0, acc.balance)))
      }
    }
  }

  const handleSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault()
    const targetNum = parseFloat(targetAmount)
    const currentNum = parseFloat(currentAmount) || 0
    if (!title.trim() || isNaN(targetNum) || targetNum <= 0) return

    saveGoal.mutate(
      {
        id: goal?.id,
        title: title.trim(),
        targetAmount: targetNum,
        currentAmount: currentNum,
        currency,
        memberId: account?.memberId || goal?.memberId || (FolioStore.getActiveMemberId()==='all'?'mem-self':FolioStore.getActiveMemberId()),
        targetDate: targetDate || dateKey(),
        category,
        linkedAccountId: linkedAccountId || undefined,
        color,
        icon: 'Target',
        notes: notes.trim() || undefined,
      },
      {
        onSuccess: () => {
          onClose()
        },
      }
    )
  }

  const handleDelete = () => {
    if (!goal) return
    if (window.confirm(`Delete financial goal "${goal.title}"?`)) {
      deleteGoal.mutate(goal.id, {
        onSuccess: () => {
          onClose()
        },
      })
    }
  }

  return (
    <AdaptiveSheet
      open={open}
      onClose={onClose}
      title={isEditing ? 'Edit Financial Goal' : 'Create Financial Target'}
      subtitle="Define a target balance, milestone date, and linked funding source"
      icon={<Target className="h-4 w-4" />}
      onSave={handleSubmit}
      saveLabel={isEditing ? 'Update Goal' : 'Save Goal'}
      isSaving={saveGoal.isPending}
      onDelete={isEditing ? handleDelete : undefined}
      deleteLabel="Delete Goal"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Title */}
        <div>
          <Label htmlFor="goal-title" className="text-xs font-mono text-muted-foreground uppercase">
            Goal Name / Target
          </Label>
          <Input
            id="goal-title"
            required
            placeholder="e.g. Emergency Fund, New Car, Down Payment"
            value={title}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setTitle(e.target.value)}
            className="mt-1 text-sm h-11"
            autoFocus={!isEditing}
          />
        </div>

        {/* Amounts */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <Label htmlFor="goal-target" className="text-xs font-mono text-muted-foreground uppercase">
              Target Amount ({currency})
            </Label>
            <Input
              id="goal-target"
              type="number"
              step="10"
              required
              placeholder="e.g. 20000"
              value={targetAmount}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => setTargetAmount(e.target.value)}
              className="mt-1 text-sm font-mono font-bold h-11"
            />
          </div>

          <div>
            <Label htmlFor="goal-current" className="text-xs font-mono text-muted-foreground uppercase">
              Current Saved ({currency})
            </Label>
            <Input
              id="goal-current"
              type="number"
              step="10"
              placeholder="0.00"
              value={currentAmount}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => setCurrentAmount(e.target.value)}
              className="mt-1 text-sm font-mono font-bold h-11"
            />
          </div>
        </div>

        {/* Target Date & Category */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <Label htmlFor="goal-date" className="text-xs font-mono text-muted-foreground uppercase">
              Target Milestone Date
            </Label>
            <Input
              id="goal-date"
              type="date"
              required
              value={targetDate}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => setTargetDate(e.target.value)}
              className="mt-1 text-xs font-mono h-10"
            />
          </div>

          <div>
            <Label htmlFor="goal-cat" className="text-xs font-mono text-muted-foreground uppercase">
              Goal Classification
            </Label>
            <select
              id="goal-cat"
              value={category}
              onChange={(e) => setCategory(e.target.value as FinancialGoal['category'])}
              className="mt-1 w-full h-10 rounded-md border border-input bg-background px-2.5 text-xs font-mono text-foreground focus:ring-1 focus:ring-ring cursor-pointer"
            >
              <option value="savings">Liquid Savings</option>
              <option value="investment">Wealth & Investment</option>
              <option value="debt_payoff">Debt Payoff</option>
              <option value="purchase">Major Purchase</option>
            </select>
          </div>
        </div>

        {/* Linked Funding Account */}
        <div>
          <Label htmlFor="goal-acc" className="text-xs font-mono text-muted-foreground uppercase">
            Auto-Sync With Account (Optional)
          </Label>
          <select
            id="goal-acc"
            value={linkedAccountId}
            onChange={(e) => handleAccountChange(e.target.value)}
            className="mt-1 w-full h-11 rounded-md border border-input bg-background px-2.5 text-xs font-mono text-foreground focus:ring-1 focus:ring-ring cursor-pointer"
          >
            <option value="">No linked account (Manual tracking)</option>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name} ({a.type.toUpperCase()})
              </option>
            ))}
          </select>
          <p className="text-[11px] text-muted-foreground font-mono mt-1">
            When linked, current saved amount automatically tracks the live account balance.
          </p>
        </div>

        {/* Color Palette */}
        <div>
          <Label className="text-xs font-mono text-muted-foreground uppercase block mb-1.5">
            Card Accent Color
          </Label>
          <div className="flex items-center gap-2">
            {GOAL_COLORS.map((col) => (
              <button
                key={col}
                type="button"
                onClick={() => setColor(col)}
                className="h-7 w-7 rounded-full flex items-center justify-center transition-transform hover:scale-110 cursor-pointer border border-border"
                style={{ backgroundColor: col }}
                title={col}
              >
                {color === col && <Check className="h-3.5 w-3.5 text-white" />}
              </button>
            ))}
          </div>
        </div>

        {/* Notes */}
        <div>
          <Label htmlFor="goal-notes" className="text-xs font-mono text-muted-foreground uppercase">
            Strategy & Notes
          </Label>
          <Input
            id="goal-notes"
            placeholder="e.g. Save $500 monthly from paycheck"
            value={notes}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setNotes(e.target.value)}
            className="mt-1 text-xs font-mono h-10"
          />
        </div>
      </form>
    </AdaptiveSheet>
  )
}
