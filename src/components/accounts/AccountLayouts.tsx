import { useRef, useState } from 'react'
import {
  Archive,
  ArchiveRestore,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  CreditCard,
  Landmark,
  MoreHorizontal,
  Pencil,
  PlusCircle,
  Trash2,
  TrendingUp,
} from 'lucide-react'
import { usePrivacy } from '@/lib/privacy'
import type { Account, AccountTypeDefinition, Transaction } from '@/lib/types'
import { DynamicIcon } from '@/components/ui/dynamic-icon'
import { CollapsibleSection } from '@/components/ui/collapsible-section'
import { AccountTrend } from '@/components/dashboard/AccountTrend'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { ACCOUNT_LAYOUT_OPTIONS, type AccountLayout } from './accountLayout'

function getAccountColor(acc: Account, fallback = '#3B82F6'): string {
  return acc.color?.trim() || fallback
}

function getDefaultIcon(acc: Account, isLiability: boolean): string {
  if (acc.icon) return acc.icon
  if (acc.type === 'investment') return 'TrendingUp'
  if (isLiability) return 'CreditCard'
  return 'Landmark'
}

function getTypeLabel(acc: Account, types: AccountTypeDefinition[]): string {
  const def = types.find((t) => t.id === acc.type)
  if (def?.label) return def.label
  return acc.type ? acc.type.charAt(0).toUpperCase() + acc.type.slice(1) : 'Account'
}

function getBalanceLabel(acc: Account, isLiability: boolean): string {
  if (isLiability) return acc.balance > 0 ? 'Credit balance' : 'Balance due'
  if (acc.type === 'investment') return 'Portfolio value'
  return 'Balance'
}

function formatMaskedLast4(accountNumber: string | undefined, isMasked: boolean): string | null {
  const digits = accountNumber?.slice(-4)
  if (!digits) return null
  return isMasked ? '•••• ••••' : `•••• ${digits}`
}

interface AccountLayoutSwitcherProps {
  layout: AccountLayout
  onChange: (layout: AccountLayout) => void
}

