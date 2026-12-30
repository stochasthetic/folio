import { ChevronUp, ChevronDown } from 'lucide-react'

interface ReorderButtonsProps {
  onMoveUp: () => void
  onMoveDown: () => void
  canMoveUp: boolean
  canMoveDown: boolean
  className?: string
}

export function ReorderButtons({
  onMoveUp,
  onMoveDown,
  canMoveUp,
  canMoveDown,
  className = '',
}: ReorderButtonsProps) {
  return (
    <div className={`flex items-center gap-0.5 shrink-0 ${className}`}>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation()
          if (canMoveUp) onMoveUp()
        }}
        disabled={!canMoveUp}
        className="p-1 rounded text-muted-foreground hover:text-foreground hover:bg-muted/60 disabled:opacity-20 disabled:pointer-events-none transition-colors cursor-pointer"
        title="Move up in sequence"
        aria-label="Move up"
      >
        <ChevronUp className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation()
          if (canMoveDown) onMoveDown()
        }}
        disabled={!canMoveDown}
        className="p-1 rounded text-muted-foreground hover:text-foreground hover:bg-muted/60 disabled:opacity-20 disabled:pointer-events-none transition-colors cursor-pointer"
        title="Move down in sequence"
        aria-label="Move down"
      >
        <ChevronDown className="h-3.5 w-3.5" />
      </button>
    </div>
  )
}
