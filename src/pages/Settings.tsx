import { useLocation } from 'react-router-dom'
import { Install } from '@/components/Install'
import { ExportData } from '@/components/ExportData'
import { HomePreferences } from '@/components/dashboard/HomePreferences'
import { browserOnly } from '@/lib/sync'
import { SyncPanel } from '@/lib/sync/SyncPanel'
import { MigrationPanel } from '@/components/MigrationPanel'
import { SafetyPanel } from '@/components/SafetyPanel'
import { downloadBackup, readBackup } from '@/lib/backup'
import { flushLedger } from '@/lib/sync'
import { useState, useEffect } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import {
  UploadCloud,
  Palette,
  Plus,
  Coins,
  User,
  Check,
  Users,
  Sliders,
  Shield,
  Database,
  Tags,
  Landmark,
  Eye,
  EyeOff,
  ChevronUp,
  ChevronDown,
  Split,
} from 'lucide-react'
import { FolioStore } from '@/lib/store'
import {
  useAccounts,
  useCategories,
  useAccountTypes,
  useMoveCategory,
  useUserProfile,
  useSaveUserProfile,
  useFamilyMembers,
} from '@/lib/queries'
import { useCurrency, SUPPORTED_CURRENCIES } from '@/lib/currency'
import { usePrivacy } from '@/lib/privacy'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ThemePicker } from '@/components/theme/ThemePicker'
import { CategoryModal } from '@/components/modals/CategoryModal'
import { DynamicIcon } from '@/components/ui/dynamic-icon'
import { CollapsibleSection } from '@/components/ui/collapsible-section'
import { AccountTypeModal } from '@/components/modals/AccountTypeModal'
import { FamilyMemberModal } from '@/components/modals/FamilyMemberModal'
import type { Category, AccountTypeDefinition, FamilyMember } from '@/lib/types'

