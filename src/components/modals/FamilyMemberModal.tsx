import { useState, useEffect } from 'react'
import { Users, Check } from 'lucide-react'
import { AdaptiveSheet } from '@/components/ui/adaptive-sheet'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useSaveFamilyMember, useDeleteFamilyMember } from '@/lib/queries'
import type { FamilyMember } from '@/lib/types'

interface Props {
  open: boolean
  onClose: () => void
  member?: FamilyMember | null
}

const AVATAR_COLORS = [
  '#8B5CF6', '#EC4899', '#3B82F6', '#10B981', '#F59E0B', '#06B6D4', '#EF4444', '#6366F1'
]

export function FamilyMemberModal({ open, onClose, member }: Props) {
  const saveMember = useSaveFamilyMember()
  const deleteMember = useDeleteFamilyMember()

  const isEditing = !!member
  const [name, setName] = useState('')
  const [relationship, setRelationship] = useState<FamilyMember['relationship']>('partner')
  const [avatarColor, setAvatarColor] = useState('#EC4899')

  useEffect(() => {
    if (member) {
      setName(member.name)
      setRelationship(member.relationship)
      setAvatarColor(member.avatarColor)
    } else {
      setName('')
      setRelationship('partner')
      setAvatarColor('#EC4899')
    }
  }, [member, open])

  const handleSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault()
    if (!name.trim()) return

    saveMember.mutate(
      {
        id: member?.id,
        name: name.trim(),
        relationship,
        avatarColor,
      },
      {
        onSuccess: () => {
          onClose()
        },
      }
    )
  }

  const handleDelete = () => {
    if (!member || member.id === 'mem-self') return
    if (window.confirm(`Remove ${member.name}? Their transactions and accounts will be reassigned to Self.`)) {
      deleteMember.mutate(member.id, {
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
      title={isEditing ? 'Edit Sub-Ledger Member' : 'Add Family Member'}
      subtitle="Track separate income, expenses, and isolated net worth per person"
      icon={<Users className="h-4 w-4" />}
      onSave={handleSubmit}
      saveLabel={isEditing ? 'Update Member' : 'Add Member'}
      isSaving={saveMember.isPending}
      onDelete={isEditing && member?.id !== 'mem-self' ? handleDelete : undefined}
      deleteLabel="Remove Member"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Name */}
        <div>
          <Label htmlFor="mem-name" className="text-xs font-mono text-muted-foreground uppercase">
            Member Name
          </Label>
          <Input
            id="mem-name"
            required
            placeholder="e.g. Alex, Mom, Maya"
            value={name}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setName(e.target.value)}
            className="mt-1 text-sm h-11"
            autoFocus
          />
        </div>

        {/* Relationship */}
        <div>
          <Label htmlFor="mem-rel" className="text-xs font-mono text-muted-foreground uppercase">
            Relationship / Role
          </Label>
          <select
            id="mem-rel"
            value={relationship}
            onChange={(e) => setRelationship(e.target.value as FamilyMember['relationship'])}
            className="mt-1 w-full h-11 rounded-md border border-input bg-background px-3 text-xs font-mono text-foreground focus:ring-1 focus:ring-ring cursor-pointer"
          >
            <option value="self">Self (Primary)</option>
            <option value="partner">Partner / Spouse</option>
            <option value="child">Child / Dependent</option>
            <option value="parent">Parent</option>
            <option value="other">Other / Shared</option>
          </select>
        </div>

        {/* Avatar Color */}
        <div>
          <Label className="text-xs font-mono text-muted-foreground uppercase block mb-1.5">
            Color Badge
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
