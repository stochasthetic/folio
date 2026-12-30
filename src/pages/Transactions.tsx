import { LedgerIcon } from '@/components/ui/ledger-icon'
import { matchesTransaction } from '@/lib/search'
import { useState, useMemo, useRef, useEffect } from 'react'
import {
  Search,
  PlusCircle,
  Trash2,
  Receipt,
  Tag,
  Upload,
  Paperclip,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
} from 'lucide-react'
import { MultiSelect, type MultiSelectOption } from '@/components/ui/multi-select'
import { useLocation, useOutletContext } from 'react-router-dom'
import { useTransactions, useAccounts, useCategories, useDeleteTransaction } from '@/lib/queries'
import { useQueryClient } from '@tanstack/react-query'
import { useUndo } from '@/lib/undo'
import { FolioStore } from '@/lib/store'
import { ConfirmModal } from '@/components/modals/ConfirmModal'
import { formatDate } from '@/lib/utils'
import { usePrivacy } from '@/lib/privacy'
import { useCurrency } from '@/lib/currency'
import { Input } from '@/components/ui/input'
import type { Transaction } from '@/lib/types'
import { CsvImportModal } from '@/components/modals/CsvImportModal'
import { TransactionModal } from '@/components/modals/TransactionModal'

export function Transactions() {
  const location = useLocation()
  return <Ledger key={location.key} initialQuery={new URLSearchParams(location.search).get('q') || ''} />
}

