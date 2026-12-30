import { useState } from 'react'
import { Check, Sparkles } from 'lucide-react'
import { THEMES, useTheme, type ThemeCategory, type ThemeId } from '@/lib/theme'

interface Props {
  compact?: boolean
}

export function ThemePicker({ compact = false }: Props) {
  const { theme, setTheme } = useTheme()
  const [filter, setFilter] = useState<'all' | ThemeCategory>('all')

  const filteredThemes = filter === 'all' ? THEMES : THEMES.filter((t) => t.category === filter)

  if (compact) {
    return (
      <div className="flex flex-wrap gap-2">
        {THEMES.map((t) => {
          const isSelected = theme === t.id
          return (
            <button
              key={t.id}
              onClick={() => setTheme(t.id)}
              className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-xs font-mono transition-all cursor-pointer ${
                isSelected
                  ? 'border-primary bg-primary/10 text-foreground font-bold shadow-xs ring-1 ring-primary'
                  : 'border-border bg-card hover:bg-muted text-muted-foreground hover:text-foreground'
              }`}
              title={t.description}
            >
              <div className="flex items-center -space-x-1">
                <span className="h-3 w-3 rounded-full border border-black/20" style={{ backgroundColor: t.colors.bg }} />
                <span className="h-3 w-3 rounded-full border border-black/20" style={{ backgroundColor: t.colors.primary }} />
                <span className="h-3 w-3 rounded-full border border-black/20" style={{ backgroundColor: t.colors.accent }} />
              </div>
              <span>{t.name}</span>
              {isSelected && <Check className="h-3 w-3 text-primary" />}
            </button>
          )
        })}
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {/* Category filter pills */}
      <div className="flex flex-wrap gap-1.5 p-1 rounded-lg bg-muted/60 border border-border w-fit">
        {(
          [
            { id: 'all', label: 'All Themes' },
            { id: 'dark', label: 'Deep Dark' },
            { id: 'glass', label: 'Liquid Glass' },
            { id: 'soft-dark', label: 'Soft Dark' },
            { id: 'light', label: 'Crisp Light' },
            { id: 'soft-light', label: 'Soft Light / Cream' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            onClick={() => setFilter(tab.id as 'all' | ThemeCategory)}
            className={`px-3 py-1 rounded-md text-xs font-mono font-medium transition-all cursor-pointer ${
              filter === tab.id
                ? 'bg-card text-foreground shadow-2xs font-bold'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Themes Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
        {filteredThemes.map((t) => {
          const isSelected = theme === t.id

          return (
            <div
              key={t.id}
              onClick={() => setTheme(t.id as ThemeId)}
              className={`group relative rounded-xl border p-4 cursor-pointer transition-all flex flex-col justify-between ${
                isSelected
                  ? 'border-primary bg-primary/5 shadow-md ring-2 ring-primary/40'
                  : 'border-border bg-card hover:border-foreground/30 hover:shadow-xs'
              }`}
            >
              <div>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-sm font-bold text-foreground">
                      {t.name}
                    </span>
                    {t.id === 'obsidian' && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-mono px-1.5 py-0.2 rounded bg-purple-500/15 text-purple-400 font-semibold border border-purple-500/30">
                        <Sparkles className="h-2.5 w-2.5" />
                        Obsidian
                      </span>
                    )}
                  </div>
                  {isSelected ? (
                    <div className="h-5 w-5 rounded-full bg-primary text-primary-foreground flex items-center justify-center">
                      <Check className="h-3 w-3 stroke-[3]" />
                    </div>
                  ) : (
                    <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-muted text-muted-foreground">
                      {t.category}
                    </span>
                  )}
                </div>

                <p className="text-xs text-muted-foreground mt-1">
                  {t.description}
                </p>
              </div>

              {/* Color Swatch Preview Bar */}
              <div className="mt-4 pt-3 border-t border-border flex items-center justify-between">
                <span className="text-[10px] font-mono text-muted-foreground uppercase">
                  Palette
                </span>
                <div className="flex items-center gap-1.5">
                  <div
                    className="h-4 w-7 rounded-sm border border-black/20 shadow-xs"
                    style={{ backgroundColor: t.colors.bg }}
                    title="Background"
                  />
                  <div
                    className="h-4 w-7 rounded-sm border border-black/20 shadow-xs"
                    style={{ backgroundColor: t.colors.card }}
                    title="Card Surface"
                  />
                  <div
                    className="h-4 w-7 rounded-sm border border-black/20 shadow-xs"
                    style={{ backgroundColor: t.colors.primary }}
                    title="Primary"
                  />
                  <div
                    className="h-4 w-7 rounded-sm border border-black/20 shadow-xs"
                    style={{ backgroundColor: t.colors.accent }}
                    title="Accent"
                  />
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
