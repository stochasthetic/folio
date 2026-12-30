import { useEffect, useState } from 'react'
import { PlusCircle, Landmark, CreditCard, TrendingUp, Trash2, HandCoins, Clock, X } from 'lucide-react'
import {
  useTransactions,
  useAccounts,
  useAddAccount,
  useDeleteAccount,
  useMoveAccount,
  useDebts,
  useAccountTypes,
  useDeleteDebt,
  useSettleAllForContact,
  useUserProfile,
} from '@/lib/queries'
import { useQueryClient } from '@tanstack/react-query'
import { useUndo } from '@/lib/undo'
import { FolioStore } from '@/lib/store'
import { ConfirmModal } from '@/components/modals/ConfirmModal'
import { usePrivacy } from '@/lib/privacy'
import { AccountModal } from '@/components/modals/AccountModal'
import { DebtModal } from '@/components/modals/DebtModal'
import { RecordPaymentModal } from '@/components/modals/RecordPaymentModal'
import type { Account, DebtRecord } from '@/lib/types'
import { CollapsibleSection } from '@/components/ui/collapsible-section'
import { AccountLayouts, AccountLayoutSwitcher } from '@/components/accounts/AccountLayouts'
import {
  readAccountLayout,
  writeAccountLayout,
  type AccountLayout,
} from '@/components/accounts/accountLayout'