export function AccountLayoutSwitcher({ layout, onChange }: AccountLayoutSwitcherProps) {
  const [open, setOpen] = useState(false)
  const Current = ACCOUNT_LAYOUT_OPTIONS.find((x) => x.id === layout)!.icon
  return (
    <>
      <button
        className="size-11 rounded-xl border bg-card grid place-items-center"
        type="button"
        aria-label="Account layout"
        title="Account layout"
        onClick={() => setOpen(true)}
      >
        <Current size={19} />
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Account layout</DialogTitle>
            <DialogDescription>Choose how your accounts appear.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-2">
            {ACCOUNT_LAYOUT_OPTIONS.map(({ id, icon: Icon }) => (
              <button
                type="button"
                key={id}
                onClick={() => {
                  onChange(id)
                  setOpen(false)
                }}
                aria-pressed={layout === id}
                className="flex rounded-xl items-center min-h-12 gap-3 px-4 border aria-pressed:bg-primary/15 aria-pressed:text-primary capitalize"
              >
                <Icon size={18} />
                {id}
              </button>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}

interface AccountActionContext {
  account: Account
  canMoveUp: boolean
  canMoveDown: boolean
  isHorizontal?: boolean
}

interface AccountActionsDialogProps {
  target: AccountActionContext | null
  onClose: () => void
  onEdit: (acc: Account) => void
  onMove: (id: string, direction: 'up' | 'down') => void
  onToggleArchive: (acc: Account) => void
  onDelete: (acc: Account) => void
  isLiability: boolean
  typeLabel: string
}

function AccountActionsDialog({
  target,
  onClose,
  onEdit,
  onMove,
  onToggleArchive,
  onDelete,
  isLiability,
  typeLabel,
}: AccountActionsDialogProps) {
  const { formatAmount } = usePrivacy()
  if (!target) return null
  const { account, canMoveUp, canMoveDown, isHorizontal } = target
  const color = getAccountColor(
    account,
    isLiability ? '#EF4444' : account.type === 'investment' ? '#8B5CF6' : '#3B82F6',
  )

  const runAndClose = (fn: () => void) => {
    fn()
    onClose()
  }

  return (
    <Dialog open={!!target} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-sm bg-card text-foreground border-border p-5 rounded-2xl">
        <DialogHeader className="text-left pr-8">
          <div className="flex items-center gap-3">
            <span
              className="h-11 w-11 rounded-xl flex items-center justify-center shrink-0 border"
              style={{
                backgroundColor: `color-mix(in srgb, ${color} 15%, transparent)`,
                borderColor: `color-mix(in srgb, ${color} 30%, transparent)`,
              }}
            >
              <DynamicIcon
                name={getDefaultIcon(account, isLiability)}
                className="h-5 w-5"
                style={{ color }}
                aria-hidden="true"
              />
            </span>
            <div className="min-w-0">
              <DialogTitle className="font-mono text-sm font-bold text-foreground truncate">
                {account.name}
              </DialogTitle>
              <DialogDescription className="text-xs font-mono text-muted-foreground mt-0.5 flex items-center gap-1.5 flex-wrap">
                <span>{typeLabel}</span>
                <span>·</span>
                <span
                  className={`tnum font-semibold ${isLiability ? 'text-[var(--color-destructive)]' : 'text-foreground'}`}
                >
                  {formatAmount(isLiability ? Math.abs(account.balance) : account.balance, account.currency)}
                </span>
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="grid gap-2 pt-2">
          <button
            type="button"
            onClick={() => runAndClose(() => onEdit(account))}
            className="min-h-11 w-full rounded-xl border border-border bg-background hover:bg-muted/70 px-3.5 flex items-center gap-3 text-sm font-medium text-foreground transition-colors cursor-pointer"
          >
            <Pencil className="h-4 w-4 text-primary shrink-0" aria-hidden="true" />
            <span>Edit account details</span>
          </button>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={!canMoveUp}
              onClick={() => {
                onMove(account.id, 'up')
                onClose()
              }}
              className="min-h-11 w-full rounded-xl border border-border bg-background hover:bg-muted/70 px-3 flex items-center justify-center gap-2 text-xs font-mono font-semibold text-foreground disabled:opacity-35 disabled:pointer-events-none transition-colors cursor-pointer"
            >
              {isHorizontal ? (
                <ChevronLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
              ) : (
                <ChevronUp className="h-4 w-4 shrink-0" aria-hidden="true" />
              )}
              <span>{isHorizontal ? 'Move left' : 'Move up'}</span>
            </button>
            <button
              type="button"
              disabled={!canMoveDown}
              onClick={() => {
                onMove(account.id, 'down')
                onClose()
              }}
              className="min-h-11 w-full rounded-xl border border-border bg-background hover:bg-muted/70 px-3 flex items-center justify-center gap-2 text-xs font-mono font-semibold text-foreground disabled:opacity-35 disabled:pointer-events-none transition-colors cursor-pointer"
            >
              {isHorizontal ? (
                <ChevronRight className="h-4 w-4 shrink-0" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-4 w-4 shrink-0" aria-hidden="true" />
              )}
              <span>{isHorizontal ? 'Move right' : 'Move down'}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => runAndClose(() => onToggleArchive(account))}
            className="min-h-11 w-full rounded-xl border border-border bg-background hover:bg-muted/70 px-3.5 flex items-center gap-3 text-sm font-medium text-foreground transition-colors cursor-pointer"
          >
            {account.archived ? (
              <>
                <ArchiveRestore className="h-4 w-4 text-primary shrink-0" aria-hidden="true" />
                <span>Restore from archive</span>
              </>
            ) : (
              <>
                <Archive className="h-4 w-4 text-muted-foreground shrink-0" aria-hidden="true" />
                <span>Archive account</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => runAndClose(() => onDelete(account))}
            className="min-h-11 w-full rounded-xl border border-destructive/30 bg-destructive/10 hover:bg-destructive/15 px-3.5 flex items-center gap-3 text-sm font-medium text-destructive transition-colors cursor-pointer"
          >
            <Trash2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Delete account</span>
          </button>
        </div>
      </DialogContent>
    </Dialog>
  )
}

function StatusBadges({ acc }: { acc: Account }) {
  if (!acc.archived && !acc.excluded) return null
  return (
    <span className="inline-flex items-center gap-1 flex-wrap">
      {acc.archived && (
        <span className="text-[10px] font-mono uppercase tracking-wide px-1.5 py-0.5 rounded bg-muted text-muted-foreground border border-border">
          Archived
        </span>
      )}
      {acc.excluded && (
        <span className="text-[10px] font-mono uppercase tracking-wide px-1.5 py-0.5 rounded bg-muted text-muted-foreground border border-border">
          Excluded
        </span>
      )}
    </span>
  )
}

interface AccountLayoutsProps {
  layout: AccountLayout
  allAccounts: Account[]
  visibleAccounts: Account[]
  bankAccounts: Account[]
  investmentAccounts: Account[]
  liabilityAccounts: Account[]
  totalCash: number
  totalInvested: number
  totalDebt: number
  transactions: Transaction[]
  accountTypes: AccountTypeDefinition[]
  isLiability: (acc: Account) => boolean
  hasArchived: boolean
  showArchive: boolean
  onToggleShowArchive: () => void
  onEdit: (acc: Account) => void
  onMove: (id: string, direction: 'up' | 'down') => void
  onToggleArchive: (acc: Account) => void
  onDelete: (acc: Account) => void
  onAdd: () => void
}

export function AccountLayouts({
  layout,
  allAccounts,
  visibleAccounts,
  bankAccounts,
  investmentAccounts,
  liabilityAccounts,
  totalCash,
  totalInvested,
  totalDebt,
  transactions,
  accountTypes,
  isLiability,
  hasArchived,
  showArchive,
  onToggleShowArchive,
  onEdit,
  onMove,
  onToggleArchive,
  onDelete,
  onAdd,
}: AccountLayoutsProps) {
  const { formatAmount, isMasked } = usePrivacy()
  const [actionTarget, setActionTarget] = useState<AccountActionContext | null>(null)
  const [activeStackedId, setActiveStackedId] = useState<string | null>(() => visibleAccounts[0]?.id ?? null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const resolvedActiveStackedId =
    activeStackedId && visibleAccounts.some((a) => a.id === activeStackedId)
      ? activeStackedId
      : (visibleAccounts[0]?.id ?? null)

  const getParentName = (acc: Account) =>
    acc.parentId ? allAccounts.find((a) => a.id === acc.parentId)?.name : undefined

  const scrollDeck = (dir: 'left' | 'right') => {
    const el = scrollRef.current
    if (!el) return
    el.scrollBy({ left: dir === 'left' ? -320 : 320, behavior: 'smooth' })
  }

  if (visibleAccounts.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-border bg-card/60 px-6 py-10 text-center space-y-4">
        <div className="h-12 w-12 rounded-2xl bg-primary/10 text-primary mx-auto flex items-center justify-center">
          <Landmark className="h-6 w-6" aria-hidden="true" />
        </div>
        <div className="space-y-1">
          <p className="font-mono text-sm font-bold text-foreground">No visible accounts</p>
          <p className="text-xs text-muted-foreground max-w-sm mx-auto">
            {hasArchived && !showArchive
              ? 'All of your accounts are currently archived. Show archived accounts or add a new one.'
              : 'Add a bank account, credit card, wallet, or investment brokerage to start tracking balances.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={onAdd}
            className="min-h-11 px-4 rounded-xl bg-primary text-primary-foreground font-mono text-xs font-semibold inline-flex items-center gap-1.5 hover:opacity-90 transition-opacity cursor-pointer"
          >
            <PlusCircle className="h-4 w-4" aria-hidden="true" />
            <span>Add Account</span>
          </button>
          {hasArchived && !showArchive && (
            <button
              type="button"
              onClick={onToggleShowArchive}
              className="min-h-11 px-4 rounded-xl border border-border bg-card text-foreground font-mono text-xs font-semibold hover:bg-muted/70 transition-colors cursor-pointer"
            >
              Show archived
            </button>
          )}
        </div>
      </div>
    )
  }

  const renderGroupedCard = (
    acc: Account,
    idx: number,
    listLength: number,
    fallbackColor: string,
    debtStyle = false,
  ) => {
    const color = getAccountColor(acc, fallbackColor)
    const parentName = getParentName(acc)
    const last4 = formatMaskedLast4(acc.accountNumber, isMasked)

    return (
      <article
        key={acc.id}
        className={`rounded-xl border border-border bg-card overflow-hidden flex flex-col justify-between hover:border-foreground/30 hover:shadow-sm transition-all shadow-2xs ${
          acc.archived ? 'opacity-75' : ''
        }`}
        style={{
          backgroundImage: `linear-gradient(135deg, color-mix(in srgb, ${color} 14%, transparent), transparent 62%)`,
        }}
      >
        <div
          className="h-1 w-full shrink-0"
          style={{ backgroundColor: color, opacity: acc.archived ? 0.45 : 0.85 }}
          aria-hidden="true"
        />

        <button
          type="button"
          onClick={() => onEdit(acc)}
          className="flex-1 text-left p-4 pb-3 flex flex-col justify-between w-full cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
          aria-label={`Edit ${acc.name}, ${getBalanceLabel(acc, debtStyle)} ${formatAmount(debtStyle ? Math.abs(acc.balance) : acc.balance, acc.currency)}`}
        >
          <div>
            <div className="flex items-start gap-3">
              <span
                className="h-10 w-10 rounded-xl flex items-center justify-center shrink-0 border"
                style={{
                  backgroundColor: `color-mix(in srgb, ${color} 16%, transparent)`,
                  borderColor: `color-mix(in srgb, ${color} 28%, transparent)`,
                }}
              >
                <DynamicIcon
                  name={getDefaultIcon(acc, debtStyle)}
                  className="h-4.5 w-4.5"
                  style={{ color }}
                  aria-hidden="true"
                />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="font-mono text-sm font-bold text-foreground truncate">{acc.name}</h3>
                  <StatusBadges acc={acc} />
                </div>
                {(acc.holderName || acc.bankName || last4) && (
                  <p className="text-xs text-muted-foreground mt-0.5 truncate">
                    {[acc.holderName, acc.bankName, last4].filter(Boolean).join(' · ')}
                  </p>
                )}
              </div>
            </div>

            <AccountTrend account={acc} transactions={transactions} />

            {parentName && <p className="text-muted-foreground text-xs mt-2">Under {parentName}</p>}
            {acc.notes && <p className="text-xs text-muted-foreground mt-1.5 line-clamp-2">{acc.notes}</p>}
          </div>

          <div className="mt-4 pt-3 border-t border-border/70 flex items-baseline justify-between gap-2">
            <span className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">
              {getBalanceLabel(acc, debtStyle)}
            </span>
            <span
              className={`font-mono text-base font-bold tnum ${
                debtStyle ? 'text-[var(--color-destructive)]' : 'text-foreground'
              }`}
            >
              {formatAmount(debtStyle ? Math.abs(acc.balance) : acc.balance, acc.currency)}
            </span>
          </div>
        </button>

        <div className="px-2 py-1 border-t border-border/50 bg-muted/20 flex items-center justify-between gap-1">
          <div className="flex items-center">
            <button
              type="button"
              disabled={idx <= 0}
              onClick={() => onMove(acc.id, 'up')}
              aria-label={`Move ${acc.name} up`}
              title="Move up"
              className="min-h-11 min-w-11 rounded-lg inline-flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted disabled:opacity-25 disabled:pointer-events-none transition-colors cursor-pointer"
            >
              <ChevronUp className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              disabled={idx >= listLength - 1}
              onClick={() => onMove(acc.id, 'down')}
              aria-label={`Move ${acc.name} down`}
              title="Move down"
              className="min-h-11 min-w-11 rounded-lg inline-flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted disabled:opacity-25 disabled:pointer-events-none transition-colors cursor-pointer"
            >
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="flex items-center">
            <button
              type="button"
              onClick={() => onToggleArchive(acc)}
              aria-label={acc.archived ? `Restore ${acc.name}` : `Archive ${acc.name}`}
              title={acc.archived ? 'Restore account' : 'Archive account'}
              className="min-h-11 min-w-11 rounded-lg inline-flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
            >
              {acc.archived ? (
                <ArchiveRestore className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Archive className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
            <button
              type="button"
              onClick={() => onDelete(acc)}
              aria-label={`Delete ${acc.name}`}
              title="Delete account"
              className="min-h-11 min-w-11 rounded-lg inline-flex items-center justify-center text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors cursor-pointer"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </article>
    )
  }

  return (
    <>
      {/* 1. GROUPED SECTIONS (Default) */}
      {layout === 'grouped' && (
        <div className="space-y-8">
          <CollapsibleSection
            id="accounts-banking"
            title="Banking & Liquid Cash"
            icon={<Landmark className="h-4 w-4 text-primary" />}
            badge={
              <span className="inline-flex items-center gap-1.5 text-[10px] bg-muted px-2 py-0.5 rounded-full font-mono text-muted-foreground">
                <span>{bankAccounts.length}</span>
                <span>·</span>
                <span className="text-foreground tnum">{formatAmount(totalCash)}</span>
              </span>
            }
          >
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {bankAccounts.map((acc, idx) =>
                renderGroupedCard(acc, idx, bankAccounts.length, '#3B82F6', false),
              )}
            </div>
          </CollapsibleSection>

          <CollapsibleSection
            id="accounts-investments"
            title="Brokerages & Investments"
            icon={<TrendingUp className="h-4 w-4 text-purple-500" />}
            badge={
              <span className="inline-flex items-center gap-1.5 text-[10px] bg-muted px-2 py-0.5 rounded-full font-mono text-muted-foreground">
                <span>{investmentAccounts.length}</span>
                <span>·</span>
                <span className="text-foreground tnum">{formatAmount(totalInvested)}</span>
              </span>
            }
          >
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {investmentAccounts.map((acc, idx) =>
                renderGroupedCard(acc, idx, investmentAccounts.length, '#8B5CF6', false),
              )}
            </div>
          </CollapsibleSection>

          <CollapsibleSection
            id="accounts-liabilities"
            title="Liabilities & Credit Cards"
            icon={<CreditCard className="h-4 w-4 text-red-500" />}
            badge={
              <span className="inline-flex items-center gap-1.5 text-[10px] bg-muted px-2 py-0.5 rounded-full font-mono text-muted-foreground">
                <span>{liabilityAccounts.length}</span>
                <span>·</span>
                <span className="text-[var(--color-destructive)] tnum">{formatAmount(totalDebt)}</span>
              </span>
            }
          >
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {liabilityAccounts.map((acc, idx) =>
                renderGroupedCard(acc, idx, liabilityAccounts.length, '#EF4444', true),
              )}
            </div>
          </CollapsibleSection>
        </div>
      )}

      {/* 2. HORIZONTAL SCROLL (Wallet Card Deck) */}
      {layout === 'horizontal' && (
        <section aria-label="Accounts horizontal deck" className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-mono text-xs font-bold uppercase tracking-wider text-foreground">
                Account Deck
              </h2>
              <p className="text-xs text-muted-foreground">
                Swipe horizontally across {visibleAccounts.length}{' '}
                {visibleAccounts.length === 1 ? 'account' : 'accounts'}
              </p>
            </div>
            <div className="hidden sm:flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => scrollDeck('left')}
                aria-label="Scroll accounts left"
                className="min-h-11 min-w-11 rounded-xl border border-border bg-card hover:bg-muted inline-flex items-center justify-center text-foreground transition-colors cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => scrollDeck('right')}
                aria-label="Scroll accounts right"
                className="min-h-11 min-w-11 rounded-xl border border-border bg-card hover:bg-muted inline-flex items-center justify-center text-foreground transition-colors cursor-pointer"
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div
            ref={scrollRef}
            className="flex gap-4 overflow-x-auto snap-x snap-mandatory pb-3 pt-1 px-0.5 scroll-smooth"
            style={{ scrollbarWidth: 'thin' }}
          >
            {visibleAccounts.map((acc, idx) => {
              const debtStyle = isLiability(acc)
              const color = getAccountColor(
                acc,
                debtStyle ? '#EF4444' : acc.type === 'investment' ? '#8B5CF6' : '#3B82F6',
              )
              const last4 = formatMaskedLast4(acc.accountNumber, isMasked)
              const typeLabel = getTypeLabel(acc, accountTypes)
              const parentName = getParentName(acc)

              return (
                <article
                  key={acc.id}
                  className={`relative w-[286px] sm:w-[320px] min-h-[208px] shrink-0 snap-start rounded-2xl border overflow-hidden flex flex-col justify-between bg-card shadow-sm hover:shadow-md transition-all ${
                    acc.archived ? 'opacity-75' : ''
                  }`}
                  style={{
                    borderColor: `color-mix(in srgb, ${color} 35%, var(--border))`,
                    backgroundImage: `radial-gradient(circle at 90% 10%, color-mix(in srgb, ${color} 28%, transparent), transparent 58%), linear-gradient(155deg, color-mix(in srgb, ${color} 14%, var(--card)), var(--card) 70%)`,
                  }}
                >
                  <button
                    type="button"
                    onClick={() => onEdit(acc)}
                    className="flex-1 w-full text-left p-5 pb-3 flex flex-col justify-between cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                    aria-label={`Edit ${acc.name}, ${getBalanceLabel(acc, debtStyle)} ${formatAmount(debtStyle ? Math.abs(acc.balance) : acc.balance, acc.currency)}`}
                  >
                    <div className="flex items-start justify-between gap-3 pr-10">
                      <span
                        className="h-11 w-11 rounded-2xl flex items-center justify-center shrink-0 border shadow-xs"
                        style={{
                          backgroundColor: `color-mix(in srgb, ${color} 20%, var(--card))`,
                          borderColor: `color-mix(in srgb, ${color} 40%, transparent)`,
                        }}
                      >
                        <DynamicIcon
                          name={getDefaultIcon(acc, debtStyle)}
                          className="h-5 w-5"
                          style={{ color }}
                          aria-hidden="true"
                        />
                      </span>
                      <span className="text-[10px] font-mono uppercase tracking-wider px-2 py-1 rounded-full border border-border/80 bg-background/60 text-muted-foreground">
                        {typeLabel}
                      </span>
                    </div>

                    <div className="mt-4 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="font-mono text-base font-bold text-foreground truncate">{acc.name}</h3>
                        <StatusBadges acc={acc} />
                      </div>
                      <p className="text-xs font-mono text-muted-foreground truncate">
                        {[last4, acc.bankName || acc.holderName, parentName ? `Under ${parentName}` : null]
                          .filter(Boolean)
                          .join(' · ') ||
                          acc.notes ||
                          acc.currency}
                      </p>
                    </div>

                    <div className="mt-5 flex items-end justify-between gap-2">
                      <div>
                        <span className="block text-[10px] font-mono uppercase tracking-wider text-muted-foreground">
                          {getBalanceLabel(acc, debtStyle)}
                        </span>
                        <span
                          className={`block font-mono text-xl font-bold tnum mt-0.5 ${
                            debtStyle ? 'text-[var(--color-destructive)]' : 'text-foreground'
                          }`}
                        >
                          {formatAmount(debtStyle ? Math.abs(acc.balance) : acc.balance, acc.currency)}
                        </span>
                      </div>
                      <span className="text-[10px] font-mono font-semibold text-muted-foreground bg-muted/60 px-1.5 py-0.5 rounded">
                        {acc.currency}
                      </span>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setActionTarget({
                        account: acc,
                        canMoveUp: idx > 0,
                        canMoveDown: idx < visibleAccounts.length - 1,
                        isHorizontal: true,
                      })
                    }
                    aria-label={`Actions for ${acc.name}`}
                    title="Account actions"
                    className="absolute top-2.5 right-2.5 min-h-11 min-w-11 rounded-xl inline-flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-background/60 transition-colors cursor-pointer"
                  >
                    <MoreHorizontal className="h-4.5 w-4.5" aria-hidden="true" />
                  </button>

                  <div className="px-2 py-1 border-t border-border/50 bg-background/35 flex items-center justify-between gap-1">
                    <div className="flex items-center">
                      <button
                        type="button"
                        disabled={idx <= 0}
                        onClick={() => onMove(acc.id, 'up')}
                        aria-label={`Move ${acc.name} left`}
                        title="Move left"
                        className="min-h-11 min-w-11 rounded-lg inline-flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted/70 disabled:opacity-25 disabled:pointer-events-none transition-colors cursor-pointer"
                      >
                        <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        disabled={idx >= visibleAccounts.length - 1}
                        onClick={() => onMove(acc.id, 'down')}
                        aria-label={`Move ${acc.name} right`}
                        title="Move right"
                        className="min-h-11 min-w-11 rounded-lg inline-flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted/70 disabled:opacity-25 disabled:pointer-events-none transition-colors cursor-pointer"
                      >
                        <ChevronRight className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                    <span className="text-[10px] font-mono text-muted-foreground tnum">
                      {idx + 1} / {visibleAccounts.length}
                    </span>
                    <button
                      type="button"
                      onClick={() => onDelete(acc)}
                      aria-label={`Delete ${acc.name}`}
                      title="Delete account"
                      className="min-h-11 min-w-11 rounded-lg inline-flex items-center justify-center text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </article>
              )
            })}

            <button
              type="button"
              onClick={onAdd}
              className="w-[220px] min-h-[208px] shrink-0 snap-start rounded-2xl border border-dashed border-border bg-card/40 hover:bg-card hover:border-primary/50 p-5 flex flex-col items-center justify-center gap-2.5 text-muted-foreground hover:text-primary transition-all cursor-pointer"
            >
              <span className="h-11 w-11 rounded-2xl bg-primary/10 text-primary flex items-center justify-center">
                <PlusCircle className="h-5 w-5" aria-hidden="true" />
              </span>
              <span className="font-mono text-xs font-bold">Add Account</span>
            </button>
          </div>
        </section>
      )}

      {/* 3. GRID TILES (Unified Bento Grid) */}
      {layout === 'grid' && (
        <section aria-label="Accounts grid" className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-mono text-xs font-bold uppercase tracking-wider text-foreground">
              All Accounts
            </h2>
            <span className="text-[11px] font-mono text-muted-foreground tnum">
              {visibleAccounts.length} {visibleAccounts.length === 1 ? 'account' : 'accounts'}
            </span>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4">
            {visibleAccounts.map((acc, idx) => {
              const debtStyle = isLiability(acc)
              const color = getAccountColor(
                acc,
                debtStyle ? '#EF4444' : acc.type === 'investment' ? '#8B5CF6' : '#3B82F6',
              )
              const typeLabel = getTypeLabel(acc, accountTypes)

              return (
                <article
                  key={acc.id}
                  className={`relative rounded-2xl border border-border bg-card overflow-hidden flex flex-col min-h-[168px] hover:border-foreground/30 hover:shadow-sm transition-all ${
                    acc.archived ? 'opacity-75' : ''
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onEdit(acc)}
                    className="flex-1 w-full text-left p-4 flex flex-col justify-between cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                    aria-label={`Edit ${acc.name}, ${getBalanceLabel(acc, debtStyle)} ${formatAmount(debtStyle ? Math.abs(acc.balance) : acc.balance, acc.currency)}`}
                  >
                    <div className="flex items-start justify-between pr-9">
                      <span
                        className="h-11 w-11 rounded-2xl flex items-center justify-center shrink-0 border"
                        style={{
                          backgroundColor: `color-mix(in srgb, ${color} 15%, transparent)`,
                          borderColor: `color-mix(in srgb, ${color} 28%, transparent)`,
                        }}
                      >
                        <DynamicIcon
                          name={getDefaultIcon(acc, debtStyle)}
                          className="h-5 w-5"
                          style={{ color }}
                          aria-hidden="true"
                        />
                      </span>
                    </div>

                    <div className="mt-3 space-y-1">
                      <h3 className="font-mono text-sm font-bold text-foreground line-clamp-2 leading-snug">
                        {acc.name}
                      </h3>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[10px] font-mono uppercase text-muted-foreground">
                          {typeLabel}
                        </span>
                        <StatusBadges acc={acc} />
                      </div>
                    </div>

                    <div className="mt-4 pt-2 border-t border-border/60">
                      <span className="block text-[10px] font-mono uppercase text-muted-foreground">
                        {getBalanceLabel(acc, debtStyle)}
                      </span>
                      <span
                        className={`block font-mono text-base sm:text-lg font-bold tnum mt-0.5 truncate ${
                          debtStyle ? 'text-[var(--color-destructive)]' : 'text-foreground'
                        }`}
                      >
                        {formatAmount(debtStyle ? Math.abs(acc.balance) : acc.balance, acc.currency)}
                      </span>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setActionTarget({
                        account: acc,
                        canMoveUp: idx > 0,
                        canMoveDown: idx < visibleAccounts.length - 1,
                      })
                    }
                    aria-label={`Actions for ${acc.name}`}
                    title="Account actions"
                    className="absolute top-1.5 right-1.5 min-h-11 min-w-11 rounded-xl inline-flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted/70 transition-colors cursor-pointer"
                  >
                    <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                  </button>

                  <div
                    className="h-1 w-full shrink-0"
                    style={{ backgroundColor: color, opacity: acc.archived ? 0.4 : 0.8 }}
                    aria-hidden="true"
                  />
                </article>
              )
            })}
          </div>
        </section>
      )}

      {/* 4. COMPACT LIST (Dense Ledger Rows) */}
      {layout === 'compact' && (
        <section aria-label="Accounts compact list" className="space-y-2.5">
          <div className="flex items-center justify-between gap-2 px-1">
            <h2 className="font-mono text-xs font-bold uppercase tracking-wider text-foreground">
              Accounts Ledger
            </h2>
            <span className="text-[11px] font-mono text-muted-foreground tnum">
              {visibleAccounts.length} rows
            </span>
          </div>

          <div className="rounded-2xl border border-border bg-card overflow-hidden divide-y divide-border shadow-2xs">
            {visibleAccounts.map((acc, idx) => {
              const debtStyle = isLiability(acc)
              const color = getAccountColor(
                acc,
                debtStyle ? '#EF4444' : acc.type === 'investment' ? '#8B5CF6' : '#3B82F6',
              )
              const typeLabel = getTypeLabel(acc, accountTypes)
              const parentName = getParentName(acc)
              const last4 = formatMaskedLast4(acc.accountNumber, isMasked)

              return (
                <div
                  key={acc.id}
                  className={`flex items-center gap-1 pr-1.5 hover:bg-muted/35 transition-colors ${
                    acc.archived ? 'opacity-70' : ''
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onEdit(acc)}
                    className="flex-1 min-w-0 min-h-[64px] flex items-center gap-3 pl-0 pr-2 py-2.5 text-left cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                    aria-label={`Edit ${acc.name}, ${getBalanceLabel(acc, debtStyle)} ${formatAmount(debtStyle ? Math.abs(acc.balance) : acc.balance, acc.currency)}`}
                  >
                    <span
                      className="self-stretch w-1 shrink-0 rounded-r"
                      style={{ backgroundColor: color, opacity: acc.archived ? 0.45 : 0.9 }}
                      aria-hidden="true"
                    />
                    <span
                      className="h-9 w-9 rounded-lg flex items-center justify-center shrink-0 border"
                      style={{
                        backgroundColor: `color-mix(in srgb, ${color} 14%, transparent)`,
                        borderColor: `color-mix(in srgb, ${color} 26%, transparent)`,
                      }}
                    >
                      <DynamicIcon
                        name={getDefaultIcon(acc, debtStyle)}
                        className="h-4 w-4"
                        style={{ color }}
                        aria-hidden="true"
                      />
                    </span>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-mono text-sm font-bold text-foreground truncate">
                          {acc.name}
                        </span>
                        <StatusBadges acc={acc} />
                      </div>
                      <p className="text-[11px] font-mono text-muted-foreground truncate mt-0.5">
                        {[
                          typeLabel,
                          acc.holderName || acc.bankName,
                          last4,
                          parentName ? `Under ${parentName}` : null,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    </div>

                    <div className="text-right shrink-0 pl-2">
                      <span
                        className={`block font-mono text-sm font-bold tnum ${
                          debtStyle ? 'text-[var(--color-destructive)]' : 'text-foreground'
                        }`}
                      >
                        {formatAmount(debtStyle ? Math.abs(acc.balance) : acc.balance, acc.currency)}
                      </span>
                      <span className="block text-[10px] font-mono uppercase text-muted-foreground">
                        {debtStyle ? (acc.balance > 0 ? 'credit' : 'due') : acc.currency}
                      </span>
                    </div>
                  </button>

                  <div className="flex items-center shrink-0">
                    <button
                      type="button"
                      disabled={idx <= 0}
                      onClick={() => onMove(acc.id, 'up')}
                      aria-label={`Move ${acc.name} up`}
                      title="Move up"
                      className="hidden sm:inline-flex min-h-11 min-w-11 rounded-lg items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted disabled:opacity-25 disabled:pointer-events-none transition-colors cursor-pointer"
                    >
                      <ChevronUp className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      disabled={idx >= visibleAccounts.length - 1}
                      onClick={() => onMove(acc.id, 'down')}
                      aria-label={`Move ${acc.name} down`}
                      title="Move down"
                      className="hidden sm:inline-flex min-h-11 min-w-11 rounded-lg items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted disabled:opacity-25 disabled:pointer-events-none transition-colors cursor-pointer"
                    >
                      <ChevronDown className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setActionTarget({
                          account: acc,
                          canMoveUp: idx > 0,
                          canMoveDown: idx < visibleAccounts.length - 1,
                        })
                      }
                      aria-label={`Actions for ${acc.name}`}
                      title="Account actions"
                      className="min-h-11 min-w-11 rounded-lg inline-flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
                    >
                      <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        </section>
      )}

      {/* 5. STACKED WALLET (Overlapping Physical Card Deck) */}
      {layout === 'stacked' && (
        <section aria-label="Accounts stacked wallet" className="space-y-3">
          <div className="max-w-2xl mx-auto flex items-center justify-between gap-2 px-1">
            <div>
              <h2 className="font-mono text-xs font-bold uppercase tracking-wider text-foreground">
                Wallet Stack
              </h2>
              <p className="text-xs text-muted-foreground">
                Tap a card to bring it forward, or edit the active card
              </p>
            </div>
            <span className="text-[11px] font-mono text-muted-foreground tnum">
              {visibleAccounts.length} cards
            </span>
          </div>

          <div className="max-w-2xl mx-auto pt-1 pb-2">
            {visibleAccounts.map((acc, idx) => {
              const debtStyle = isLiability(acc)
              const color = getAccountColor(
                acc,
                debtStyle ? '#EF4444' : acc.type === 'investment' ? '#8B5CF6' : '#3B82F6',
              )
              const typeLabel = getTypeLabel(acc, accountTypes)
              const parentName = getParentName(acc)
              const last4 = formatMaskedLast4(acc.accountNumber, isMasked)
              const isExpanded = resolvedActiveStackedId === acc.id

              return (
                <article
                  key={acc.id}
                  style={{
                    zIndex: isExpanded ? 30 : idx + 1,
                    borderColor: isExpanded
                      ? `color-mix(in srgb, ${color} 55%, var(--border))`
                      : `color-mix(in srgb, ${color} 28%, var(--border))`,
                    backgroundImage: `linear-gradient(145deg, color-mix(in srgb, ${color} ${isExpanded ? 20 : 14}%, var(--card)), var(--card) 72%)`,
                  }}
                  className={`relative rounded-2xl border bg-card transition-all duration-200 overflow-hidden ${
                    idx === 0 ? '' : '-mt-4'
                  } ${
                    isExpanded ? 'shadow-xl mb-5 ring-1 ring-primary/15' : 'shadow-md hover:-translate-y-1'
                  } ${acc.archived ? 'opacity-80' : ''}`}
                >
                  <div
                    className="h-1.5 w-full"
                    style={{ backgroundColor: color, opacity: acc.archived ? 0.45 : 0.9 }}
                    aria-hidden="true"
                  />

                  <button
                    type="button"
                    aria-expanded={isExpanded}
                    onClick={() => {
                      if (isExpanded) onEdit(acc)
                      else setActiveStackedId(acc.id)
                    }}
                    className="w-full text-left px-4 sm:px-5 pt-3.5 pb-6 flex items-center justify-between gap-3 cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className="h-10 w-10 rounded-xl flex items-center justify-center shrink-0 border"
                        style={{
                          backgroundColor: `color-mix(in srgb, ${color} 18%, var(--card))`,
                          borderColor: `color-mix(in srgb, ${color} 35%, transparent)`,
                        }}
                      >
                        <DynamicIcon
                          name={getDefaultIcon(acc, debtStyle)}
                          className="h-5 w-5"
                          style={{ color }}
                          aria-hidden="true"
                        />
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="font-mono text-sm sm:text-base font-bold text-foreground truncate">
                            {acc.name}
                          </h3>
                          <StatusBadges acc={acc} />
                        </div>
                        <p className="text-[11px] font-mono text-muted-foreground truncate mt-0.5">
                          {[typeLabel, last4, acc.bankName || acc.holderName].filter(Boolean).join(' · ')}
                        </p>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <span
                        className={`block font-mono text-base sm:text-lg font-bold tnum ${
                          debtStyle ? 'text-[var(--color-destructive)]' : 'text-foreground'
                        }`}
                      >
                        {formatAmount(debtStyle ? Math.abs(acc.balance) : acc.balance, acc.currency)}
                      </span>
                      <span className="block text-[10px] font-mono uppercase text-muted-foreground">
                        {isExpanded ? 'Tap to edit' : getBalanceLabel(acc, debtStyle)}
                      </span>
                    </div>
                  </button>

                  {isExpanded && (
                    <div className="px-4 sm:px-5 pb-4 -mt-3 space-y-3 border-t border-border/50 pt-3">
                      <AccountTrend account={acc} transactions={transactions} />

                      {(parentName || acc.notes) && (
                        <div className="text-xs text-muted-foreground space-y-1">
                          {parentName && <p>Under {parentName}</p>}
                          {acc.notes && <p>{acc.notes}</p>}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => onEdit(acc)}
                          className="min-h-11 px-4 rounded-xl bg-primary text-primary-foreground font-mono text-xs font-semibold inline-flex items-center gap-1.5 hover:opacity-90 transition-opacity cursor-pointer"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Edit</span>
                        </button>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={idx <= 0}
                            onClick={() => onMove(acc.id, 'up')}
                            aria-label={`Move ${acc.name} up`}
                            title="Move up"
                            className="min-h-11 min-w-11 rounded-xl border border-border bg-background/80 hover:bg-muted inline-flex items-center justify-center text-foreground disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer"
                          >
                            <ChevronUp className="h-4 w-4" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            disabled={idx >= visibleAccounts.length - 1}
                            onClick={() => onMove(acc.id, 'down')}
                            aria-label={`Move ${acc.name} down`}
                            title="Move down"
                            className="min-h-11 min-w-11 rounded-xl border border-border bg-background/80 hover:bg-muted inline-flex items-center justify-center text-foreground disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer"
                          >
                            <ChevronDown className="h-4 w-4" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onToggleArchive(acc)}
                            aria-label={acc.archived ? `Restore ${acc.name}` : `Archive ${acc.name}`}
                            title={acc.archived ? 'Restore account' : 'Archive account'}
                            className="min-h-11 min-w-11 rounded-xl border border-border bg-background/80 hover:bg-muted inline-flex items-center justify-center text-foreground transition-colors cursor-pointer"
                          >
                            {acc.archived ? (
                              <ArchiveRestore className="h-4 w-4" aria-hidden="true" />
                            ) : (
                              <Archive className="h-4 w-4" aria-hidden="true" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => onDelete(acc)}
                            aria-label={`Delete ${acc.name}`}
                            title="Delete account"
                            className="min-h-11 min-w-11 rounded-xl border border-destructive/30 bg-destructive/10 hover:bg-destructive/15 inline-flex items-center justify-center text-destructive transition-colors cursor-pointer"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </article>
              )
            })}
          </div>
        </section>
      )}

      <AccountActionsDialog
        target={actionTarget}
        onClose={() => setActionTarget(null)}
        onEdit={onEdit}
        onMove={onMove}
        onToggleArchive={onToggleArchive}
        onDelete={onDelete}
        isLiability={actionTarget ? isLiability(actionTarget.account) : false}
        typeLabel={actionTarget ? getTypeLabel(actionTarget.account, accountTypes) : 'Account'}
      />
    </>
  )
}
