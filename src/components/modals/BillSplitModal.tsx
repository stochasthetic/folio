import { useState, useMemo } from 'react'
import { Split, Plus, Trash2, Users, Layers, Check } from 'lucide-react'
import { AdaptiveSheet } from '@/components/ui/adaptive-sheet'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAccounts, useCategories, useUserProfile } from '@/lib/queries'
import { useCurrency, formatCurrency } from '@/lib/currency'
import type { TransactionSplit } from '@/lib/types'

interface Props {
  open: boolean
  onClose: () => void
  totalAmount: number
  currency?: string
  initialSplits?: TransactionSplit[]
  onApplyCategorySplits: (splits: TransactionSplit[]) => void
  onCreatePeerDebts?: (
    splits: { contactName: string; amount: number; note: string; repaymentAccountId?: string }[],
  ) => void
}

export function BillSplitModal({
  open,
  onClose,
  totalAmount,
  currency,
  initialSplits = [],
  onApplyCategorySplits,
  onCreatePeerDebts,
}: Props) {
  const { data: categories = [] } = useCategories()
  const { data: accounts = [] } = useAccounts()
  const { data: profile } = useUserProfile()
  const { defaultCurrency, symbol } = useCurrency()
  const cur = currency || defaultCurrency
  const pendingAccount = accounts.find(
    (a) => a.id === profile?.splitPendingAccountId && !a.archived && a.currency === cur,
  )
  const repaymentOptions = accounts.filter(
    (a) => !a.archived && a.currency === cur && a.id !== pendingAccount?.id,
  )

  const [mode, setMode] = useState<'categories' | 'people'>('categories')

  // --- Category Split State ---
  const [catSplits, setCatSplits] = useState<TransactionSplit[]>(() => {
    if (initialSplits.length > 0) return initialSplits
    const firstCat = categories.find((c) => c.type === 'expense')?.id || categories[0]?.id || ''
    return [
      {
        id: `s-1`,
        categoryId: firstCat,
        amount: Math.ceil(Math.round(totalAmount * 100) / 2) / 100,
        note: '',
      },
      {
        id: `s-2`,
        categoryId: firstCat,
        amount: Math.floor(Math.round(totalAmount * 100) / 2) / 100,
        note: '',
      },
    ]
  })

  // --- People Split State ---
  const [peopleNames, setPeopleNames] = useState<string>('')
  const [includeSelf, setIncludeSelf] = useState(true)
  const [createLentRecords, setCreateLentRecords] = useState(true)
  const [repaymentAccountId, setRepaymentAccountId] = useState<string>(
    () =>
      repaymentOptions.find((a) => a.id === profile?.splitRepaymentAccountId)?.id || '',
  )

  const peopleList = useMemo(() => {
    const parsed = peopleNames
      .split(',')
      .map((n) => n.trim())
      .filter(Boolean)
    return parsed
  }, [peopleNames])

  const totalShares = peopleList.length + (includeSelf ? 1 : 0)
  const perPersonShare = totalShares > 0 ? Math.round((totalAmount / totalShares) * 100) / 100 : 0

  function share(index: number) {
    const cents = Math.round(totalAmount * 100)
    return (Math.floor(cents / totalShares) + (index < cents % totalShares ? 1 : 0)) / 100
  }

  // Category split sum calculation
  const allocatedCategorySum = useMemo(() => {
    return catSplits.reduce((sum, s) => sum + (Number(s.amount) || 0), 0)
  }, [catSplits])

  const remainingCategoryAmount = Math.round((totalAmount - allocatedCategorySum) * 100) / 100

  const handleAddSplitLine = () => {
    const defaultCat = categories.find((c) => c.type === 'expense')?.id || categories[0]?.id || ''
    const amountToAssign = remainingCategoryAmount > 0 ? remainingCategoryAmount : 0
    setCatSplits((prev) => [
      ...prev,
      { id: `s-${Date.now()}`, categoryId: defaultCat, amount: amountToAssign, note: '' },
    ])
  }

  const handleRemoveSplitLine = (id: string) => {
    if (catSplits.length <= 1) return
    setCatSplits((prev) => prev.filter((s) => s.id !== id))
  }

  const handleUpdateSplit = <K extends keyof TransactionSplit>(
    id: string,
    field: K,
    val: TransactionSplit[K],
  ) => {
    setCatSplits((prev) => prev.map((s) => (s.id === id ? { ...s, [field]: val } : s)))
  }

  const handleApplyCategorySplits = () => {
    onApplyCategorySplits(catSplits)
    onClose()
  }

  const handleApplyPeopleSplits = () => {
    if (createLentRecords && onCreatePeerDebts && peopleList.length > 0) {
      const debtEntries = peopleList.map((person, i) => ({
        contactName: person,
        amount: share(i),
        note: `Bill split share (${formatCurrency(totalAmount, cur)} bill)`,
        repaymentAccountId: repaymentAccountId || undefined,
      }))
      onCreatePeerDebts(debtEntries)
    } else onCreatePeerDebts?.([])
    onClose()
  }

  return (
    <AdaptiveSheet
      open={open}
      onClose={onClose}
      title="Split Transaction & Expenses"
      subtitle={`Total Amount: ${formatCurrency(totalAmount, cur)}`}
      icon={<Split className="h-4 w-4" />}
      onSave={mode === 'categories' ? handleApplyCategorySplits : handleApplyPeopleSplits}
      saveLabel={mode === 'categories' ? 'Apply Category Splits' : 'Apply to transaction'}
      saveDisabled={
        mode === 'categories'
          ? Math.abs(remainingCategoryAmount) > 0.005 || catSplits.some((s) => !(s.amount > 0))
          : !peopleList.length ||
            new Set(peopleList).size !== peopleList.length ||
            share(totalShares - 1) <= 0
      }
    >
      <div className="space-y-4">
        {/* Mode Toggle */}
        <div className="grid grid-cols-2 gap-1 bg-muted p-1 rounded-lg">
          <button
            type="button"
            onClick={() => setMode('categories')}
            className={`py-2 rounded-md text-xs font-mono font-medium flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              mode === 'categories'
                ? 'bg-card text-foreground shadow-xs font-bold'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <Layers className="h-3.5 w-3.5 text-primary" />
            <span>Category Split</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('people')}
            className={`py-2 rounded-md text-xs font-mono font-medium flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              mode === 'people'
                ? 'bg-card text-foreground shadow-xs font-bold'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <Users className="h-3.5 w-3.5 text-primary" />
            <span>Split with Friends</span>
          </button>
        </div>

        {/* MODE 1: Category Splitting */}
        {mode === 'categories' && (
          <div className="space-y-3 pt-1">
            <div className="flex items-center justify-between text-xs font-mono p-2.5 rounded-lg border border-border bg-muted/40">
              <span>
                Allocated:{' '}
                <strong className="text-foreground">{formatCurrency(allocatedCategorySum, cur)}</strong>
              </span>
              <span
                className={
                  remainingCategoryAmount === 0 ? 'text-emerald-500 font-bold' : 'text-amber-500 font-bold'
                }
              >
                {remainingCategoryAmount === 0 ? (
                  <span className="flex items-center gap-1">
                    <Check className="h-3.5 w-3.5" /> Balanced
                  </span>
                ) : remainingCategoryAmount > 0 ? (
                  `${formatCurrency(remainingCategoryAmount, cur)} remaining`
                ) : (
                  `${formatCurrency(Math.abs(remainingCategoryAmount), cur)} over`
                )}
              </span>
            </div>

            <div className="space-y-2">
              {catSplits.map((split, idx) => (
                <div key={split.id} className="p-2.5 rounded-lg border border-border bg-card space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-mono text-muted-foreground uppercase">
                      Split #{idx + 1}
                    </span>
                    {catSplits.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveSplitLine(split.id)}
                        className="p-1 rounded text-muted-foreground hover:text-destructive transition-colors cursor-pointer"
                        title="Remove line"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <select
                        value={split.categoryId}
                        onChange={(e) => handleUpdateSplit(split.id, 'categoryId', e.target.value)}
                        className="w-full h-9 rounded-md border border-input bg-background px-2 text-xs font-mono text-foreground focus:ring-1 focus:ring-ring"
                      >
                        {categories.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="relative">
                      <Input
                        type="number"
                        step="0.01"
                        placeholder="0.00"
                        value={split.amount || ''}
                        onChange={(e) =>
                          handleUpdateSplit(split.id, 'amount', parseFloat(e.target.value) || 0)
                        }
                        className="h-9 text-xs font-mono font-bold pl-6"
                      />
                      <span className="absolute left-2.5 top-1/2 -translate-y-1/2 font-mono text-xs text-muted-foreground">
                        {symbol}
                      </span>
                    </div>
                  </div>

                  <Input
                    placeholder="Note for this split (optional)"
                    value={split.note || ''}
                    onChange={(e) => handleUpdateSplit(split.id, 'note', e.target.value)}
                    className="h-8 text-xs font-mono"
                  />
                </div>
              ))}
            </div>

            <Button
              type="button"
              variant="outline"
              onClick={handleAddSplitLine}
              className="w-full h-9 font-mono text-xs gap-1.5 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Split Line</span>
            </Button>
          </div>
        )}

        {/* MODE 2: People / Expense Sharing */}
        {mode === 'people' && (
          <div className="space-y-4 pt-1">
            <div>
              <Label className="text-xs font-mono text-muted-foreground uppercase">
                Friends / Contacts (Comma Separated)
              </Label>
              <Input
                value={peopleNames}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => setPeopleNames(e.target.value)}
                placeholder="e.g. Sarah, David, Emily"
                className="mt-1 text-xs font-mono h-10"
              />
            </div>

            <div className="flex items-center gap-2 p-2.5 rounded-lg border border-border bg-muted/30">
              <input
                id="inc-self"
                type="checkbox"
                checked={includeSelf}
                onChange={(e) => setIncludeSelf(e.target.checked)}
                className="rounded border-input text-primary focus:ring-primary"
              />
              <Label htmlFor="inc-self" className="text-xs font-mono cursor-pointer">
                Include myself in the split ({totalShares} shares total)
              </Label>
            </div>

            {/* Split breakdown card */}
            <div className="p-3 rounded-lg border border-border bg-card space-y-2">
              <span className="text-[10px] font-mono uppercase text-muted-foreground block">
                Calculated Breakdown
              </span>
              <div className="flex items-center justify-between text-xs font-mono">
                <span className="text-muted-foreground">Each person owes:</span>
                <span className="font-bold text-foreground text-sm">
                  {formatCurrency(perPersonShare, cur)}
                </span>
              </div>

              {peopleList.length > 0 && (
                <div className="space-y-1 pt-2 border-t border-border/50 text-xs font-mono">
                  {peopleList.map((name, i) => (
                    <div key={name} className="flex items-center justify-between text-muted-foreground">
                      <span>{name}</span>
                      <span className="font-semibold text-primary">+{formatCurrency(share(i), cur)}</span>
                    </div>
                  ))}
                  {includeSelf && (
                    <div className="flex items-center justify-between text-muted-foreground">
                      <span>Your share</span>
                      <span className="font-semibold text-foreground">
                        {formatCurrency(share(peopleList.length), cur)}
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="space-y-3">
              <div className="flex items-center gap-2 p-2.5 rounded-lg border border-primary/20 bg-primary/5">
                <input
                  id="create-lent"
                  type="checkbox"
                  checked={createLentRecords}
                  onChange={(e) => setCreateLentRecords(e.target.checked)}
                  className="rounded border-input text-primary focus:ring-primary"
                />
                <Label htmlFor="create-lent" className="text-xs font-mono text-primary cursor-pointer">
                  Track friends&apos; shares via {pendingAccount?.name || 'Pending Splits'}
                </Label>
              </div>

              {createLentRecords && (
                <div className="space-y-2">
                  <div>
                    <Label
                      htmlFor="split-repay-select"
                      className="text-[11px] font-mono text-muted-foreground uppercase"
                    >
                      Repayment Account (when settled)
                    </Label>
                    <select
                      id="split-repay-select"
                      value={repaymentAccountId}
                      onChange={(e) => setRepaymentAccountId(e.target.value)}
                      className="mt-1 w-full h-9 rounded-md border border-input bg-background px-2 text-xs font-mono text-foreground focus:ring-1 focus:ring-ring"
                    >
                      <option value="">Choose when settling</option>
                      {repaymentOptions.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  {peopleList.length > 0 && (
                    <p className="text-[11px] font-mono text-muted-foreground">
                      {includeSelf
                        ? `Your share (${formatCurrency(share(peopleList.length), cur)}) saves as the expense. `
                        : 'Full amount transfers out as lent. '}
                      Friends&apos; share (
                      {formatCurrency(
                        peopleList.reduce((sum, _, i) => sum + share(i), 0),
                        cur,
                      )}
                      ) transfers to {pendingAccount?.name || 'Pending Splits'}.
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </AdaptiveSheet>
  )
}
