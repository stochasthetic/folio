import { FolioMark } from './FolioMark'
import { AskAI } from '@/components/AskAI'
import { HomeControls } from '@/components/dashboard/HomePreferences'
import { useState, useEffect, useLayoutEffect } from 'react'
import { Outlet, useLocation, useNavigationType } from 'react-router-dom'
import { Sidebar } from './Sidebar'
import { MobileNav } from './MobileNav'
import { TransactionModal } from '../modals/TransactionModal'
import { Palette, Eye, EyeOff, Search } from 'lucide-react'
import { CommandPalette } from '../modals/CommandPalette'
import { FamilyMemberModal } from '../modals/FamilyMemberModal'
import { UserNav } from './UserNav'
import { useTheme, THEMES } from '@/lib/theme'
import { usePrivacy } from '@/lib/privacy'
import { useFamilyMembers } from '@/lib/queries'
import { useQueryClient } from '@tanstack/react-query'
import { FolioStore } from '@/lib/store'

export function Shell() {
  const route = useLocation()
  const navigation = useNavigationType()
  useLayoutEffect(() => {
    if (navigation !== 'POP' && !route.hash) window.scrollTo({ top: 0, behavior: 'instant' })
  }, [route.key, route.hash, navigation])

  const [welcome, setWelcome] = useState(() => import.meta.env.MODE === 'browser' && !localStorage.getItem('folio-welcome'))
  const [modalOpen, setModalOpen] = useState(() => new URLSearchParams(location.search).has('record'))
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [memberModalOpen, setMemberModalOpen] = useState(false)
  const [activeMemberId, setActiveMemberId] = useState<string>(() => FolioStore.getActiveMemberId())
  const { data: familyMembers = [] } = useFamilyMembers()
  const qc = useQueryClient()

  useEffect(() => {
    const handleMemberChange = (e: Event) => {
      const ce = e as CustomEvent<string>
      if (ce.detail) {
        setActiveMemberId(ce.detail)
        void qc.invalidateQueries()
      }
    }
    window.addEventListener('folio-member-change', handleMemberChange)
    return () => window.removeEventListener('folio-member-change', handleMemberChange)
  }, [qc])

  const handleSelectMember = (memberId: string) => {
    FolioStore.setActiveMemberId(memberId)
    setActiveMemberId(memberId)
    qc.invalidateQueries({ queryKey: ['accounts'] })
    qc.invalidateQueries({ queryKey: ['transactions'] })
    qc.invalidateQueries({ queryKey: ['net-worth'] })
    qc.invalidateQueries({ queryKey: ['debts'] })
    qc.invalidateQueries({ queryKey: ['portfolio-summary'] })
  }
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault()
        setPaletteOpen((prev) => !prev)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])
  const { theme, setTheme } = useTheme()
  const { isMasked, togglePrivacy } = usePrivacy()
  const handleCycleTheme = () => {
    const currentIndex = THEMES.findIndex((t) => t.id === theme)
    const nextTheme = THEMES[(currentIndex + 1) % THEMES.length]
    setTheme(nextTheme.id)
  }
  return (
    <div className="flex min-h-screen bg-background text-foreground">
      {/* Desktop Sidebar */}
      <div className="hidden lg:block">
        <Sidebar onOpenNewTransaction={() => setModalOpen(true)} />
      </div>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 pb-[calc(5rem+env(safe-area-inset-bottom))] lg:pb-8">
        {/* Mobile Header */}
        <header className="lg:hidden h-[calc(3.5rem+env(safe-area-inset-top))] pt-[env(safe-area-inset-top)] border-b border-border bg-card px-4 flex items-center justify-between sticky top-0 z-40">
          <div className="flex items-center gap-2">
            <FolioMark />
            <AskAI compact />
          </div>
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setPaletteOpen(true)}
              className="min-w-11 min-h-11 justify-center p-1.5 rounded-xl border border-border bg-muted/60 text-muted-foreground hover:text-foreground text-xs flex items-center transition-colors cursor-pointer"
              title="Global Search (Cmd+K)"
              aria-label="Global Search"
            >
              <Search className="h-4 w-4 text-primary" />
            </button>
            <button
              onClick={togglePrivacy}
              className={`size-11 justify-center p-1.5 rounded-xl border text-xs flex items-center transition-colors cursor-pointer ${
                isMasked
                  ? 'bg-primary/15 text-primary border-primary/30'
                  : 'bg-muted/60 text-muted-foreground border-border hover:text-foreground'
              }`}
              title={isMasked ? 'Unhide numbers' : 'Hide numbers (Privacy Mode)'}
              aria-label="Toggle Privacy Mode"
            >
              {isMasked ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>

            {/* Mobile Top-Right User & Settings Trigger */}
            {route.pathname === '/' && <HomeControls />}
            <UserNav mobile />
          </div>
        </header>

        {/* Desktop Top Header Bar with Top-Right Corner User & Settings Option */}
        <header className="hidden lg:flex h-14 border-b border-border bg-card/60 backdrop-blur-md px-6 items-center justify-between sticky top-0 z-30">
          <div className="flex items-center gap-3">
            <span className="font-mono text-xs font-bold text-foreground tracking-tight flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
              <AskAI compact />
            </span>
            <div className="h-3.5 w-px bg-border" />

            {/* Sub-Ledger Family Member Switcher */}
            <div className="flex items-center gap-1 bg-muted/60 p-0.5 max-w-[17vw] xl:max-w-[23vw] overflow-x-auto rounded-lg border border-border/80">
              <button
                type="button"
                onClick={() => handleSelectMember('all')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-mono transition-colors cursor-pointer ${
                  activeMemberId === 'all'
                    ? 'bg-card text-foreground font-bold shadow-xs'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                All (Consolidated)
              </button>
              {familyMembers.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => handleSelectMember(m.id)}
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-mono transition-colors cursor-pointer ${
                    activeMemberId === m.id
                      ? 'bg-card text-foreground font-bold shadow-xs'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  <span
                    className="h-2 w-2 rounded-full shrink-0"
                    style={{ backgroundColor: m.avatarColor }}
                  />
                  <span>{m.name.split(' ')[0]}</span>
                </button>
              ))}
              <button
                type="button"
                onClick={() => setMemberModalOpen(true)}
                className="px-2 py-1 text-muted-foreground hover:text-primary text-[10px] font-mono cursor-pointer transition-colors"
                title="Add Family Member / Sub-Ledger"
              >
                + Member
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {/* Global Cmd+K Search bar trigger */}
            <button
              onClick={() => setPaletteOpen(true)}
              className="flex items-center gap-2 px-2.5 py-1.5 rounded-md border border-border bg-muted/40 hover:bg-muted text-muted-foreground hover:text-foreground text-xs font-mono transition-colors cursor-pointer"
              aria-label="Search commands"
              title="Global Search & Commands (Cmd+K)"
            >
              <Search className="h-3.5 w-3.5 text-primary" />
              <span className="hidden xl:block">Search...</span>
              <kbd className="hidden xl:inline-flex items-center px-1.5 py-0.2 rounded border border-border/80 bg-background text-[10px] font-mono text-muted-foreground">
                ⌘K
              </kbd>
            </button>

            <div className="h-4 w-px bg-border mx-0.5" />
            {/* Quick Privacy Toggle */}
            <button
              onClick={togglePrivacy}
              className={`size-11 justify-center p-1.5 rounded-xl border text-xs flex items-center transition-colors cursor-pointer ${
                isMasked
                  ? 'bg-primary/15 text-primary border-primary/30'
                  : 'bg-muted/60 text-muted-foreground border-border hover:text-foreground'
              }`}
              title={isMasked ? 'Unhide numbers' : 'Hide numbers (Privacy Mode)'}
              aria-label="Toggle Privacy Mode"
            >
              {isMasked ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>

            {/* Quick Theme Cycle */}
            <button
              onClick={handleCycleTheme}
              className="flex items-center gap-1.5 text-xs font-mono px-2.5 py-1.5 rounded-md border border-border bg-muted/60 text-muted-foreground hover:text-foreground cursor-pointer"
              title="Click to cycle theme palette"
            >
              <Palette className="h-3.5 w-3.5 text-primary" />
              <span className="capitalize text-[11px]">{theme.replace('-', ' ')}</span>
            </button>

            <div className="h-4 w-px bg-border mx-0.5" />

            {/* TOP-RIGHT CORNER OPTION: User Profile & Settings Menu */}
            {route.pathname === '/' && <HomeControls />}
            <UserNav />
          </div>
        </header>

        <main className="flex-1 p-3 sm:p-5 md:p-8 max-w-7xl mx-auto w-full">
          {welcome && route.pathname === '/' && (
            <aside className="mb-4 rounded-2xl border border-border bg-card p-4 text-sm space-y-2">
              <strong>Welcome to Folio · This browser only</strong>
              <p>Start with an account or record an expense. Your records stay in this browser and won’t sync across devices. Clearing site data can erase them.</p>
              <div className="flex flex-wrap items-center gap-x-5 text-primary">
                <a className="underline py-3" href="/settings#export">Back up or restore</a>
                <a className="underline py-3" href="https://stochasthetic.com/folio/#tour">Tour with sample data</a>
                <button className="font-semibold py-3" onClick={() => { localStorage.setItem('folio-welcome', '1'); setWelcome(false) }}>Got it</button>
              </div>
            </aside>
          )}
          <Outlet context={{ onOpenNewTransaction: () => setModalOpen(true) }} />
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <MobileNav onOpenNewTransaction={() => setModalOpen(true)} />

      {/* Global Transaction Modal */}
      <TransactionModal open={modalOpen} onClose={() => setModalOpen(false)} />

      {/* Global Command Palette (Cmd+K) */}
      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        onOpenNewTransaction={() => setModalOpen(true)}
      />

      {/* Family Member Modal */}
      <FamilyMemberModal open={memberModalOpen} onClose={() => setMemberModalOpen(false)} />
    </div>
  )
}