export function Accounts() {
  const { data: accounts = [] } = useAccounts()
  const { data: transactions = [] } = useTransactions()
  const [showArchive, setShowArchive] = useState(false)
  const visibleAccounts = accounts.filter((a) => showArchive || !a.archived)
  const saveAccount = useAddAccount()
  const deleteAccount = useDeleteAccount()
  const moveAccount = useMoveAccount()
  const [layout, setLayout] = useState<AccountLayout>(() => readAccountLayout())
  const [errorMessage, setErrorMessage] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  const [editingAccount, setEditingAccount] = useState<Account | null>(null)
  const [deletingAccount, setDeletingAccount] = useState<Account | null>(null)
  const { formatAmount } = usePrivacy()
  const { showUndo } = useUndo()
  const qc = useQueryClient()

  useEffect(() => {
    const syncLayout = () => setLayout(readAccountLayout())
    window.addEventListener('folio-ledger-refresh', syncLayout)
    return () => window.removeEventListener('folio-ledger-refresh', syncLayout)
  }, [])

  const handleLayoutChange = (next: AccountLayout) => {
    setLayout(next)
    writeAccountLayout(next)
  }

  const handleToggleArchive = (acc: Account) => {
    const previous = { ...acc }
    const nextArchived = !acc.archived
    setErrorMessage('')
    saveAccount.mutate(
      { ...acc, archived: nextArchived },
      {
        onSuccess: () => {
          showUndo(nextArchived ? `Archived "${previous.name}"` : `Restored "${previous.name}"`, () => {
            FolioStore.saveAccount(previous)
            qc.invalidateQueries({ queryKey: ['accounts'] })
            qc.invalidateQueries({ queryKey: ['net-worth'] })
          })
        },
        onError: (err) => {
          setErrorMessage(err instanceof Error ? err.message : 'Unable to update account.')
        },
      },
    )
  }

  // Debts (Lent / Borrowed)
  const { data: debts = [] } = useDebts()
  const { data: types = [] } = useAccountTypes()
  const { data: profile } = useUserProfile()
  const deleteDebt = useDeleteDebt()
  const settleAll = useSettleAllForContact()
  const [groupAccounts, setGroupAccounts] = useState<Record<string, string>>({})
  const [settleNotice, setSettleNotice] = useState('')

  const [debtModalOpen, setDebtModalOpen] = useState(false)
  const [editingDebt, setEditingDebt] = useState<DebtRecord | null>(null)
  const [paymentDebt, setPaymentDebt] = useState<DebtRecord | null>(null)
  const [deletingDebt, setDeletingDebt] = useState<DebtRecord | null>(null)

  const rates = FolioStore.getRates(),
    base = FolioStore.getDefaultCurrency()
  const missing = new Set<string>()
  const convert = (amount: number, currency: string) => {
    if (!currency || currency === base) return amount
    if (!rates[currency]) missing.add(currency)
    return amount * (rates[currency] || 0)
  }
  const totalLent = debts
    .filter((d) => d.type === 'lent' && !d.settled)
    .reduce((sum, d) => sum + convert(d.balanceRemaining, d.currency), 0)

  const totalBorrowed = debts
    .filter((d) => d.type === 'borrowed' && !d.settled)
    .reduce((sum, d) => sum + convert(d.balanceRemaining, d.currency), 0)

  const pendingGroups = Array.from(
    debts
      .filter((d) => !d.settled && d.balanceRemaining > 0)
      .reduce(
        (map, d) => {
          const contactName = d.contactName.trim()
          const key = `${contactName.toLowerCase()}|${d.currency}`
          const current = map.get(key) || {
            key,
            contactName,
            currency: d.currency,
            count: 0,
            lentCents: 0,
            borrowedCents: 0,
            sourceIds: new Set<string>(),
            preferredRepaymentId: '',
          }
          current.count += 1
          if (d.type === 'lent') {
            current.lentCents += Math.round(d.balanceRemaining * 100)
            if (d.sourceAccountId) current.sourceIds.add(d.sourceAccountId)
          } else {
            current.borrowedCents += Math.round(d.balanceRemaining * 100)
          }
          if (!current.preferredRepaymentId && d.repaymentAccountId) {
            current.preferredRepaymentId = d.repaymentAccountId
          }
          map.set(key, current)
          return map
        },
        new Map<
          string,
          {
            key: string
            contactName: string
            currency: string
            count: number
            lentCents: number
            borrowedCents: number
            sourceIds: Set<string>
            preferredRepaymentId: string
          }
        >(),
      )
      .values(),
  ).sort((a, b) => Math.abs(b.lentCents - b.borrowedCents) - Math.abs(a.lentCents - a.borrowedCents))

  const handleConfirmDeleteDebt = () => {
    if (!deletingDebt) return
    const backup = { ...deletingDebt }
    deleteDebt.mutate(deletingDebt.id, {
      onSuccess: () => {
        showUndo(`Deleted debt entry for ${backup.contactName}`, () => {
          FolioStore.saveDebt(backup)
          qc.invalidateQueries({ queryKey: ['debts'] })
        })
      },
    })
  }

  const handleConfirmDelete = () => {
    if (!deletingAccount) return
    const backupAccount = { ...deletingAccount }
    setErrorMessage('')

    deleteAccount.mutate(deletingAccount.id, {
      onSuccess: () => {
        showUndo(`Deleted account "${backupAccount.name}"`, () => {
          FolioStore.saveAccount(backupAccount)
          qc.invalidateQueries({ queryKey: ['accounts'] })
          qc.invalidateQueries({ queryKey: ['transactions'] })
          qc.invalidateQueries({ queryKey: ['net-worth'] })
        })
      },
      onError: (err) => {
        setErrorMessage(err instanceof Error ? err.message : 'Archive accounts with linked entries instead.')
      },
    })
  }

  const isLiability = (a: Account) =>
    a.type === 'credit' || a.type === 'loan' || types.some((t) => t.id === a.type && t.nature === 'liability')
  const bankAccounts = visibleAccounts.filter((a) => a.type !== 'investment' && !isLiability(a))
  const investmentAccounts = visibleAccounts.filter((a) => a.type === 'investment')
  const liabilityAccounts = visibleAccounts.filter(isLiability)
  const sum = (group: Account[], debt = false) =>
    group
      .filter((a) => !a.excluded && !a.archived)
      .reduce((n, a) => n + convert(debt ? Math.max(0, -a.balance) : a.balance, a.currency), 0)
  const totalCash = sum(bankAccounts)
  const totalInvested = sum(investmentAccounts)
  const totalDebt = sum(liabilityAccounts, true)

  return (
    <div className="space-y-4 animate-fade-in">
      {missing.size > 0 && (
        <p
          role="alert"
          className="rounded-xl border border-border bg-card px-3.5 py-2.5 text-xs font-mono text-foreground"
        >
          Set rates for {[...missing].join(', ')} to include them in totals.
        </p>
      )}
      {errorMessage && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-xl border border-destructive/30 bg-destructive/10 px-3.5 py-2 text-xs font-mono text-destructive"
        >
          <span>{errorMessage}</span>
          <button
            type="button"
            onClick={() => setErrorMessage('')}
            aria-label="Dismiss error"
            className="min-h-11 min-w-11 -mr-2 inline-flex items-center justify-center rounded-lg hover:bg-destructive/15 transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}
      {/* Compact Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-1">
        <span className="font-mono text-xs font-bold text-muted-foreground uppercase tracking-wider">
          Accounts
        </span>
        <div className="flex flex-wrap items-center gap-2 ml-auto">
          <AccountLayoutSwitcher layout={layout} onChange={handleLayoutChange} />
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="min-h-11 inline-flex items-center gap-1.5 px-3.5 rounded-xl bg-primary text-primary-foreground font-mono text-xs font-semibold hover:opacity-90 shadow-xs cursor-pointer transition-opacity"
          >
            <PlusCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Add Account</span>
          </button>
        </div>
      </div>

      {/* Summary KPI row */}
      <div className="account-summary grid grid-cols-3 gap-1 md:gap-4">
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-center justify-between text-xs font-mono text-muted-foreground">
            <span>Liquid cash</span>
            <Landmark className="h-4 w-4 text-blue-500" />
          </div>
          <div className="mt-2 text-xl font-mono font-bold text-foreground tnum">
            {formatAmount(totalCash)}
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-center justify-between text-xs font-mono text-muted-foreground">
            <span>Investments</span>
            <TrendingUp className="h-4 w-4 text-purple-500" />
          </div>
          <div className="mt-2 text-xl font-mono font-bold text-foreground tnum">
            {formatAmount(totalInvested)}
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-center justify-between text-xs font-mono text-muted-foreground">
            <span>Liabilities</span>
            <CreditCard className="h-4 w-4 text-red-500" />
          </div>
          <div className="mt-2 text-xl font-mono font-bold text-[var(--color-destructive)] tnum">
            {formatAmount(totalDebt)}
          </div>
        </div>
      </div>

      {accounts.some((a) => a.archived) && (
        <button
          type="button"
          className="inline-flex items-center min-h-11 px-3 rounded-xl border border-border bg-card text-xs font-mono font-semibold text-primary hover:bg-muted/70 transition-colors cursor-pointer"
          onClick={() => setShowArchive(!showArchive)}
        >
          {showArchive ? 'Hide archived' : 'Show archived'} · {accounts.filter((a) => a.archived).length}
        </button>
      )}
      <AccountLayouts
        layout={layout}
        allAccounts={accounts}
        visibleAccounts={visibleAccounts}
        bankAccounts={bankAccounts}
        investmentAccounts={investmentAccounts}
        liabilityAccounts={liabilityAccounts}
        totalCash={totalCash}
        totalInvested={totalInvested}
        totalDebt={totalDebt}
        transactions={transactions}
        accountTypes={types}
        isLiability={isLiability}
        hasArchived={accounts.some((a) => a.archived)}
        showArchive={showArchive}
        onToggleShowArchive={() => setShowArchive((prev) => !prev)}
        onEdit={(acc) => setEditingAccount(acc)}
        onMove={(id, direction) => moveAccount.mutate({ id, direction })}
        onToggleArchive={handleToggleArchive}
        onDelete={(acc) => setDeletingAccount(acc)}
        onAdd={() => setModalOpen(true)}
      />

      {/* 4. Peer Debts Ledger: Lent & Borrowed Funds */}
      <CollapsibleSection
        id="accounts-peer-debts"
        title="Peer Debts & Loans (Lent / Borrowed)"
        subtitle="Track personal money lent to friends or borrowed from contacts"
        icon={<HandCoins className="h-4 w-4 text-emerald-500" />}
        badge={
          <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-muted text-foreground font-bold">
            {debts.filter((d) => !d.settled).length} active
          </span>
        }
        action={
          <button
            type="button"
            onClick={() => setDebtModalOpen(true)}
            className="inline-flex items-center gap-1 text-[11px] font-mono text-primary hover:underline cursor-pointer font-bold"
          >
            + Add Loan / Debt
          </button>
        }
        defaultOpen={true}
      >
        <div className="space-y-4 pt-1">
          {/* Peer Debt Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-3 rounded-lg border border-border bg-card">
              <span className="text-[10px] font-mono uppercase text-muted-foreground block">
                Owed to You (Lent)
              </span>
              <div className="mt-1 text-base font-mono font-bold text-emerald-500 tnum">
                +{formatAmount(totalLent)}
              </div>
            </div>

            <div className="p-3 rounded-lg border border-border bg-card">
              <span className="text-[10px] font-mono uppercase text-muted-foreground block">
                You Owe (Borrowed)
              </span>
              <div className="mt-1 text-base font-mono font-bold text-amber-500 tnum">
                {formatAmount(-totalBorrowed)}
              </div>
            </div>

            <div className="p-3 rounded-lg border border-border bg-card">
              <span className="text-[10px] font-mono uppercase text-muted-foreground block">
                Net Peer Position
              </span>
              <div
                className={`mt-1 text-base font-mono font-bold tnum ${totalLent >= totalBorrowed ? 'text-emerald-500' : 'text-amber-500'}`}
              >
                {totalLent >= totalBorrowed ? '+' : '-'}
                {formatAmount(Math.abs(totalLent - totalBorrowed))}
              </div>
            </div>
          </div>

          {/* Settlement feedback (stays visible even after last pending person is settled) */}
          {settleNotice && (
            <p role="status" className="text-xs font-mono text-emerald-500">
              {settleNotice}
            </p>
          )}

          {/* One-click settle all by person */}
          {pendingGroups.length > 0 && (
            <div className="rounded-xl border border-border bg-muted/20 p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-mono uppercase text-muted-foreground font-bold">
                  Settle by Person (One Click)
                </span>
              </div>
              <div className="space-y-2">
                {pendingGroups.map((group) => {
                  const options = accounts.filter(
                    (a) => !a.archived && a.currency === group.currency && !group.sourceIds.has(a.id),
                  )
                  const fallbackId = group.preferredRepaymentId || profile?.splitRepaymentAccountId || ''
                  const defaultId = options.some((a) => a.id === fallbackId) ? fallbackId : ''
                  const selectedId =
                    group.key in groupAccounts ? groupAccounts[group.key] : defaultId
                  const selectedAccount = options.find((a) => a.id === selectedId)
                  const net = (group.lentCents - group.borrowedCents) / 100
                  const hasBoth = group.lentCents > 0 && group.borrowedCents > 0

                  return (
                    <div
                      key={group.key}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card p-2.5"
                    >
                      <div className="min-w-0">
                        <div className="font-mono text-xs font-bold text-foreground">
                          {group.contactName}{' '}
                          <span className="font-normal text-muted-foreground">
                            · {group.count} pending
                          </span>
                        </div>
                        <div className="text-[11px] font-mono text-muted-foreground tnum">
                          {hasBoth ? (
                            <>
                              Lent {formatAmount(group.lentCents / 100, group.currency)} · Borrowed{' '}
                              {formatAmount(group.borrowedCents / 100, group.currency)}
                            </>
                          ) : net >= 0 ? (
                            <span className="text-emerald-500 font-semibold">
                              Owes you {formatAmount(net, group.currency)}
                            </span>
                          ) : (
                            <span className="text-amber-500 font-semibold">
                              You owe {formatAmount(Math.abs(net), group.currency)}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 ml-auto">
                        <select
                          aria-label={`Settlement account for ${group.contactName}`}
                          value={selectedId}
                          onChange={(e) =>
                            setGroupAccounts((prev) => ({ ...prev, [group.key]: e.target.value }))
                          }
                          className="h-8 rounded-md border border-input bg-background px-2 text-xs font-mono text-foreground"
                        >
                          <option value="">History only</option>
                          {options.map((a) => (
                            <option key={a.id} value={a.id}>
                              {a.name}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          disabled={settleAll.isPending}
                          onClick={() => {
                            setSettleNotice('')
                            settleAll.mutate(
                              {
                                contactName: group.contactName,
                                currency: group.currency,
                                accountId: selectedId || undefined,
                              },
                              {
                                onSuccess: (res) => {
                                  setSettleNotice(
                                    `Settled ${res.count} for ${group.contactName}` +
                                      (selectedAccount ? ` → ${selectedAccount.name}` : ' (history only)'),
                                  )
                                },
                              },
                            )
                          }}
                          className="h-8 px-3 rounded-md bg-primary text-primary-foreground font-mono text-xs font-semibold hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-50"
                        >
                          Settle All
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}

          {/* Debts List */}
          {debts.length === 0 ? (
            <div className="p-8 text-center text-xs font-mono text-muted-foreground border border-dashed border-border rounded-lg">
              No active lent or borrowed loans recorded. Click "+ Add Loan / Debt" to start tracking.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {debts.map((d) => {
                const isLent = d.type === 'lent'
                const pctRepaid =
                  d.amount > 0 ? Math.round(((d.amount - d.balanceRemaining) / d.amount) * 100) : 100

                return (
                  <div
                    key={d.id}
                    className={`rounded-xl border p-4 transition-all flex flex-col justify-between ${
                      d.settled
                        ? 'border-border/60 bg-muted/20 opacity-75'
                        : isLent
                          ? 'border-border bg-card hover:border-emerald-500/40'
                          : 'border-border bg-card hover:border-amber-500/40'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span
                            className={`text-[10px] font-mono px-1.5 py-0.2 rounded font-bold uppercase ${
                              isLent ? 'bg-emerald-500/15 text-emerald-500' : 'bg-amber-500/15 text-amber-500'
                            }`}
                          >
                            {isLent ? 'Lent' : 'Borrowed'}
                          </span>
                          <span className="font-mono text-sm font-bold text-foreground">{d.contactName}</span>
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={d.settled}
                            onClick={() => setPaymentDebt(d)}
                            className={`px-2 py-0.5 rounded text-[10px] font-mono transition-colors cursor-pointer border ${
                              d.settled
                                ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-500'
                                : 'border-border text-muted-foreground hover:text-foreground'
                            }`}
                            title="Record settlement"
                          >
                            {d.settled ? 'Settled ✓' : 'Settle'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingDebt(d)}
                            className="p-1 rounded text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
                            title="Delete debt entry"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Amounts */}
                      <div className="mt-3 flex items-baseline justify-between text-xs font-mono">
                        <span className="text-muted-foreground">Remaining:</span>
                        <span
                          className={`text-base font-bold tnum ${isLent ? 'text-emerald-500' : 'text-amber-500'}`}
                        >
                          {formatAmount(d.balanceRemaining, d.currency)}
                        </span>
                      </div>

                      {/* Progress bar */}
                      <div className="mt-1.5 w-full bg-muted rounded-full h-1.5 overflow-hidden">
                        <div
                          className={`h-full transition-all ${isLent ? 'bg-emerald-500' : 'bg-amber-500'}`}
                          style={{ width: `${pctRepaid}%` }}
                        />
                      </div>

                      <div className="mt-1 flex items-center justify-between text-[10px] font-mono text-muted-foreground">
                        <span>Original: {formatAmount(d.amount, d.currency)}</span>
                        <span>{pctRepaid}% cleared</span>
                      </div>

                      {d.notes && (
                        <p className="mt-2 text-[11px] text-muted-foreground font-mono">{d.notes}</p>
                      )}

                      {d.sourceAccountId && (
                        <p className="mt-1 text-[10px] text-teal-500 font-mono">
                          {accounts.find((a) => a.id === d.sourceAccountId)?.name || 'Pending Splits'}
                          {d.repaymentAccountId
                            ? ` → ${accounts.find((a) => a.id === d.repaymentAccountId)?.name || 'Default'}`
                            : ''}
                        </p>
                      )}

                      {/* Due date */}
                      {d.dueDate && (
                        <div className="mt-1.5 flex items-center gap-1 text-[10px] font-mono text-muted-foreground">
                          <Clock className="h-3 w-3 text-primary" />
                          <span>Due: {d.dueDate}</span>
                        </div>
                      )}

                      {/* Payments history */}
                      {d.payments && d.payments.length > 0 && (
                        <div className="mt-2 pt-2 border-t border-border/40 space-y-1 text-[10px] font-mono text-muted-foreground">
                          <span className="uppercase text-[9px] text-muted-foreground/80 block">
                            Payment History:
                          </span>
                          {d.payments.map((p) => (
                            <div key={p.id} className="flex items-center justify-between">
                              <span>
                                {p.date}
                                {p.note ? ` (${p.note})` : ''}
                              </span>
                              <span className="font-semibold text-foreground">
                                +{formatAmount(p.amount, d.currency)}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {!d.settled && (
                      <div className="mt-3 pt-2.5 border-t border-border/50 flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setPaymentDebt(d)}
                          className="px-2.5 py-1 rounded bg-primary text-primary-foreground font-mono text-xs font-semibold hover:opacity-90 transition-opacity cursor-pointer"
                        >
                          Record Payment
                        </button>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </CollapsibleSection>

      {/* Account Modal */}
      <AccountModal
        open={modalOpen || !!editingAccount}
        onClose={() => {
          setModalOpen(false)
          setEditingAccount(null)
        }}
        account={editingAccount}
      />

      {/* Confirm Delete Dialog */}
      <ConfirmModal
        open={!!deletingAccount}
        onClose={() => setDeletingAccount(null)}
        onConfirm={handleConfirmDelete}
        title={`Delete Account "${deletingAccount?.name}"?`}
        description="This will remove this account and all associated transactions. You can undo this action."
      />

      {/* Debt Modals */}
      <DebtModal
        open={debtModalOpen || !!editingDebt}
        onClose={() => {
          setDebtModalOpen(false)
          setEditingDebt(null)
        }}
        debt={editingDebt}
      />

      <RecordPaymentModal open={!!paymentDebt} onClose={() => setPaymentDebt(null)} debt={paymentDebt} />

      <ConfirmModal
        open={!!deletingDebt}
        onClose={() => setDeletingDebt(null)}
        onConfirm={handleConfirmDeleteDebt}
        title={`Delete Debt Entry for ${deletingDebt?.contactName}?`}
        description={`Are you sure you want to delete this debt entry (${formatAmount(deletingDebt?.amount || 0, deletingDebt?.currency)})? You can undo this action.`}
      />
    </div>
  )
}
