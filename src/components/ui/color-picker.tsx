import { Check } from 'lucide-react'

export const COLOR_PALETTE = [
  { label: 'Emerald', value: '#10B981' },
  { label: 'Electric Blue', value: '#3B82F6' },
  { label: 'Obsidian Purple', value: '#8B5CF6' },
  { label: 'Amber Gold', value: '#F59E0B' },
  { label: 'Crimson Red', value: '#EF4444' },
  { label: 'Pink Rose', value: '#EC4899' },
  { label: 'Cyan Neon', value: '#06B6D4' },
  { label: 'Teal', value: '#14B8A6' },
  { label: 'Indigo', value: '#6366F1' },
  { label: 'Lime Green', value: '#84CC16' },
  { label: 'Orange', value: '#F97316' },
  { label: 'Slate', value: '#64748B' },
]

interface ColorPickerProps {
  color: string
  onChange: (color: string) => void
}

export function ColorPicker({ color, onChange }: ColorPickerProps) {
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2 pt-1">
        {COLOR_PALETTE.map((c) => {
          const isSelected = color.toLowerCase() === c.value.toLowerCase()
          return (
            <button
              key={c.value}
              type="button"
              onClick={() => onChange(c.value)}
              className={`h-8 w-8 rounded-full flex items-center justify-center transition-all cursor-pointer ${
                isSelected
                  ? 'ring-2 ring-primary ring-offset-2 ring-offset-background scale-110'
                  : 'hover:scale-105 opacity-80 hover:opacity-100'
              }`}
              style={{ backgroundColor: c.value }}
              title={c.label}
              aria-label={c.label}
            >
              {isSelected && <Check className="h-4 w-4 text-white drop-shadow-md stroke-[3]" />}
            </button>
          )
        })}
      </div>
    </div>
  )
}
