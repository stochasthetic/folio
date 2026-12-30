import { BudgetFields } from './PlanningFields'
import { useState, useEffect, useMemo } from 'react'
import { Target, FolderTree } from 'lucide-react'
import { useCategories, useSaveBudget, useDeleteBudget, useBudgets, useBudgetTree } from '@/lib/queries'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useCurrency, formatCurrency } from '@/lib/currency'
import { AdaptiveSheet } from '@/components/ui/adaptive-sheet'
import { ConfirmModal } from '@/components/modals/ConfirmModal'
import { ColorPicker } from '@/components/ui/color-picker'
import { IconPicker } from '@/components/ui/icon-picker'
import { DynamicIcon } from '@/components/ui/dynamic-icon'
import { useUndo } from '@/lib/undo'
import { FolioStore } from '@/lib/store'
import { useQueryClient } from '@tanstack/react-query'
import type { Budget, BudgetTreeItem } from '@/lib/types'

interface Props {
  open: boolean
  onClose: () => void
  budget?: Budget | null
  initialParentId?: string | null
  initialCategoryId?: string
}

export function BudgetModal({
  open,
  onClose,
  budget,
  initialParentId,
  initialCategoryId,
}: Props) {
  const { data: categories = [] } = useCategories()
  const { data: budgets = [] } = useBudgets()
  const { data: budgetTree = [] } = useBudgetTree()
  const saveBudget = useSaveBudget()
  const deleteBudget = useDeleteBudget()
  const { showUndo } = useUndo()
  const qc = useQueryClient()
  const { symbol } = useCurrency()

  const expenseCategories = categories.filter((c) => c.type === 'expense' && (!c.id.startsWith('wallet-category-') || c.id===budget?.categoryId || c.id===initialCategoryId))

  const isEditing = !!budget
  const [plan, setPlan] = useState<Partial<Budget>>({})
  const [name, setName] = useState('')
  const [parentBudgetId, setParentBudgetId] = useState<string>('')
  const [categoryId, setCategoryId] = useState('')
  const [amount, setAmount] = useState('')
  const [autoSumChildren, setAutoSumChildren] = useState(false)
  const [color, setColor] = useState('#EF4444')
  const [icon, setIcon] = useState('Utensils')
  const [notes, setNotes] = useState('')
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false)

  // Find all descendant IDs of the current editing budget to prevent circular loops
  const forbiddenParentIds = useMemo(() => {
    if (!budget?.id) return new Set<string>()
    const set = new Set<string>([budget.id])

    const collectDescendants = (nodeId: string) => {
      const children = budgets.filter((b) => b.parentBudgetId === nodeId)
      for (const ch of children) {
        set.add(ch.id)
        collectDescendants(ch.id)
      }
    }
    collectDescendants(budget.id)
    return set
  }, [budget, budgets])

  // Flatten budget tree with indentation labels for parent selector
  const parentOptions = useMemo(() => {
    const options: { id: string; label: string; disabled: boolean }[] = [
      { id: '', label: 'None (Top-Level Root Budget)', disabled: false },
    ]

    const flatten = (items: BudgetTreeItem[], indent = '') => {
      for (const item of items) {
        const isForbidden = forbiddenParentIds.has(item.id)
        options.push({
          id: item.id,
          label: `${indent}${indent ? '↳ ' : '📁 '}${item.name}`,
          disabled: isForbidden,
        })
        if (item.children && item.children.length > 0) {
          flatten(item.children, `${indent}   `)
        }
      }
    }

    flatten(budgetTree)
    return options
  }, [budgetTree, forbiddenParentIds])

  useEffect(() => {
    setPlan(budget || {})
    if (budget) {
      setName(budget.name || '')
      setParentBudgetId(budget.parentBudgetId || '')
      setCategoryId(budget.categoryId || '')
      setAmount(String(budget.amount || ''))
      setAutoSumChildren(!!budget.autoSumChildren)
      setColor(budget.color || '#EF4444')
      setIcon(budget.icon || 'Utensils')
      setNotes(budget.notes || '')
    } else {
      setName('')
      setParentBudgetId(initialParentId || '')
      setCategoryId(initialCategoryId || '')
      setAmount('')
      setAutoSumChildren(false)
      setColor('#EF4444')
      setIcon('Utensils')
      setNotes('')
    }
  }, [budget, initialParentId, initialCategoryId, open])

  const handleCategorySelect = (catId: string) => {
    setCategoryId(catId)
    if (catId && !name) {
      const cat = categories.find((c) => c.id === catId)
      if (cat) {
        setName(cat.name)
        if (cat.color) setColor(cat.color)
        if (cat.icon) setIcon(cat.icon)
      }
    }
  }

  const handleSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault()
    const num = parseFloat(amount) || 0
    if (!name.trim()) return

    if (plan.period==='custom' && (!plan.customStartDate || !plan.customEndDate || plan.customEndDate<plan.customStartDate)) return alert('Choose a valid start and end date.')
    if (num < 0 || (plan.alertPercent ?? 80)<1 || (plan.alertPercent ?? 80)>100 || (plan.customStartDay ?? 1)<1 || (plan.customStartDay ?? 1)>31) return alert('Check budget amount, alert percentage and start day.')
    saveBudget.mutate(
      {
        ...plan,
        id: budget?.id,
        name: name.trim(),
        parentBudgetId: parentBudgetId || null,
        categoryId: categoryId || undefined,
        amount: num,
        autoSumChildren,
        color,
        icon,
        notes: notes.trim() || undefined,
        period: plan.period || 'monthly',
        created: budget?.created || new Date().toISOString(),
      },
      {
        onSuccess: () => {
          onClose()
        },
      }
    )
  }

  const handleConfirmDelete = () => {
    if (!budget) return
    const backup = { ...budget }
    deleteBudget.mutate(budget.id, {
      onSuccess: () => {
        onClose()
        showUndo(`Deleted budget "${backup.name || 'Untitled'}"`, () => {
          FolioStore.saveBudget(backup)
          qc.invalidateQueries({ queryKey: ['budgets'] })
          qc.invalidateQueries({ queryKey: ['budget-summaries'] })
          qc.invalidateQueries({ queryKey: ['budget-tree'] })
        })
      },
    })
  }

  return (
    <>
      <AdaptiveSheet
        open={open}
        onClose={onClose}
        title={isEditing ? 'Configure Budget' : 'Create Budget'}
        subtitle="Set spending guardrails, hierarchy nesting, and visual identity"
        icon={<Target className="h-4 w-4" />}
        onSave={handleSubmit}
        saveLabel={isEditing ? 'Update Budget' : 'Save Budget'}
        isSaving={saveBudget.isPending}
        onDelete={isEditing ? () => setConfirmDeleteOpen(true) : undefined}
        deleteLabel="Delete Budget"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Budget Name */}
          <div>
            <Label htmlFor="b-name" className="text-xs font-mono text-muted-foreground uppercase">
              Budget Name
            </Label>
            <Input
              id="b-name"
              required
              placeholder="e.g. Food & Dining, Groceries, Daily Coffee"
              value={name}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => setName(e.target.value)}
              className="mt-1 text-sm h-11"
              autoFocus={!isEditing}
            />
          </div>

          {/* Parent Budget Hierarchy Mapping */}
          <div>
            <div className="flex items-center gap-1.5 text-xs font-mono text-muted-foreground uppercase mb-1">
              <FolderTree className="h-3.5 w-3.5 text-primary" />
              <Label htmlFor="b-parent" className="cursor-pointer">
                Parent Budget (Nesting Level)
              </Label>
            </div>
            <select
              id="b-parent"
              value={parentBudgetId}
              onChange={(e) => setParentBudgetId(e.target.value)}
              className="w-full h-11 rounded-md border border-input bg-background px-3 text-xs font-mono text-foreground focus:ring-1 focus:ring-ring cursor-pointer"
            >
              {parentOptions.map((opt) => (
                <option key={opt.id} value={opt.id} disabled={opt.disabled}>
                  {opt.label} {opt.disabled ? '(Self / Descendant)' : ''}
                </option>
              ))}
            </select>
            <p className="text-[11px] text-muted-foreground font-mono mt-1">
              Select a parent budget to nest this budget anywhere in the hierarchy tree.
            </p>
          </div>

          {/* Amount & Auto-sum */}
          <div className="space-y-2">
            <div>
              <Label htmlFor="b-amount" className="text-xs font-mono text-muted-foreground uppercase">
                Spending Limit ({symbol})
              </Label>
              <Input
                id="b-amount"
                type="number"
                step="10"
                required={!autoSumChildren}
                disabled={autoSumChildren}
                placeholder="0.00"
                value={amount}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => setAmount(e.target.value)}
                className="mt-1 text-base font-mono font-bold h-11"
              />
            </div>

            <div className="flex items-center gap-2 p-2.5 rounded-lg border border-border bg-muted/30">
              <input
                id="b-autosum"
                type="checkbox"
                checked={autoSumChildren}
                onChange={(e) => setAutoSumChildren(e.target.checked)}
                className="rounded border-input text-primary focus:ring-primary cursor-pointer"
              />
              <Label htmlFor="b-autosum" className="text-xs font-mono cursor-pointer text-muted-foreground">
                Auto-calculate limit as sum of sub-budgets
              </Label>
            </div>
          </div>

          <label className="flex items-center gap-3 min-h-12 text-sm">
            <input type="checkbox" checked={!!plan.manual} onChange={e=>setPlan({...plan,manual:e.target.checked})}/>
            <span>Manual assignment<small className="block text-muted-foreground">Only count payments explicitly assigned to this budget or its children.</small></span>
          </label>
          <div hidden={plan.manual}>
            <Label htmlFor="b-cat" className="text-xs font-mono text-muted-foreground uppercase">
              Linked Transaction Category (Optional)
            </Label>
            <select
              id="b-cat"
              value={categoryId}
              onChange={(e) => handleCategorySelect(e.target.value)}
              className="mt-1 w-full h-11 rounded-md border border-input bg-background px-3 text-xs font-mono text-foreground focus:ring-1 focus:ring-ring cursor-pointer"
            >
              <option value="">No linked category (Parent Group / Envelope)</option>
              {expenseCategories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <p className="text-[11px] text-muted-foreground font-mono mt-1">
              Transactions tagged with this category automatically accumulate into this budget.
            </p>
          </div>

          <BudgetFields value={plan} change={setPlan} categories={expenseCategories} autoSum={autoSumChildren}/>
          {/* Color & Icon Customization */}
          <div className="space-y-3 pt-2 border-t border-border/50">
            <div>
              <Label className="text-xs font-mono text-muted-foreground uppercase block mb-1.5">
                Budget Color
              </Label>
              <ColorPicker color={color} onChange={setColor} />
            </div>

            <div className="space-y-1.5 pt-1">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-mono text-muted-foreground uppercase">
                  Budget Icon
                </Label>
                <div className="flex items-center gap-1.5 text-xs font-mono text-foreground">
                  <DynamicIcon name={icon} className="h-4 w-4" style={{ color }} />
                  <span>{icon}</span>
                </div>
              </div>
              <IconPicker icon={icon} color={color} onChange={setIcon} />
            </div>
          </div>

          {/* Strategy / Notes */}
          <div>
            <Label htmlFor="b-notes" className="text-xs font-mono text-muted-foreground uppercase">
              Notes / Strategy
            </Label>
            <Input
              id="b-notes"
              placeholder="e.g. Cap weekly grocery spend to $120"
              value={notes}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => setNotes(e.target.value)}
              className="mt-1 text-xs font-mono h-10"
            />
          </div>
        </form>
      </AdaptiveSheet>

      {/* Confirm Delete Dialog */}
      <ConfirmModal
        open={confirmDeleteOpen}
        onClose={() => setConfirmDeleteOpen(false)}
        onConfirm={handleConfirmDelete}
        title={`Delete Budget "${budget?.name || 'Untitled'}"?`}
        description={`Are you sure you want to delete this budget (${formatCurrency(budget?.amount || 0)})? Any sub-budgets will be reassigned to its parent.`}
      />
    </>
  )
}
