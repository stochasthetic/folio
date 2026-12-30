import { useState, useEffect } from 'react'
import { Tag } from 'lucide-react'
import { FolioStore } from '@/lib/store'
import { useQueryClient } from '@tanstack/react-query'
import type { Category, CategoryType } from '@/lib/types'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { AdaptiveSheet } from '@/components/ui/adaptive-sheet'
import { ColorPicker } from '@/components/ui/color-picker'
import { IconPicker } from '@/components/ui/icon-picker'
import { DynamicIcon } from '@/components/ui/dynamic-icon'

interface Props {
  open: boolean
  onClose: () => void
  category?: Category | null
  defaultType?: CategoryType
  onSaved?: (category: Category) => void
}

export function CategoryModal({ open, onClose, category, defaultType = 'expense', onSaved }: Props) {
  const qc = useQueryClient()
  const isEditing = !!category

  const [name, setName] = useState('')
  const [type, setType] = useState<CategoryType>(defaultType)
  const [color, setColor] = useState('#10B981')
  const [icon, setIcon] = useState('ShoppingBag')

  useEffect(() => {
    if (!open) return
    if (category) {
      setName(category.name)
      setType(category.type)
      setColor(category.color || '#10B981')
      setIcon(category.icon || 'Tag')
    } else {
      setName('')
      setType(defaultType)
      setColor('#10B981')
      setIcon('ShoppingBag')
    }
  }, [category, open, defaultType])

  if (!open) return null

  const handleSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault()
    if (!name.trim()) return

    const id = category?.id || `cat-${Date.now()}`
    const saved: Category = {
      ...(category || {}),
      id,
      name: name.trim(),
      type,
      color,
      icon,
    }
    FolioStore.saveCategory(saved)

    qc.invalidateQueries({ queryKey: ['categories'] })
    qc.invalidateQueries({ queryKey: ['budget-summaries'] })
    qc.invalidateQueries({ queryKey: ['budget-tree'] })
    onSaved?.(saved)
    onClose()
  }

  return (
    <AdaptiveSheet
      open={open}
      onClose={onClose}
      title={isEditing ? 'Edit Category' : 'Create Custom Category'}
      subtitle="Customize category visual identity, icon, and flow type"
      icon={<Tag className="h-4 w-4" />}
      onSave={handleSubmit}
      saveLabel={isEditing ? 'Update Category' : 'Create Category'}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <Label htmlFor="cat-name" className="text-xs font-mono text-muted-foreground uppercase">
            Category Name
          </Label>
          <Input
            id="cat-name"
            placeholder="e.g. Groceries, Streaming, Gym"
            required
            value={name}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setName(e.target.value)}
            className="mt-1 text-sm h-11"
            autoFocus={!isEditing}
          />
        </div>

        <div>
          <Label className="text-xs font-mono text-muted-foreground uppercase">
            Category Flow Type
          </Label>
          <div className="grid grid-cols-3 gap-2 mt-1">
            <button
              type="button"
              aria-pressed={type === 'expense'}
              onClick={() => setType('expense')}
              className={`min-h-11 px-2 rounded-lg text-xs font-mono font-medium transition-all cursor-pointer ${
                type === 'expense'
                  ? 'bg-rose-500/15 text-rose-400 border border-rose-500/30 font-bold'
                  : 'bg-muted/60 text-muted-foreground border border-transparent hover:text-foreground'
              }`}
            >
              Expense
            </button>
            <button
              type="button"
              aria-pressed={type === 'income'}
              onClick={() => setType('income')}
              className={`min-h-11 px-2 rounded-lg text-xs font-mono font-medium transition-all cursor-pointer ${
                type === 'income'
                  ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 font-bold'
                  : 'bg-muted/60 text-muted-foreground border border-transparent hover:text-foreground'
              }`}
            >
              Income
            </button>
            <button
              type="button"
              aria-pressed={type === 'transfer'}
              onClick={() => setType('transfer')}
              className={`min-h-11 px-2 rounded-lg text-xs font-mono font-medium transition-all cursor-pointer ${
                type === 'transfer'
                  ? 'bg-primary/15 text-primary border border-primary/30 font-bold'
                  : 'bg-muted/60 text-muted-foreground border border-transparent hover:text-foreground'
              }`}
            >
              Transfer
            </button>
          </div>
        </div>

        {/* Color Customization */}
        <div className="space-y-1.5 pt-2 border-t border-border/50">
          <Label className="text-xs font-mono text-muted-foreground uppercase">
            Category Accent Color
          </Label>
          <ColorPicker color={color} onChange={setColor} />
        </div>

        {/* Icon Customization */}
        <div className="space-y-1.5 pt-2 border-t border-border/50">
          <div className="flex items-center justify-between">
            <Label className="text-xs font-mono text-muted-foreground uppercase">
              Category Icon
            </Label>
            <div className="flex items-center gap-1.5 text-xs font-mono text-foreground">
              <DynamicIcon name={icon} className="h-4 w-4" style={{ color }} />
              <span>{icon}</span>
            </div>
          </div>
          <IconPicker icon={icon} color={color} onChange={setIcon} />
        </div>
      </form>
    </AdaptiveSheet>
  )
}