export function Settings() {
  const qc = useQueryClient()
  const { data: accounts = [] } = useAccounts()
  const { data: allCategories = [] } = useCategories()
  const [expanded, setExpanded] = useState('')
  const route = useLocation()
  useEffect(() => {
    if (route.hash === '#sync') setExpanded('settings-protection')
    if (route.hash === '#export') setExpanded('settings-backups')
  }, [route])
  useEffect(() => {
    if (expanded)
      requestAnimationFrame(() => document.getElementById(expanded)?.scrollIntoView({ block: 'start' }))
  }, [expanded])
  const [showWallet, setShowWallet] = useState(false)
  const categories = allCategories.filter((c) => showWallet || !c.id.startsWith('wallet-category-'))
  const [categoryModalOpen, setCategoryModalOpen] = useState(false)
  const [editingCategory, setEditingCategory] = useState<Category | null>(null)
  const { data: accountTypes = [] } = useAccountTypes()
  const moveCategory = useMoveCategory()
  const [accountTypeModalOpen, setAccountTypeModalOpen] = useState(false)
  const [editingAccountType, setEditingAccountType] = useState<AccountTypeDefinition | null>(null)
  const { defaultCurrency, setDefaultCurrency, format } = useCurrency()
  const activeAccounts = accounts.filter((a) => !a.archived && a.currency === defaultCurrency)
  const { isMasked, togglePrivacy } = usePrivacy()
  const { data: profile } = useUserProfile()
  const saveProfile = useSaveUserProfile()
  const { data: familyMembers = [] } = useFamilyMembers()
  const [memberModalOpen, setMemberModalOpen] = useState(false)
  const [editingMember, setEditingMember] = useState<FamilyMember | null>(null)
  const [activeMemberId, setActiveMemberId] = useState<string>(() => FolioStore.getActiveMemberId())

  const [profileDraft, setProfileDraft] = useState<{
    name?: string
    email?: string
    role?: string
    avatarColor?: string
  }>({})
  const [profileSavedBadge, setProfileSavedBadge] = useState(false)

  const profileName = profileDraft.name ?? profile?.name ?? ''
  const profileEmail = profileDraft.email ?? profile?.email ?? ''
  const profileRole = profileDraft.role ?? profile?.role ?? ''
  const profileAvatarColor = profileDraft.avatarColor ?? profile?.avatarColor ?? '#8B5CF6'

  useEffect(() => {
    const handleMemberChange = (e: Event) => {
      const ce = e as CustomEvent<string>
      if (ce.detail) setActiveMemberId(ce.detail)
    }
    window.addEventListener('folio-member-change', handleMemberChange)
    return () => window.removeEventListener('folio-member-change', handleMemberChange)
  }, [])

  const handleSelectMember = (memberId: string) => {
    FolioStore.setActiveMemberId(memberId)
    setActiveMemberId(memberId)
    qc.invalidateQueries({ queryKey: ['accounts'] })
    qc.invalidateQueries({ queryKey: ['transactions'] })
    qc.invalidateQueries({ queryKey: ['net-worth'] })
    qc.invalidateQueries({ queryKey: ['debts'] })
    qc.invalidateQueries({ queryKey: ['portfolio-summary'] })
  }

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault()
    if (!profileName.trim()) return
    saveProfile.mutate(
      {
        name: profileName.trim(),
        email: profileEmail.trim(),
        role: profileRole.trim(),
        avatarColor: profileAvatarColor,
        currency: defaultCurrency,
      },
      {
        onSuccess: () => {
          setProfileDraft({})
          setProfileSavedBadge(true)
          setTimeout(() => setProfileSavedBadge(false), 2500)
        },
      },
    )
  }

  const handleCurrencyChange = (code: string) => {
    setDefaultCurrency(code)
    saveProfile.mutate({ currency: code })
  }

  async function handleRestoreJson(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      const data = await readBackup(file)
      if (
        !confirm(
          'Verified ' +
            data.transactions.length +
            ' entries and ' +
            data.accounts.length +
            ' accounts. Replace all profiles and records? A safety copy will be downloaded first.',
        )
      )
        return
      downloadBackup(FolioStore.exportFullBackup())
      FolioStore.restoreBackup(data)
      await flushLedger()
      location.reload()
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Could not restore this backup.')
    }
  }

  const activeMemberLabel =
    activeMemberId === 'all'
      ? 'All'
      : familyMembers.find((m) => m.id === activeMemberId)?.name.split(' ')[0] || 'All'

  return (
    <div className="max-w-3xl mx-auto space-y-2 sm:space-y-4 animate-fade-in">
      <div className="pb-1">
        <h1 className="text-xl sm:text-2xl font-mono font-bold tracking-tight text-foreground">Settings</h1>
        {browserOnly && <div className="my-3 text-sm space-y-2">
          <p>Records stay in this browser. Clearing site data removes them. Save a private ZIP under Export &amp; restore.</p>
          <a className="underline mr-4" href="https://stochasthetic.com/folio/">About Folio</a>
          <a className="underline" href="https://github.com/stochasthetic/folio">GitHub and self-hosting</a>
        </div>}
        <details className="text-sm">
          <summary className="cursor-pointer py-3">
            <span>Folio v{import.meta.env.FOLIO_VERSION}</span> · What's new
          </summary>
          <ul className="space-y-2 text-muted-foreground mb-3">
            <li>
              2.7 · Browser edition with local storage and manual backups.
            </li>
            <li>
              2.6 · Pending Splits account for accurate split-bill balances, configurable default repayment
              account, and one-click Settle All per person.
            </li>
            <li>
              2.5 · Smaller sync transfers, background retry where supported, Google Drive backup requests and chat-based transaction
              analysis.
            </li>
            <li>2.4 · Ask AI shortcut and device sync status.</li>
            <li>2.3 · CSV reports, A4 printing and budget details.</li>
          </ul>
          <Button
            variant="outline"
            onClick={async (e) => {
              const button = e.currentTarget
              button.disabled = true
              try {
                const registration = await navigator.serviceWorker?.getRegistration()
                if (!registration) throw new Error()
                await registration.update()
                const data = await fetch('/hub-manifest.json', { cache: 'no-store' }).then((r) => r.json())
                button.textContent =
                  data.version === import.meta.env.FOLIO_VERSION
                    ? 'Up to date'
                    : 'Server v' + data.version + ' · Reopen after sync'
              } catch {
                button.textContent = 'Unavailable · Retry'
              } finally {
                button.disabled = false
              }
            }}
          >
            Check for updates
          </Button>
        </details>
      </div>

      {/* Keep install anchor top-level so /settings#install always opens directly */}
      <Install />

      {/* Profile & Identity */}
      <CollapsibleSection
        id="settings-profile"
        expanded={expanded === 'settings-profile'}
        onExpand={setExpanded}
        title="Profile & Identity"
        subtitle="Name, email, role, and avatar color"
        icon={<User className="h-4 w-4 text-primary" aria-hidden="true" />}
        badge={
          <span className="text-[10px] font-mono bg-muted px-2 py-0.5 rounded-full text-foreground truncate max-w-28">
            {profile?.name || 'Owner'}
          </span>
        }
        defaultOpen={false}
        className="scroll-mt-20 rounded-2xl border border-border bg-card p-3 sm:p-5"
      >
        <form onSubmit={handleSaveProfile} className="space-y-4 pt-2">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <Label htmlFor="set-prof-name" className="text-xs font-mono text-muted-foreground uppercase">
                Full Name / Alias
              </Label>
              <Input
                id="set-prof-name"
                required
                value={profileName}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                  setProfileDraft((prev) => ({ ...prev, name: e.target.value }))
                }
                className="mt-1 text-sm min-h-11"
                placeholder="Your name"
              />
            </div>

            <div>
              <Label htmlFor="set-prof-email" className="text-xs font-mono text-muted-foreground uppercase">
                Email Address
              </Label>
              <Input
                id="set-prof-email"
                type="email"
                value={profileEmail}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                  setProfileDraft((prev) => ({ ...prev, email: e.target.value }))
                }
                className="mt-1 text-sm min-h-11"
                placeholder="Optional email"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <Label htmlFor="set-prof-role" className="text-xs font-mono text-muted-foreground uppercase">
                Role / Title
              </Label>
              <Input
                id="set-prof-role"
                value={profileRole}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                  setProfileDraft((prev) => ({ ...prev, role: e.target.value }))
                }
                className="mt-1 text-sm min-h-11"
                placeholder="e.g. Owner & Admin"
              />
            </div>

            <div>
              <Label className="text-xs font-mono text-muted-foreground uppercase block mb-1.5">
                Avatar Accent Color
              </Label>
              <div className="flex flex-wrap items-center gap-2">
                {['#8B5CF6', '#3B82F6', '#10B981', '#F59E0B', '#EC4899', '#06B6D4', '#EF4444', '#6366F1'].map(
                  (col) => (
                    <button
                      key={col}
                      type="button"
                      onClick={() => setProfileDraft((prev) => ({ ...prev, avatarColor: col }))}
                      aria-label={`Select color ${col}`}
                      aria-pressed={profileAvatarColor === col}
                      className="min-h-11 min-w-11 rounded-full flex items-center justify-center transition-transform hover:scale-105 cursor-pointer border border-border"
                      style={{ backgroundColor: col }}
                      title={col}
                    >
                      {profileAvatarColor === col && (
                        <Check className="h-4 w-4 text-white" aria-hidden="true" />
                      )}
                    </button>
                  ),
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border/50">
            <span className="text-xs font-mono text-muted-foreground">Shown in your profile menu.</span>
            <div className="flex items-center gap-2">
              {profileSavedBadge && (
                <span className="text-xs font-mono text-emerald-500 font-semibold flex items-center gap-1">
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  Saved
                </span>
              )}
              <Button type="submit" className="font-mono text-xs min-h-11 px-4">
                Save Profile
              </Button>
            </div>
          </div>
        </form>
      </CollapsibleSection>

      {/* Family Members & Sub-Ledgers (includes Active Sub-Ledger switcher moved from UserNav) */}
      <CollapsibleSection
        id="settings-family"
        expanded={expanded === 'settings-family'}
        onExpand={setExpanded}
        title="Family & profiles"
        subtitle="Switch active sub-ledger or manage family profiles"
        icon={<Users className="h-4 w-4 text-purple-500" aria-hidden="true" />}
        badge={
          <span className="text-[10px] font-mono font-bold bg-muted px-2 py-0.5 rounded-full text-foreground">
            {activeMemberLabel} · {familyMembers.length}
          </span>
        }
        action={
          <button
            type="button"
            onClick={() => {
              setEditingMember(null)
              setMemberModalOpen(true)
            }}
            className="min-h-11 px-2.5 rounded-lg text-xs font-mono text-primary font-bold hover:bg-primary/10 transition-colors cursor-pointer"
          >
            + Add
          </button>
        }
        defaultOpen={false}
        className="scroll-mt-20 rounded-2xl border border-border bg-card p-3 sm:p-5"
      >
        <div className="space-y-4 pt-2">
          <div className="space-y-2">
            <Label className="text-xs font-mono text-muted-foreground uppercase block">
              Active Sub-Ledger
            </Label>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => handleSelectMember('all')}
                aria-pressed={activeMemberId === 'all'}
                className={`min-h-11 px-3.5 rounded-xl text-xs font-mono transition-colors cursor-pointer border ${
                  activeMemberId === 'all'
                    ? 'bg-primary text-primary-foreground border-primary font-bold shadow-xs'
                    : 'bg-muted/50 text-muted-foreground hover:text-foreground border-border'
                }`}
              >
                All (Consolidated)
              </button>
              {familyMembers.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => handleSelectMember(m.id)}
                  aria-pressed={activeMemberId === m.id}
                  className={`min-h-11 flex items-center gap-2 px-3.5 rounded-xl text-xs font-mono transition-colors cursor-pointer border ${
                    activeMemberId === m.id
                      ? 'bg-primary text-primary-foreground border-primary font-bold shadow-xs'
                      : 'bg-muted/50 text-muted-foreground hover:text-foreground border-border'
                  }`}
                >
                  <span
                    className="h-2.5 w-2.5 rounded-full shrink-0 border border-black/15"
                    style={{ backgroundColor: m.avatarColor }}
                    aria-hidden="true"
                  />
                  <span>{m.name}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-border/50">
            {familyMembers.map((m) => (
              <div
                key={m.id}
                className="p-3 rounded-xl border border-border bg-muted/30 flex items-center justify-between gap-2"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className="h-9 w-9 rounded-full flex items-center justify-center font-mono font-bold text-xs text-white shrink-0"
                    style={{ backgroundColor: m.avatarColor }}
                  >
                    {m.name.slice(0, 2).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <div className="font-mono text-xs font-bold text-foreground truncate">{m.name}</div>
                    <div className="text-[10px] font-mono text-muted-foreground capitalize">
                      {m.relationship} {m.isDefault ? '• Primary' : ''}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setEditingMember(m)
                    setMemberModalOpen(true)
                  }}
                  className="min-h-11 min-w-11 px-3 rounded-lg text-xs font-mono text-primary hover:bg-primary/10 transition-colors cursor-pointer shrink-0"
                >
                  Edit
                </button>
              </div>
            ))}
          </div>

          <p className="text-[11px] text-muted-foreground font-mono">
            Switching the active sub-ledger isolates net worth, accounts, and cashflow for that person.
          </p>
        </div>
      </CollapsibleSection>

      {/* Currency & Privacy (includes Privacy Mode toggle moved from UserNav) */}
      <CollapsibleSection
        id="settings-currency"
        expanded={expanded === 'settings-currency'}
        onExpand={setExpanded}
        title="Currency & Privacy"
        subtitle="Base currency formatting and masked balance mode"
        icon={<Coins className="h-4 w-4 text-amber-500" aria-hidden="true" />}
        defaultOpen={false}
        badge={
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-primary/10 text-primary border border-primary/20">
            {defaultCurrency}
            {isMasked ? ' · Masked' : ''}
          </span>
        }
        className="scroll-mt-20 rounded-2xl border border-border bg-card p-3 sm:p-5"
      >
        <div className="space-y-4 pt-2">
          {/* Privacy Mode Toggle */}
          <button
            type="button"
            onClick={togglePrivacy}
            aria-pressed={isMasked}
            className={`min-h-11 w-full p-3.5 rounded-xl border flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
              isMasked
                ? 'border-primary/40 bg-primary/5 text-foreground'
                : 'border-border bg-muted/20 text-foreground hover:bg-muted/40'
            }`}
          >
            <div className="flex items-center gap-3 min-w-0">
              {isMasked ? (
                <EyeOff className="h-4 w-4 text-primary shrink-0" aria-hidden="true" />
              ) : (
                <Eye className="h-4 w-4 text-muted-foreground shrink-0" aria-hidden="true" />
              )}
              <div className="min-w-0">
                <div className="font-mono text-xs font-bold">Privacy Mode</div>
                <div className="text-[11px] text-muted-foreground">
                  Mask balances and amounts across Folio
                </div>
              </div>
            </div>
            <span
              className={`text-[10px] font-mono px-2 py-1 rounded-md font-bold shrink-0 ${
                isMasked ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'
              }`}
            >
              {isMasked ? 'Masked' : 'Visible'}
            </span>
          </button>

          {/* Popular Base Currencies */}
          <div>
            <Label className="text-xs font-mono text-muted-foreground uppercase block mb-2">
              Popular Base Currencies
            </Label>
            <div className="flex flex-wrap gap-2">
              {['USD', 'EUR', 'GBP', 'INR', 'JPY', 'CAD', 'AUD', 'CHF'].map((code) => {
                const isSelected = defaultCurrency === code
                const curr = SUPPORTED_CURRENCIES.find((c) => c.code === code)
                return (
                  <button
                    key={code}
                    type="button"
                    onClick={() => handleCurrencyChange(code)}
                    aria-pressed={isSelected}
                    className={`min-h-11 flex items-center gap-1.5 px-3 rounded-xl font-mono text-xs transition-all cursor-pointer border ${
                      isSelected
                        ? 'bg-primary text-primary-foreground border-primary font-bold shadow-xs'
                        : 'bg-muted/50 hover:bg-muted text-foreground border-border'
                    }`}
                  >
                    <span>{code}</span>
                    <span className="opacity-75">{curr?.symbol}</span>
                    {isSelected && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                  </button>
                )
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
            <div>
              <Label
                htmlFor="base-currency-select"
                className="text-xs font-mono text-muted-foreground uppercase"
              >
                All Supported Currencies
              </Label>
              <select
                id="base-currency-select"
                value={defaultCurrency}
                onChange={(e) => handleCurrencyChange(e.target.value)}
                className="mt-1.5 w-full min-h-11 rounded-xl border border-input bg-background px-3 text-sm text-foreground font-mono focus:outline-hidden focus:ring-2 focus:ring-ring cursor-pointer"
              >
                {SUPPORTED_CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} — {c.name} ({c.symbol})
                  </option>
                ))}
              </select>
            </div>

            <div className="p-3 rounded-xl border border-border bg-muted/30">
              <span className="text-[10px] font-mono uppercase text-muted-foreground block mb-1">
                Format Preview ({defaultCurrency})
              </span>
              <div className="flex items-center justify-between text-xs font-mono gap-2">
                <span className="text-emerald-500 font-bold tnum">{format(123456.78)}</span>
                <span className="text-red-500 font-bold tnum">{format(-2100)}</span>
                <span className="text-muted-foreground">••••••</span>
              </div>
            </div>
          </div>

          <p className="text-[11px] text-muted-foreground font-mono border-t border-border/50 pt-2.5">
            Accounts and summaries use this base currency by default. Individual transactions can override it.
          </p>
        </div>
      </CollapsibleSection>

      {/* Split & Settlement Defaults */}
      <CollapsibleSection
        id="settings-splits"
        expanded={expanded === 'settings-splits'}
        onExpand={setExpanded}
        title="Split & Settlement Defaults"
        subtitle="Pending Splits account and default repayment destination"
        icon={<Split className="h-4 w-4 text-teal-500" aria-hidden="true" />}
        defaultOpen={false}
        badge={
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-muted text-foreground">
            {activeAccounts.find((a) => a.id === profile?.splitRepaymentAccountId)?.name || 'Ask each time'}
          </span>
        }
        className="scroll-mt-20 rounded-2xl border border-border bg-card p-3 sm:p-5"
      >
        <div className="space-y-4 pt-2">
          <p className="text-xs text-muted-foreground font-mono">
            When you split a bill, your share records as the expense, friends&apos; shares transfer to your
            Pending Splits account, and settling transfers repayments to your default account.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <Label
                htmlFor="split-pending-account"
                className="text-xs font-mono text-muted-foreground uppercase"
              >
                Pending Splits Account
              </Label>
              <select
                id="split-pending-account"
                value={profile?.splitPendingAccountId || ''}
                onChange={(e) => saveProfile.mutate({ splitPendingAccountId: e.target.value || undefined })}
                className="mt-1.5 w-full min-h-11 rounded-xl border border-input bg-background px-3 text-sm text-foreground font-mono focus:outline-hidden focus:ring-2 focus:ring-ring cursor-pointer"
              >
                <option value="">Auto-create &ldquo;Pending Splits&rdquo;</option>
                {activeAccounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({format(a.balance, a.currency)})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <Label
                htmlFor="split-repayment-account"
                className="text-xs font-mono text-muted-foreground uppercase"
              >
                Default Repayment Account
              </Label>
              <select
                id="split-repayment-account"
                value={profile?.splitRepaymentAccountId || ''}
                onChange={(e) => saveProfile.mutate({ splitRepaymentAccountId: e.target.value || undefined })}
                className="mt-1.5 w-full min-h-11 rounded-xl border border-input bg-background px-3 text-sm text-foreground font-mono focus:outline-hidden focus:ring-2 focus:ring-ring cursor-pointer"
              >
                <option value="">Ask each time (none)</option>
                {activeAccounts
                  .filter((a) => a.id !== profile?.splitPendingAccountId)
                  .map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({format(a.balance, a.currency)})
                    </option>
                  ))}
              </select>
            </div>
          </div>

          {!profile?.splitPendingAccountId && (
            <Button
              type="button"
              variant="outline"
              className="font-mono text-xs min-h-10"
              onClick={() => {
                const acc = FolioStore.ensurePendingSplitsAccount(defaultCurrency)
                saveProfile.mutate({ splitPendingAccountId: acc.id })
                qc.invalidateQueries({ queryKey: ['accounts'] })
              }}
            >
              Create &ldquo;Pending Splits&rdquo; account now
            </Button>
          )}
        </div>
      </CollapsibleSection>

      {/* Appearance & Themes */}
      <CollapsibleSection
        id="settings-themes"
        expanded={expanded === 'settings-themes'}
        onExpand={setExpanded}
        title="Appearance & themes"
        subtitle="Obsidian, dark, OLED, light, and warm cream palettes"
        icon={<Palette className="h-4 w-4 text-purple-500" aria-hidden="true" />}
        defaultOpen={false}
        className="scroll-mt-20 rounded-2xl border border-border bg-card p-3 sm:p-5"
      >
        <div className="pt-2">
          <ThemePicker />
        </div>
      </CollapsibleSection>

      {/* Home layout */}
      <CollapsibleSection
        id="settings-widgets"
        expanded={expanded === 'settings-widgets'}
        onExpand={setExpanded}
        title="Home layout"
        subtitle="Customize cards, charts, and layout on your home screen"
        icon={<Sliders className="h-4 w-4 text-primary" aria-hidden="true" />}
        defaultOpen={false}
        className="scroll-mt-20 rounded-2xl border border-border bg-card p-3 sm:p-5"
      >
        <div className="pt-2">
          <HomePreferences />
        </div>
      </CollapsibleSection>

      {/* Categories & Icons */}
      <CollapsibleSection
        id="settings-categories"
        expanded={expanded === 'settings-categories'}
        onExpand={setExpanded}
        title="Categories & Icons"
        subtitle="Edit colors, icons, flow types, and order"
        icon={<Tags className="h-4 w-4 text-primary" aria-hidden="true" />}
        badge={
          <span className="text-[10px] bg-muted px-2 py-0.5 rounded-full font-mono text-muted-foreground">
            {categories.length}
          </span>
        }
        defaultOpen={false}
        action={
          <Button
            type="button"
            onClick={() => setCategoryModalOpen(true)}
            variant="outline"
            className="text-xs font-mono min-h-11 gap-1.5"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Add</span>
          </Button>
        }
        className="scroll-mt-20 rounded-2xl border border-border bg-card p-3 sm:p-5"
      >
        <div className="space-y-2.5 pt-2">
          {(allCategories.length > categories.length || showWallet) && (
            <button
              type="button"
              className="w-full min-h-11 px-3 rounded-xl border border-border bg-muted/20 text-left text-primary text-xs font-mono font-semibold hover:bg-muted/40 transition-colors cursor-pointer"
              onClick={() => setShowWallet(!showWallet)}
            >
              {showWallet ? 'Hide' : 'Show'} Wallet history categories
            </button>
          )}
          <div className="flex flex-wrap gap-2">
            {categories.map((c, idx) => (
              <div
                key={c.id}
                className="inline-flex items-center rounded-xl border bg-muted/20 hover:border-foreground/30 transition-colors shadow-2xs overflow-hidden"
                style={{ borderColor: `${c.color}40` }}
              >
                <button
                  type="button"
                  onClick={() => setEditingCategory(c)}
                  className="min-h-11 inline-flex items-center gap-2 px-3 text-xs font-medium hover:opacity-80 transition-all cursor-pointer"
                  style={{ color: c.color }}
                  title="Click to edit category color & icon"
                >
                  <DynamicIcon name={c.icon || 'Tag'} className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{c.name}</span>
                </button>
                <button
                  type="button"
                  disabled={idx <= 0}
                  onClick={() => moveCategory.mutate({ id: c.id, direction: 'up' })}
                  aria-label={`Move ${c.name} up`}
                  className="min-h-11 min-w-11 inline-flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted/60 disabled:opacity-25 disabled:pointer-events-none transition-colors cursor-pointer"
                >
                  <ChevronUp className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  disabled={idx >= categories.length - 1}
                  onClick={() => moveCategory.mutate({ id: c.id, direction: 'down' })}
                  aria-label={`Move ${c.name} down`}
                  className="min-h-11 min-w-11 inline-flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted/60 disabled:opacity-25 disabled:pointer-events-none transition-colors cursor-pointer"
                >
                  <ChevronDown className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        </div>
      </CollapsibleSection>

      {/* Custom Account Types */}
      <CollapsibleSection
        id="settings-account-types"
        expanded={expanded === 'settings-account-types'}
        onExpand={setExpanded}
        title="Custom Account Types"
        subtitle="Asset and liability classifications and icons"
        icon={<Landmark className="h-4 w-4 text-primary" aria-hidden="true" />}
        badge={
          <span className="text-[10px] bg-muted px-2 py-0.5 rounded-full font-mono text-muted-foreground">
            {accountTypes.length}
          </span>
        }
        defaultOpen={false}
        action={
          <Button
            type="button"
            onClick={() => {
              setEditingAccountType(null)
              setAccountTypeModalOpen(true)
            }}
            variant="outline"
            className="text-xs font-mono min-h-11 gap-1.5"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Add</span>
          </Button>
        }
        className="scroll-mt-20 rounded-2xl border border-border bg-card p-3 sm:p-5"
      >
        <div className="flex flex-wrap gap-2 pt-2">
          {accountTypes.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setEditingAccountType(t)
                setAccountTypeModalOpen(true)
              }}
              className="min-h-11 inline-flex items-center gap-2 px-3.5 rounded-xl text-xs font-medium border bg-muted/30 hover:bg-muted/60 transition-all cursor-pointer shadow-2xs"
              style={{ borderColor: t.color ? `${t.color}40` : undefined }}
              title="Click to edit account type"
            >
              <DynamicIcon
                name={t.icon || 'Landmark'}
                className="h-3.5 w-3.5 shrink-0"
                style={{ color: t.color }}
                aria-hidden="true"
              />
              <span className="font-semibold text-foreground">{t.label}</span>
              <span
                className={`text-[10px] uppercase font-mono px-1.5 py-0.5 rounded ${
                  t.nature === 'liability'
                    ? 'bg-rose-500/15 text-rose-400'
                    : 'bg-emerald-500/15 text-emerald-400'
                }`}
              >
                {t.nature}
              </span>
            </button>
          ))}
        </div>
      </CollapsibleSection>

      {/* Sync, Protection & Migration */}
      <CollapsibleSection
        id="settings-protection"
        expanded={expanded === 'settings-protection'}
        onExpand={setExpanded}
        title={browserOnly ? 'Security & preferences' : 'Sync & security'}
        subtitle={browserOnly ? 'App lock, language, rates, and history' : 'Device pairing, app lock, language, rates, and history'}
        icon={<Shield className="h-4 w-4 text-emerald-500" aria-hidden="true" />}
        defaultOpen={false}
        className="scroll-mt-20 rounded-2xl border border-border bg-card p-3 sm:p-5"
      >
        <div className="space-y-4 pt-2">
          {!browserOnly && <SyncPanel />}
          <SafetyPanel />
          <MigrationPanel />
        </div>
      </CollapsibleSection>

      {/* Export, Restore & Backups */}
      <CollapsibleSection
        id="settings-backups"
        expanded={expanded === 'settings-backups'}
        onExpand={setExpanded}
        title="Export & restore"
        subtitle="Export records or restore from a snapshot"
        icon={<Database className="h-4 w-4 text-primary" aria-hidden="true" />}
        defaultOpen={false}
        className="scroll-mt-20 rounded-2xl border border-border bg-card p-3 sm:p-5"
      >
        <div className="space-y-3 pt-2">
          <ExportData />

          <div className="rounded-xl border border-border bg-background p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <UploadCloud className="h-4 w-4 text-purple-500 shrink-0" aria-hidden="true" />
                <h3 className="font-mono text-xs font-bold text-foreground">Restore Snapshot</h3>
              </div>
              <p className="text-[11px] text-muted-foreground mt-1">
                Import a saved <code className="font-mono">Folio JSON or ZIP</code> file. A safety copy
                downloads first.
              </p>
            </div>
            <label className="min-h-11 shrink-0 inline-flex items-center justify-center gap-2 px-4 rounded-xl border border-input bg-card hover:bg-muted font-mono text-xs text-foreground font-medium cursor-pointer transition-colors">
              <UploadCloud className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Restore File</span>
              <input
                type="file"
                accept=".json,.zip,.txt,application/json,application/zip,text/plain"
                className="hidden"
                onChange={handleRestoreJson}
              />
            </label>
          </div>
        </div>
      </CollapsibleSection>

      {/* Modals */}
      <CategoryModal
        open={categoryModalOpen || !!editingCategory}
        onClose={() => {
          setCategoryModalOpen(false)
          setEditingCategory(null)
        }}
        category={editingCategory}
      />

      <AccountTypeModal
        open={accountTypeModalOpen || !!editingAccountType}
        onClose={() => {
          setAccountTypeModalOpen(false)
          setEditingAccountType(null)
        }}
        typeDef={editingAccountType}
      />

      <FamilyMemberModal
        open={memberModalOpen}
        onClose={() => {
          setMemberModalOpen(false)
          setEditingMember(null)
        }}
        member={editingMember}
      />
    </div>
  )
}
