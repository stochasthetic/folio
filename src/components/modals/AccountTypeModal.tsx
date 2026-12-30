import { useState, useEffect } from 'react'
import { Layers } from 'lucide-react'
import { useSaveAccountType, useDeleteAccountType } from '@/lib/queries'
import type { AccountTypeDefinition, AccountNature } from '@/lib/types'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { AdaptiveSheet } from '@/components/ui/adaptive-sheet'
import { ColorPicker } from '@/components/ui/color-picker'
import { IconPicker } from '@/components/ui/icon-picker'
import { DynamicIcon } from '@/components/ui/dynamic-icon'

interface Props {
  open: boolean
  onClose: () => void
  typeDef?: AccountTypeDefinition | null
}

export function AccountTypeModal({ open, onClose, typeDef }: Props) {
  const saveType = useSaveAccountType()
  const deleteType = useDeleteAccountType()

  const isEditing = !!typeDef

  const [label, setLabel] = useState('')
  const [nature, setNature] = useState<AccountNature>('asset')
  const [color, setColor] = useState('#3B82F6')
  const [icon, setIcon] = useState('Landmark')

  useEffect(() => {
    if (typeDef) {
      setLabel(typeDef.label)
      setNature(typeDef.nature)
      setColor(typeDef.color || '#3B82F6')
      setIcon(typeDef.icon || 'Landmark')
    } else {
      setLabel('')
      setNature('asset')
      setColor('#3B82F6')
      setIcon('Landmark')
    }
  }, [typeDef, open])

  if (!open) return null

  const handleSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault()
    if (!label.trim()) return

    const id = typeDef?.id || label.trim().toLowerCase().replace(/[^a-z0-9]/g, '_')

    saveType.mutate(
      {
        id,
        label: label.trim(),
        nature,
        color,
        icon,
        isDefault: typeDef?.isDefault || false,
      },
      {
        onSuccess: () => {
          onClose()
        },
      }
    )
  }

  const handleDelete = () => {
    if (!typeDef || typeDef.isDefault) return
    if (window.confirm(`Delete account type "${typeDef.label}"?`)) {
      deleteType.mutate(typeDef.id, {
        onSuccess: () => {
          onClose()
        },
      })
    }
  }

  return (
    <AdaptiveSheet
      open={open}
      onClose={onClose}
      title={isEditing ? 'Edit Account Type' : 'Create Custom Account Type'}
      subtitle="Define asset classification, visual color, and icon"
      icon={<Layers className="h-4 w-4" />}
      onSave={handleSubmit}
      saveLabel={isEditing ? 'Update Type' : 'Create Type'}
      isSaving={saveType.isPending}
      onDelete={isEditing && !typeDef?.isDefault ? handleDelete : undefined}
      deleteLabel="Delete Type"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <Label htmlFor="type-label" className="text-xs font-mono text-muted-foreground uppercase">
            Account Type Name
          </Label>
          <Input
            id="type-label"
            placeholder="e.g. Crypto Cold Storage, 401(k), Real Estate"
            required
            value={label}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setLabel(e.target.value)}
            className="mt-1 text-sm h-11"
            autoFocus={!isEditing}
          />
        </div>

        <div>
          <Label className="text-xs font-mono text-muted-foreground uppercase">
            Financial Balance Impact
          </Label>
          <div className="grid grid-cols-2 gap-2 mt-1">
            <button
              type="button"
              onClick={() => setNature('asset')}
              className={`py-2 rounded-lg text-xs font-mono font-medium transition-all cursor-pointer ${
                nature === 'asset'
                  ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 font-bold'
                  : 'bg-muted/60 text-muted-foreground border border-transparent'
              }`}
            >
              Asset (Adds to Net Worth)
            </button>
            <button
              type="button"
              onClick={() => setNature('liability')}
              className={`py-2 rounded-lg text-xs font-mono font-medium transition-all cursor-pointer ${
                nature === 'liability'
                  ? 'bg-rose-500/15 text-rose-400 border border-rose-500/30 font-bold'
                  : 'bg-muted/60 text-muted-foreground border border-transparent'
              }`}
            >
              Liability (Deducts from Net Worth)
            </button>
          </div>
        </div>

        {/* Color Customization */}
        <div className="space-y-1.5 pt-2 border-t border-border/50">
          <Label className="text-xs font-mono text-muted-foreground uppercase">
            Color Accent
          </Label>
          <ColorPicker color={color} onChange={setColor} />
        </div>

        {/* Icon Customization */}
        <div className="space-y-1.5 pt-2 border-t border-border/50">
          <div className="flex items-center justify-between">
            <Label className="text-xs font-mono text-muted-foreground uppercase">
              Icon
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