function Ledger({ initialQuery }: { initialQuery: string }) {
  const { onOpenNewTransaction } = useOutletContext<{ onOpenNewTransaction: () => void }>()
  const { data: transactions = [] } = useTransactions()
  const { data: accounts = [] } = useAccounts()
  const { data: categories = [] } = useCategories()
  const deleteTx = useDeleteTransaction()
  const { formatAmount } = usePrivacy()
  const { defaultCurrency } = useCurrency()
  const { showUndo } = useUndo()
  const qc = useQueryClient()

  const [page, setPage] = useState(0)
  const [period, setPeriod] = useState('')
  const [duplicate, setDuplicate] = useState<Transaction | null>(null)
  const touch = useRef({ x: 0, y: 0, at: 0, handled: false })
  const [more, setMore] = useState(false)
  const [search, setSearch] = useState(initialQuery)
  const [selectedTypes, setSelectedTypes] = useState<string[]>([])
  const [selectedAccounts, setSelectedAccounts] = useState<string[]>([])
  const [selectedCategories, setSelectedCategories] = useState<string[]>([])
  const [sortBy, setSortBy] = useState<'date' | 'amount' | 'note' | 'category' | 'account'>('date')
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc')
  const [importModalOpen, setImportModalOpen] = useState(false)
  const [editingTx, setEditingTx] = useState<Transaction | null>(null)
  const [deletingTx, setDeletingTx] = useState<Transaction | null>(null)

  const handleConfirmDelete = () => {
    if (!deletingTx) return
    const backup = { ...deletingTx }
    deleteTx.mutate(deletingTx.id, {
      onSuccess: () => {
        showUndo(`Deleted transaction "${backup.note || 'Untitled'}"`, () => {
          FolioStore.saveTransaction(backup)
          qc.invalidateQueries({ queryKey: ['transactions'] })
          qc.invalidateQueries({ queryKey: ['accounts'] })
          qc.invalidateQueries({ queryKey: ['net-worth'] })
          qc.invalidateQueries({ queryKey: ['budget-summaries'] })
        })
      },
    })
  }
  const handleSort = (field: 'date' | 'amount' | 'note' | 'category' | 'account') => {
    if (sortBy === field) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc')
    } else {
      setSortBy(field)
      setSortOrder(field === 'amount' || field === 'date' ? 'desc' : 'asc')
    }
  }

  const typeOptions: MultiSelectOption[] = [
    { value: 'expense', label: 'Expenses Only' },
    { value: 'income', label: 'Income Only' },
    { value: 'transfer', label: 'Transfers Only' },
  ]

  const accountOptions: MultiSelectOption[] = useMemo(() => {
    return accounts.map((a) => ({
      value: a.id,
      label: a.name,
      color: a.color,
    }))
  }, [accounts])

  const categoryOptions: MultiSelectOption[] = useMemo(() => {
    return categories.map((c) => ({
      value: c.id,
      label: c.name + ' · ' + (c.id.startsWith('wallet-category-') ? 'Wallet · ' : '') + c.type,
      color: c.color,
    }))
  }, [categories])

  const filtered = useMemo(() => {
    const result = transactions.filter((tx) => {
      if (period && !tx.date.startsWith(period)) return false
      if (selectedTypes.length > 0 && !selectedTypes.includes(tx.type)) return false
      if (
        selectedAccounts.length > 0 &&
        !selectedAccounts.includes(tx.accountId) &&
        !selectedAccounts.includes(tx.transferToAccountId || '')
      )
        return false
      if (selectedCategories.length > 0 && !selectedCategories.includes(tx.categoryId)) return false

      if (
        search.trim() &&
        !matchesTransaction(
          tx,
          search,
          categories.find((c) => c.id === tx.categoryId)?.name,
          accounts
            .filter((a) => a.id === tx.accountId || a.id === tx.transferToAccountId)
            .map((a) => a.name)
            .join(' '),
        )
      )
        return false
      return true
    })

    // Sort
    return result.sort((a, b) => {
      let cmp = 0
      if (sortBy === 'date') {
        const timeA = a.time || '00:00'
        const timeB = b.time || '00:00'
        cmp = `${a.date} ${timeA}`.localeCompare(`${b.date} ${timeB}`)
      } else if (sortBy === 'amount') {
        cmp = a.amount - b.amount
      } else if (sortBy === 'note') {
        cmp = (a.note || '').localeCompare(b.note || '')
      } else if (sortBy === 'category') {
        const catA = categories.find((c) => c.id === a.categoryId)?.name || ''
        const catB = categories.find((c) => c.id === b.categoryId)?.name || ''
        cmp = catA.localeCompare(catB)
      } else if (sortBy === 'account') {
        const accA = accounts.find((acc) => acc.id === a.accountId)?.name || ''
        const accB = accounts.find((acc) => acc.id === b.accountId)?.name || ''
        cmp = accA.localeCompare(accB)
      }
      return sortOrder === 'asc' ? cmp : -cmp
    })
  }, [
    period,
    transactions,
    selectedTypes,
    selectedAccounts,
    selectedCategories,
    search,
    categories,
    accounts,
    sortBy,
    sortOrder,
  ])

  useEffect(
    () => setPage(0),
    [period, search, selectedAccounts, selectedCategories, selectedTypes, sortBy, sortOrder],
  )
  const lastPage = Math.max(0, Math.ceil(filtered.length / 50) - 1)
  const current = Math.min(lastPage, page)
  const visible = filtered.slice(current * 50, current * 50 + 50)
  const rates = FolioStore.getRates()
  const value = (tx: Transaction) =>
    tx.amount * (!tx.currency || tx.currency === defaultCurrency ? 1 : rates[tx.currency] || 0)
  const missing = filtered.some((tx) => tx.currency && tx.currency !== defaultCurrency && !rates[tx.currency])
  const totalFilteredExpense = filtered
    .filter((t) => t.type === 'expense')
    .reduce((sum, t) => sum + value(t), 0)

  const totalFilteredIncome = filtered
    .filter((t) => t.type === 'income')
    .reduce((sum, t) => sum + value(t), 0)

  return (
    <div className="space-y-3 animate-fade-in">
      {/* Compact Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
        <span className="text-xl font-bold">History</span>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setImportModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-border bg-card font-mono text-xs font-semibold hover:bg-muted transition-colors cursor-pointer"
          >
            <Upload className="h-3.5 w-3.5 text-primary" />
            <span>Import CSV</span>
          </button>
          <button
            onClick={onOpenNewTransaction}
            className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-primary text-primary-foreground font-mono text-xs font-semibold hover:opacity-90 shadow-xs cursor-pointer"
          >
            <PlusCircle className="h-3.5 w-3.5" />
            <span>New Transaction</span>
          </button>
        </div>
      </div>

      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <div className="relative flex-1 min-w-0">
            <Search className="size-5 absolute left-3 top-3.5 text-muted-foreground" />
            <Input
              type="search"
              aria-label="Search transactions"
              placeholder="Name, note or amount"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-10 h-12 text-base rounded-2xl bg-card"
            />
          </div>
          <button
            className="rounded-2xl px-3 min-h-12 bg-muted text-sm font-semibold"
            aria-expanded={more}
            onClick={() => setMore(!more)}
          >
            Filters
            {period || selectedTypes.length || selectedAccounts.length || selectedCategories.length
              ? ' •'
              : ''}
          </button>
        </div>
        {(period || selectedTypes.length + selectedAccounts.length + selectedCategories.length > 0) && (
          <button
            className="text-sm text-primary min-h-11"
            onClick={() => {
              setPeriod('')
              setSelectedTypes([])
              setSelectedAccounts([])
              setSelectedCategories([])
            }}
          >
            Clear filters · {period || 'All dates'} ×
          </button>
        )}
        {more && (
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4 rounded-2xl p-3 bg-card">
            <input
              type="month"
              aria-label="Month"
              value={period}
              onChange={(e) => setPeriod(e.target.value)}
              className="bg-muted text-sm rounded-xl min-h-11 px-3 min-w-0"
            />
            <MultiSelect
              options={typeOptions}
              selected={selectedTypes}
              onChange={setSelectedTypes}
              placeholder="Types"
            />
            <MultiSelect
              options={accountOptions}
              selected={selectedAccounts}
              onChange={setSelectedAccounts}
              placeholder="Accounts"
            />
            <MultiSelect
              options={categoryOptions}
              selected={selectedCategories}
              onChange={setSelectedCategories}
              placeholder="Categories"
            />
          </div>
        )}
        {missing && <p>Totals exclude currencies without conversion rates.</p>}
        <div className="grid grid-cols-3 gap-1 rounded-2xl bg-card p-3 text-xs text-muted-foreground">
          {(['Income', 'Expenses', 'Net'] as const).map((title, i) => (
            <div key={title}>
              {title}
              <strong
                className={
                  'block pt-1 tabular-nums text-[clamp(11px,3.1vw,16px)] [overflow-wrap:anywhere] ' +
                  ['text-emerald-500', 'text-rose-500', 'text-foreground'][i]
                }
              >
                {formatAmount(
                  [totalFilteredIncome, totalFilteredExpense, totalFilteredIncome - totalFilteredExpense][i],
                )}
              </strong>
            </div>
          ))}
        </div>
        <div className="flex items-center justify-between gap-1">
          <strong className="text-sm">{filtered.length.toLocaleString()} transactions</strong>
          <div className="flex items-center gap-1">
            <ArrowUpDown size={14} />{' '}
            <select
              aria-label="Sort transactions"
              value={`${sortBy}_${sortOrder}`}
              onChange={(e) => {
                const [f, o] = e.target.value.split('_') as [typeof sortBy, typeof sortOrder]
                setSortBy(f)
                setSortOrder(o)
              }}
              className="min-h-11 rounded border border-border bg-background px-2 text-[11px] font-mono text-foreground cursor-pointer"
            >
              <option value="date_desc">Date (Newest)</option>
              <option value="date_asc">Date (Oldest)</option>
              <option value="amount_desc">Amount (High to Low)</option>
              <option value="amount_asc">Amount (Low to High)</option>
              <option value="note_asc">Note (A-Z)</option>
              <option value="category_asc">Category (A-Z)</option>
            </select>
          </div>
        </div>
      </div>
      {/* Transactions Table */}
      <div className="rounded-xl border border-border bg-card overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center">
            <Receipt className="h-8 w-8 text-muted-foreground/40 mx-auto mb-2" />
            <p className="text-xs font-mono text-muted-foreground">No transactions found matching criteria</p>
          </div>
        ) : (
          <>
            {/* Desktop Table View (>= 768px) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-border bg-muted/40 font-mono text-[11px] text-muted-foreground uppercase tracking-wider select-none">
                    <th
                      onClick={() => handleSort('date')}
                      className="py-3 px-4 cursor-pointer hover:text-foreground"
                    >
                      <div className="flex items-center gap-1">
                        <span>Date</span>
                        {sortBy === 'date' &&
                          (sortOrder === 'asc' ? (
                            <ArrowUp className="h-3 w-3 text-primary" />
                          ) : (
                            <ArrowDown className="h-3 w-3 text-primary" />
                          ))}
                      </div>
                    </th>
                    <th
                      onClick={() => handleSort('note')}
                      className="py-3 px-4 cursor-pointer hover:text-foreground"
                    >
                      <div className="flex items-center gap-1">
                        <span>Description</span>
                        {sortBy === 'note' &&
                          (sortOrder === 'asc' ? (
                            <ArrowUp className="h-3 w-3 text-primary" />
                          ) : (
                            <ArrowDown className="h-3 w-3 text-primary" />
                          ))}
                      </div>
                    </th>
                    <th
                      onClick={() => handleSort('category')}
                      className="py-3 px-4 cursor-pointer hover:text-foreground"
                    >
                      <div className="flex items-center gap-1">
                        <span>Category</span>
                        {sortBy === 'category' &&
                          (sortOrder === 'asc' ? (
                            <ArrowUp className="h-3 w-3 text-primary" />
                          ) : (
                            <ArrowDown className="h-3 w-3 text-primary" />
                          ))}
                      </div>
                    </th>
                    <th
                      onClick={() => handleSort('account')}
                      className="py-3 px-4 cursor-pointer hover:text-foreground"
                    >
                      <div className="flex items-center gap-1">
                        <span>Account</span>
                        {sortBy === 'account' &&
                          (sortOrder === 'asc' ? (
                            <ArrowUp className="h-3 w-3 text-primary" />
                          ) : (
                            <ArrowDown className="h-3 w-3 text-primary" />
                          ))}
                      </div>
                    </th>
                    <th
                      onClick={() => handleSort('amount')}
                      className="py-3 px-4 text-right cursor-pointer hover:text-foreground"
                    >
                      <div className="flex items-center justify-end gap-1">
                        <span>Amount</span>
                        {sortBy === 'amount' &&
                          (sortOrder === 'asc' ? (
                            <ArrowUp className="h-3 w-3 text-primary" />
                          ) : (
                            <ArrowDown className="h-3 w-3 text-primary" />
                          ))}
                      </div>
                    </th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border text-xs">
                  {visible.map((tx) => {
                    const cat = categories.find((c) => c.id === tx.categoryId)
                    const acc = accounts.find((a) => a.id === tx.accountId)

                    return (
                      <tr
                        key={tx.id}
                        onClick={() => setEditingTx(tx)}
                        className="hover:bg-muted/40 transition-colors cursor-pointer"
                        title="Click to view or edit transaction"
                      >
                        <td className="py-3.5 px-4 font-mono text-muted-foreground whitespace-nowrap">
                          <div>{formatDate(tx.date)}</div>
                          {tx.time && <div className="text-[10px] text-muted-foreground/80">{tx.time}</div>}
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="font-semibold text-foreground flex items-center gap-1.5 flex-wrap">
                            <span>{tx.note || 'Untitled'}</span>
                            {tx.payee && (
                              <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-muted text-muted-foreground font-medium">
                                @{tx.payee}
                              </span>
                            )}
                            {tx.place && (
                              <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-muted/60 text-muted-foreground/80 font-medium">
                                📍 {tx.place}
                              </span>
                            )}
                            {tx.splits && tx.splits.length > 0 && (
                              <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-primary/10 text-primary font-medium">
                                Split ({tx.splits.length})
                              </span>
                            )}
                            {tx.attachments && tx.attachments.length > 0 && (
                              <span
                                className="inline-flex items-center gap-0.5 text-[10px] bg-primary/15 text-primary px-1.5 py-0.2 rounded font-mono"
                                title={`${tx.attachments.length} attachment(s)`}
                              >
                                <Paperclip className="h-2.5 w-2.5" />
                                <span>{tx.attachments.length}</span>
                              </span>
                            )}
                          </div>
                          {tx.tags && tx.tags.length > 0 && (
                            <div className="flex items-center gap-1 mt-1">
                              <Tag className="h-2.5 w-2.5 text-muted-foreground" />
                              {tx.tags.map((tag) => (
                                <span
                                  key={tag}
                                  className="text-[10px] bg-muted px-1 py-0.5 rounded text-muted-foreground font-mono"
                                >
                                  {tag}
                                </span>
                              ))}
                            </div>
                          )}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span
                            className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-medium"
                            style={{
                              backgroundColor: `${cat?.color || '#3B82F6'}15`,
                              color: cat?.color || '#3B82F6',
                            }}
                          >
                            <LedgerIcon
                              name={cat?.name || 'General'}
                              icon={cat?.icon}
                              color={cat?.color || '#3B82F6'}
                              size={14}
                            />
                            <span>{cat?.name || 'General'}</span>
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-muted-foreground font-mono whitespace-nowrap">
                          {acc?.name || 'Unknown'}
                        </td>
                        <td
                          className={`py-3.5 px-4 text-right font-mono font-bold whitespace-nowrap tnum ${
                            tx.type === 'income'
                              ? 'text-[var(--color-income)]'
                              : tx.type === 'expense'
                                ? 'text-[var(--color-destructive)]'
                                : 'text-[var(--color-transfer)]'
                          }`}
                        >
                          {tx.type === 'income' ? '+' : tx.type === 'expense' ? '-' : '⇄'}
                          {formatAmount(tx.amount, tx.currency)}
                          {tx.currency && tx.currency !== defaultCurrency && (
                            <span className="ml-1 text-[9px] font-mono px-1 py-0.2 rounded bg-primary/10 text-primary font-semibold">
                              {tx.currency}
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <button
                            onClick={(e) => {
                              e.stopPropagation()
                              setDeletingTx(tx)
                            }}
                            className="p-1 rounded-md text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
                            title="Delete transaction"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile High-Density Stacked Rows (Zero horizontal scroll) */}
            <div className="md:hidden divide-y divide-border">
              {visible.map((tx) => {
                const cat = categories.find((c) => c.id === tx.categoryId)
                const acc = accounts.find((a) => a.id === tx.accountId)

                return (
                  <div
                    key={tx.id}
                    onContextMenu={(e) => e.preventDefault()}
                    onTouchStart={(e) => {
                      touch.current = {
                        x: e.touches[0].clientX,
                        y: e.touches[0].clientY,
                        at: Date.now(),
                        handled: false,
                      }
                    }}
                    onTouchEnd={(e) => {
                      const g = touch.current
                      const dx = e.changedTouches[0].clientX - g.x
                      if (Math.abs(e.changedTouches[0].clientY - g.y) > 24) return
                      if (dx < -75) {
                        g.handled = true
                        setDeletingTx(tx)
                      } else if (dx > 75) {
                        g.handled = true
                        setEditingTx(tx)
                      } else if (Date.now() - g.at > 550) {
                        g.handled = true
                        setDuplicate(tx)
                      }
                    }}
                    onClick={() => {
                      if (!touch.current.handled) setEditingTx(tx)
                      touch.current.handled = false
                    }}
                    className="p-3 space-y-1.5 border-l-4 hover:bg-muted/40 transition-colors cursor-pointer"
                    style={{ borderLeftColor: cat?.color }}
                    title="Tap to edit"
                  >
                    <div className="flex gap-2 items-center">
                      <div
                        className="p-2 rounded-xl shrink-0"
                        style={{ backgroundColor: `${cat?.color || '#3B82F6'}22` }}
                      >
                        <LedgerIcon
                          name={cat?.name || 'General'}
                          icon={cat?.icon}
                          color={cat?.color || '#3B82F6'}
                        />
                      </div>
                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex items-start justify-between gap-2">
                          <div className="font-semibold text-sm text-foreground min-w-0">
                            <span className="block truncate">
                              {tx.note?.split(' • ')[0] || tx.payee || cat?.name || 'Untitled'}
                            </span>
                            {tx.note?.includes(' • ') && (
                              <span className="block text-xs truncate font-normal text-muted-foreground">
                                {tx.note.split(' • ').slice(1).join(' • ')}
                              </span>
                            )}
                            {tx.attachments && tx.attachments.length > 0 && (
                              <span className="inline-flex items-center gap-0.5 text-[9px] bg-primary/15 text-primary px-1 py-0.2 rounded font-mono shrink-0">
                                <Paperclip className="h-2.5 w-2.5" />
                                <span>{tx.attachments.length}</span>
                              </span>
                            )}
                          </div>
                          <div
                            className={`font-mono text-xs font-bold whitespace-nowrap tnum shrink-0 ${
                              tx.type === 'income'
                                ? 'text-[var(--color-income)]'
                                : tx.type === 'expense'
                                  ? 'text-[var(--color-destructive)]'
                                  : 'text-[var(--color-transfer)]'
                            }`}
                          >
                            {tx.type === 'income' ? '+' : tx.type === 'expense' ? '-' : '⇄'}
                            {formatAmount(tx.amount, tx.currency)}
                            {tx.currency && tx.currency !== defaultCurrency && (
                              <span className="ml-1 text-[9px] font-mono px-1 py-0.2 rounded bg-primary/10 text-primary font-semibold">
                                {tx.currency}
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Bottom line: Date • Category • Account and Actions */}
                        <div className="flex items-center justify-between text-[11px] text-muted-foreground font-mono">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span>
                              {formatDate(tx.date)}
                              {tx.time ? ` ${tx.time}` : ''}
                            </span>
                            <span>•</span>
                            <span
                              className="px-1.5 py-0.2 rounded font-sans font-medium"
                              style={{
                                backgroundColor: `${cat?.color || '#3B82F6'}18`,
                                color: cat?.color || '#3B82F6',
                              }}
                            >
                              {cat?.name || 'General'}
                            </span>
                            <span>•</span>
                            <span className="font-medium">{acc?.name || 'Account'}</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          </>
        )}
      </div>

      {lastPage > 0 && (
        <div className="flex items-center justify-center gap-3 text-sm">
          <button
            disabled={!current}
            className="border rounded p-2 disabled:opacity-40"
            onClick={() => setPage(current - 1)}
          >
            Previous
          </button>
          {current + 1} / {lastPage + 1}
          <button
            disabled={current === lastPage}
            className="border rounded p-2 disabled:opacity-40"
            onClick={() => setPage(current + 1)}
          >
            Next
          </button>
        </div>
      )}
      <ConfirmModal
        open={!!duplicate}
        onClose={() => setDuplicate(null)}
        title="Repeat transaction today?"
        description={duplicate?.note || 'Copies this entry without receipts.'}
        onConfirm={async () => {
          if (!duplicate) return
          const now = new Date()
          try {
            FolioStore.saveTransaction({
              ...duplicate,
              id: undefined,
              created: undefined,
              attachments: [],
              refundOfId: undefined,
              recurringId: undefined,
              date: new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10),
              time: now.toTimeString().slice(0, 5),
            })
            await qc.invalidateQueries()
          } catch (err) {
            alert(String(err))
          }
          setDuplicate(null)
        }}
        confirmLabel="Repeat"
        isDestructive={false}
      />
      {/* CSV Import Modal */}
      <CsvImportModal open={importModalOpen} onClose={() => setImportModalOpen(false)} />

      {/* Edit Transaction Modal */}
      <TransactionModal open={!!editingTx} onClose={() => setEditingTx(null)} transaction={editingTx} />

      {/* Confirm Delete Dialog */}
      <ConfirmModal
        open={!!deletingTx}
        onClose={() => setDeletingTx(null)}
        onConfirm={handleConfirmDelete}
        title="Delete Transaction?"
        description={`Are you sure you want to remove "${deletingTx?.note || 'Untitled'}" (${formatAmount(deletingTx?.amount || 0, deletingTx?.currency)})? This will adjust your account balance.`}
      />
    </div>
  )
}
