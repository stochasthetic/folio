import {dateKey} from '@/lib/planning'
import { ScheduleFields } from './PlanningFields'
import { useState, useEffect } from 'react'
import { CalendarClock } from 'lucide-react'
import { useCategories, useAccounts, useSaveSubscription, useDeleteSubscription } from '@/lib/queries'
import type { RecurringSubscription, BillingFrequency, CustomCadenceUnit } from '@/lib/types'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useCurrency, formatCurrency } from '@/lib/currency'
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
  subscription?: RecurringSubscription | null
}

export function SubscriptionModal({ open, onClose, subscription }: Props) {
  const { data: categories = [] } = useCategories()
  const { data: accounts = [] } = useAccounts()
  const saveSubscription = useSaveSubscription()
  const deleteSubscription = useDeleteSubscription()
  const { showUndo } = useUndo()
  const qc = useQueryClient()
  const { defaultCurrency } = useCurrency()

  const isEditing = !!subscription

  const [plan, setPlan] = useState<Partial<RecurringSubscription>>({})
  const [name, setName] = useState('')
  const [amount, setAmount] = useState('')
  const [frequency, setFrequency] = useState<BillingFrequency>('monthly')
  const [customInterval, setCustomInterval] = useState('3')
  const [customUnit, setCustomUnit] = useState<CustomCadenceUnit>('months')
  const firstAccount=accounts.find(a=>!a.archived&&!a.id.startsWith('paisa-asset-'))?.id || ''
  const [dueDate, setDueDate] = useState(dateKey())
  const [categoryId, setCategoryId] = useState('')
  const [accountId, setAccountId] = useState('')
  const [notes, setNotes] = useState('')
  const [color, setColor] = useState('#3B82F6')
  const [icon, setIcon] = useState('CalendarClock')
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false)

  useEffect(() => {
    setPlan(subscription || {})
    if (subscription) {
      setName(subscription.name)
      setAmount(String(subscription.amount))
      setFrequency(subscription.frequency)
      setCustomInterval(String(subscription.customInterval || 3))
      setCustomUnit(subscription.customUnit || 'months')
      setDueDate(subscription.nextDueDate)
      setCategoryId(subscription.categoryId)
      setAccountId(subscription.accountId)
      setNotes(subscription.notes || '')
      setColor(subscription.color || '#3B82F6')
      setIcon(subscription.icon || 'CalendarClock')
    } else {
      setName('')
      setAmount('')
      setFrequency('monthly')
      setCustomInterval('3')
      setCustomUnit('months')
      setDueDate(dateKey())
      setAccountId(firstAccount)
      setCategoryId('')
      setNotes('')
      setColor('#3B82F6')
      setIcon('CalendarClock')
    }
  }, [subscription, open, firstAccount])

  if (!open) return null

  const handleSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault()
    const num = parseFloat(amount)
    if (!name.trim() || isNaN(num) || num <= 0) return

    const day = dueDate===subscription?.nextDueDate ? subscription.billingDay : Number(dueDate.slice(-2))
    const selected = accounts.find(a=>a.id===accountId)
    if (!dueDate || !day || !selected || selected.archived || (frequency==='custom' && (!Number.isInteger(+customInterval)||+customInterval<1 || +customInterval>365)) || (plan.reminderDaysBefore ?? 0)<0) return alert('Choose a valid due date, interval and account.')
    if (plan.type==='transfer' && !accounts.some(a=>a.id===plan.transferToAccountId && a.id!==accountId && a.currency===selected.currency && !a.archived)) return alert('Choose another account in the same currency.')
    const category = categories.find(c=>c.id===categoryId && c.type===(plan.type || 'expense')) || categories.find(c=>c.type===(plan.type || 'expense'))
    if(plan.type!=='transfer' && !category) return alert('Create a matching category first.')
    if(plan.autoRecord && dueDate<dateKey() && !confirm('Record all due dates since '+dueDate+'? Check your history first to avoid duplicates.')) return
    saveSubscription.mutate(
      {
        ...plan,
        id: subscription?.id,
        transferToAccountId: plan.type==='transfer' ? plan.transferToAccountId : undefined,
        name: name.trim(),
        amount: num,
        frequency,
        customInterval: frequency === 'custom' ? parseInt(customInterval, 10) || 1 : undefined,
        customUnit: frequency === 'custom' ? customUnit : undefined,
        billingDay: day,
        nextDueDate: dueDate,
        categoryId: category?.id || '',
        accountId: accountId || accounts[0]?.id || '',
        active: plan.active ?? true,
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
    if (!subscription) return
    const backup = { ...subscription }
    deleteSubscription.mutate(subscription.id, {
      onSuccess: () => {
        onClose()
        showUndo(`Deleted subscription "${backup.name}"`, () => {
          FolioStore.saveSubscription(backup)
          qc.invalidateQueries({ queryKey: ['subscriptions'] })
        })
      },
    })
  }

  return (
    <>
      <AdaptiveSheet
      open={open}
      onClose={onClose}
      title={isEditing ? 'Edit Subscription' : 'Add Recurring Subscription'}
      subtitle={isEditing ? 'Update billing day, recurring cost, or category' : 'Track subscriptions, memberships, and fixed commitments'}
      icon={<CalendarClock className="h-4 w-4" />}
      onSave={handleSubmit}
      saveLabel={isEditing ? 'Update Subscription' : 'Add Subscription'}
      isSaving={saveSubscription.isPending}
      onDelete={isEditing ? () => setConfirmDeleteOpen(true) : undefined}
      deleteLabel="Delete Subscription"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <Label htmlFor="sub-name" className="text-xs font-mono text-muted-foreground uppercase">
            Service Name
          </Label>
          <Input
            id="sub-name"
            placeholder="e.g. Netflix, OpenAI, Rent, AWS"
            required
            value={name}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setName(e.target.value)}
            className="mt-1 text-sm h-11"
            autoFocus={!isEditing}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <Label htmlFor="sub-amount" className="text-xs font-mono text-muted-foreground uppercase">
              Amount ({accounts.find(a=>a.id===accountId)?.currency || defaultCurrency})
            </Label>
            <Input
              id="sub-amount"
              type="number"
              step="0.01"
              required
              placeholder="0.00"
              value={amount}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => setAmount(e.target.value)}
              className="mt-1 text-base font-mono font-bold h-10"
            />
          </div>

          <div>
            <Label htmlFor="sub-freq" className="text-xs font-mono text-muted-foreground uppercase">
              Cadence
            </Label>
            <select
              id="sub-freq"
              value={frequency}
              onChange={(e) => setFrequency(e.target.value as BillingFrequency)}
              className="mt-1 w-full h-10 rounded-md border border-input bg-background px-3 text-xs text-foreground font-mono focus:outline-hidden focus:ring-2 focus:ring-ring"
            >
              <option value="monthly">Monthly</option>
              <option value="yearly">Yearly</option>
              <option value="weekly">Weekly</option>
              <option value="custom">Custom Cadence...</option>
            </select>
          </div>
        </div>

        <ScheduleFields value={plan} change={setPlan} accounts={accounts} accountId={accountId}/>
        {/* Custom Cadence Options */}
        {frequency === 'custom' && (
          <div className="p-3 rounded-lg border border-border bg-muted/30 space-y-2">
            <Label className="text-xs font-mono text-muted-foreground uppercase">
              Repeat Interval
            </Label>
            <div className="grid grid-cols-2 gap-2">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-mono text-muted-foreground">Every</span>
                <Input
                  type="number"
                  min="1"
                  max="365"
                  value={customInterval}
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) => setCustomInterval(e.target.value)}
                  className="h-9 text-xs font-mono"
                />
              </div>
              <select
                value={customUnit}
                onChange={(e) => setCustomUnit(e.target.value as CustomCadenceUnit)}
                className="h-9 rounded-md border border-input bg-background px-2.5 text-xs font-mono text-foreground"
              >
                <option value="days">Days</option>
                <option value="weeks">Weeks</option>
                <option value="months">Months</option>
                <option value="years">Years</option>
              </select>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <Label htmlFor="sub-day" className="text-xs font-mono text-muted-foreground uppercase">
              Next due date
            </Label>
            <Input
              id="sub-day"
              type="date"
              required
              value={dueDate}
              onChange={e=>setDueDate(e.target.value)}
              className="mt-1 text-xs font-mono h-10"
            />
          </div>

          <div>
            <Label htmlFor="sub-cat" className="text-xs font-mono text-muted-foreground uppercase">
              Category
            </Label>
            <select disabled={plan.type==='transfer'}
              id="sub-cat"
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="mt-1 w-full h-10 rounded-md border border-input bg-background px-3 text-xs text-foreground font-mono focus:outline-hidden focus:ring-2 focus:ring-ring"
            >
              {categories.filter(c=>c.type===(plan.type || 'expense')&&(!c.id.startsWith('wallet-category-')||c.id===subscription?.categoryId)).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <Label htmlFor="sub-acc" className="text-xs font-mono text-muted-foreground uppercase">
            Payment Account
          </Label>
          <select
            id="sub-acc"
            value={accountId}
            onChange={(e) => setAccountId(e.target.value)}
            className="mt-1 w-full h-10 rounded-md border border-input bg-background px-3 text-xs text-foreground font-mono focus:outline-hidden focus:ring-2 focus:ring-ring"
          >
            {accounts.filter(a=>(!a.archived&&!a.id.startsWith('paisa-asset-'))||a.id===subscription?.accountId).map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <Label htmlFor="sub-notes" className="text-xs font-mono text-muted-foreground uppercase">
            Notes / Details
          </Label>
          <Input
            id="sub-notes"
            placeholder="e.g. Annual renewal, shared family plan"
            value={notes}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setNotes(e.target.value)}
            className="mt-1 text-xs h-10"
          />
        </div>

        {/* Color Customization */}
        <div className="space-y-1.5 pt-2 border-t border-border/50">
          <Label className="text-xs font-mono text-muted-foreground uppercase">
            Subscription Color
          </Label>
          <ColorPicker color={color} onChange={setColor} />
        </div>

        {/* Icon Customization */}
        <div className="space-y-1.5 pt-2 border-t border-border/50">
          <div className="flex items-center justify-between">
            <Label className="text-xs font-mono text-muted-foreground uppercase">
              Subscription Icon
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
        title={`Delete Subscription "${subscription?.name}"?`}
        description={`Are you sure you want to delete ${subscription?.name} (${formatCurrency(subscription?.amount || 0)})? You can undo this action.`}
      />
    </>
  )
}
