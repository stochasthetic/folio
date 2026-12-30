import { useMemo, useState } from 'react'
import { DynamicIcon } from './dynamic-icon'
import { Input } from './input'
import { Search, X } from 'lucide-react'

export const CURATED_ICONS = [
  // Finance & Wealth
  'Wallet', 'CreditCard', 'Landmark', 'Banknote', 'PiggyBank', 'TrendingUp', 'ChartNoAxesCombined', 'Coins', 'Receipt', 'ReceiptText', 'BadgePercent', 'Percent', 'ShieldCheck', 'DollarSign', 'Undo2', 'Repeat', 'Tag',
  // Living & Home
  'Home', 'House', 'KeyRound', 'ShoppingBag', 'ShoppingCart', 'Package', 'Coffee', 'Utensils', 'Zap', 'Droplets', 'Wifi', 'Wrench', 'BedDouble',
  // Transport & Travel
  'Car', 'Plane', 'Train', 'Fuel', 'Compass', 'MapPin', 'Bike', 'Sun',
  // Tech & Digital
  'Laptop', 'Smartphone', 'Tv', 'Film', 'Music', 'Gamepad2', 'Headphones', 'Code', 'Cloud',
  // Health & Lifestyle
  'Heart', 'HeartPulse', 'Dumbbell', 'Pill', 'Scissors', 'Sparkles', 'Book', 'GraduationCap', 'Briefcase', 'BriefcaseBusiness', 'Users', 'Gift', 'Building', 'Watch',
]

interface IconPickerProps {
  icon: string
  color?: string
  onChange: (iconName: string) => void
}

export function IconPicker({ icon, color = 'var(--color-primary)', onChange }: IconPickerProps) {
  const [search, setSearch] = useState('')

  const options = useMemo(() => {
    return icon && !CURATED_ICONS.includes(icon) ? [icon, ...CURATED_ICONS] : CURATED_ICONS
  }, [icon])

  const filtered = search.trim()
    ? options.filter((name) => name.toLowerCase().includes(search.toLowerCase()))
    : options

  return (
    <div className="space-y-3">
      <div className="relative">
        <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
        <Input
          type="search"
          aria-label="Search icons"
          placeholder="Search icons (e.g. coffee, car, home)..."
          value={search}
          onChange={(e: React.ChangeEvent<HTMLInputElement>) => setSearch(e.target.value)}
          className={`pl-9 text-xs h-11 font-mono ${search ? 'pr-11' : ''}`}
        />
        {search && (
          <button
            type="button"
            onClick={() => setSearch('')}
            aria-label="Clear icon search"
            className="absolute right-0 top-0 h-11 w-11 flex items-center justify-center text-muted-foreground hover:text-foreground cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {filtered.length === 0 ? (
        <div className="p-4 text-center text-xs font-mono text-muted-foreground border border-border rounded-lg bg-muted/20">
          No icons matching &ldquo;{search}&rdquo;
        </div>
      ) : (
        <div
          role="group"
          aria-label="Choose an icon"
          className="grid grid-cols-5 sm:grid-cols-7 gap-1.5 max-h-56 overflow-y-auto p-1.5 border border-border rounded-lg bg-muted/20"
        >
          {filtered.map((name) => {
            const isSelected = icon === name
            return (
              <button
                key={name}
                type="button"
                aria-pressed={isSelected}
                onClick={() => onChange(name)}
                className={`min-h-11 min-w-11 h-11 w-full rounded-lg flex items-center justify-center transition-all cursor-pointer border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                  isSelected
                    ? 'border-primary bg-primary/15 text-primary shadow-xs ring-2 ring-primary/40'
                    : 'border-transparent hover:bg-muted text-muted-foreground hover:text-foreground'
                }`}
                title={name}
                aria-label={name}
              >
                <DynamicIcon name={name} className="h-4 w-4" style={isSelected ? { color } : undefined} />
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
