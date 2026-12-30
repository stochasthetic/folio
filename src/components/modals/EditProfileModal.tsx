import { useState, useEffect } from 'react'
import { User, Check } from 'lucide-react'
import { AdaptiveSheet } from '@/components/ui/adaptive-sheet'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useUserProfile, useSaveUserProfile } from '@/lib/queries'
import { SUPPORTED_CURRENCIES } from '@/lib/currency'

interface Props {
  open: boolean
  onClose: () => void
}

const AVATAR_COLORS = [
  '#8B5CF6', // Purple
  '#3B82F6', // Blue
  '#10B981', // Emerald
  '#F59E0B', // Amber
  '#EC4899', // Pink
  '#06B6D4', // Cyan
  '#EF4444', // Red
  '#6366F1', // Indigo
]

export function EditProfileModal({ open, onClose }: Props) {
  const { data: profile } = useUserProfile()
  const saveProfile = useSaveUserProfile()

  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [role, setRole] = useState('')
  const [currency, setCurrency] = useState('USD')
  const [avatarColor, setAvatarColor] = useState('#8B5CF6')

  useEffect(() => {
    if (profile) {
      setName(profile.name || '')
      setEmail(profile.email || '')
      setRole(profile.role || '')
      setCurrency(profile.currency || 'USD')
      setAvatarColor(profile.avatarColor || '#8B5CF6')
    }
  }, [profile, open])

  const handleSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault()
    if (!name.trim()) return

    saveProfile.mutate(
      {
        name: name.trim(),
        email: email.trim(),
        role: role.trim(),
        currency,
        avatarColor,
      },
      {
        onSuccess: () => {
          onClose()
        },
      }
    )
  }

  return (
    <AdaptiveSheet
      open={open}
      onClose={onClose}
      title="User Profile & Identity"
      subtitle="Manage your personal finance identity and workspace defaults"
      icon={<User className="h-4 w-4" />}
      onSave={handleSubmit}
      saveLabel="Save Profile"
      isSaving={saveProfile.isPending}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Avatar Preview */}
        <div className="flex items-center gap-3.5 p-3 rounded-lg border border-border bg-muted/40">
          <div
            className="h-12 w-12 rounded-full flex items-center justify-center font-mono font-bold text-base text-white shadow-sm shrink-0"
            style={{ backgroundColor: avatarColor }}
          >
            {name ? name.slice(0, 2).toUpperCase() : 'ZR'}
          </div>
          <div>
            <div className="font-mono text-sm font-bold text-foreground">
              {name || 'Owner'}
            </div>
            <div className="text-xs text-muted-foreground font-mono">
              {email || ''} • <span className="text-primary">{currency}</span>
            </div>
          </div>
        </div>

        {/* Display Name */}
        <div>
          <Label htmlFor="prof-name" className="text-xs font-mono text-muted-foreground uppercase">
            Full Name / Alias
          </Label>
          <Input
            id="prof-name"
            required
            placeholder="Your name"
            value={name}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setName(e.target.value)}
            className="mt-1 text-sm h-11"
          />
        </div>

        {/* Email Address */}
        <div>
          <Label htmlFor="prof-email" className="text-xs font-mono text-muted-foreground uppercase">
            Email Address
          </Label>
          <Input
            id="prof-email"
            type="email"
            placeholder="e.g. user@domain.com"
            value={email}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setEmail(e.target.value)}
            className="mt-1 text-sm h-11"
          />
        </div>

        {/* Role / Workspace Title */}
        <div>
          <Label htmlFor="prof-role" className="text-xs font-mono text-muted-foreground uppercase">
            Role / Title
          </Label>
          <Input
            id="prof-role"
            placeholder="e.g. Personal Ledger Owner, Lead Admin"
            value={role}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setRole(e.target.value)}
            className="mt-1 text-sm h-11"
          />
        </div>

        {/* Default Currency */}
        <div>
          <Label htmlFor="prof-currency" className="text-xs font-mono text-muted-foreground uppercase">
            Default Currency
          </Label>
          <select
            id="prof-currency"
            value={currency}
            onChange={(e) => setCurrency(e.target.value)}
            className="mt-1 w-full h-11 rounded-md border border-input bg-background px-3 text-sm text-foreground font-mono focus:outline-hidden focus:ring-2 focus:ring-ring cursor-pointer"
          >
            {SUPPORTED_CURRENCIES.map((c) => (
              <option key={c.code} value={c.code}>
                {c.code} — {c.name} ({c.symbol})
              </option>
            ))}
          </select>
          <p className="text-[11px] text-muted-foreground mt-1 font-mono">
            Used across accounts, dashboard charts, and reports as the base valuation currency.
          </p>
        </div>

        {/* Avatar Color */}
        <div>
          <Label className="text-xs font-mono text-muted-foreground uppercase block mb-1.5">
            Avatar Accent Color
          </Label>
          <div className="flex items-center gap-2">
            {AVATAR_COLORS.map((col) => (
              <button
                key={col}
                type="button"
                onClick={() => setAvatarColor(col)}
                className="h-7 w-7 rounded-full flex items-center justify-center transition-transform hover:scale-110 cursor-pointer border border-border"
                style={{ backgroundColor: col }}
                title={col}
              >
                {avatarColor === col && <Check className="h-3.5 w-3.5 text-white" />}
              </button>
            ))}
          </div>
        </div>
      </form>
    </AdaptiveSheet>
  )
}
