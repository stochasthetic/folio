import { ledger } from '@/lib/sync'
import { useState } from 'react'
import { ChevronDown, ChevronUp } from 'lucide-react'

interface CollapsibleSectionProps {
  id: string
  title: string
  subtitle?: string
  icon?: React.ReactNode
  badge?: React.ReactNode
  action?: React.ReactNode
  expanded?: boolean
  onExpand?: (id: string) => void
  defaultOpen?: boolean
  children: React.ReactNode
  className?: string
}

export function CollapsibleSection({
  id,
  title,
  subtitle,
  icon,
  badge,
  action,
  expanded,
  onExpand,
  defaultOpen = true,
  children,
  className = '',
}: CollapsibleSectionProps) {
  const [storedOpen, setIsOpen] = useState<boolean>(() => {
    try {
      const stored = ledger.getItem('folio_collapsed_sections')
      if (stored) {
        const parsed = JSON.parse(stored)
        if (typeof parsed[id] === 'boolean') {
          return parsed[id]
        }
      }
    } catch {
      // Fallback
    }
    return defaultOpen
  })

  const isOpen = expanded ?? storedOpen
  function toggle() {
    if (onExpand) {
      onExpand(isOpen ? '' : id)
      return
    }
    setIsOpen(!isOpen)
    try {
      const stored = ledger.getItem('folio_collapsed_sections')
      const parsed = stored ? JSON.parse(stored) : {}
      parsed[id] = !isOpen
      ledger.setItem('folio_collapsed_sections', JSON.stringify(parsed))
    } catch {
      // Fallback
    }
  }

  return (
    <section id={id} className={`space-y-3 ${className}`}>
      {/* Section Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 select-none">
        <button
          type="button"
          onClick={toggle}
          aria-expanded={isOpen}
          className="flex min-h-11 flex-1 items-center gap-2.5 text-left group cursor-pointer focus:outline-hidden py-1 min-w-0"
        >
          {icon && (
            <div className="shrink-0 text-muted-foreground group-hover:text-primary transition-colors">
              {icon}
            </div>
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-sm font-semibold text-foreground group-hover:text-primary transition-colors break-words">
                {title}
              </h2>
              {badge}
            </div>
            {subtitle && <p className="text-[11px] text-muted-foreground mt-0.5">{subtitle}</p>}
          </div>
        </button>

        <div className="flex max-w-full items-center gap-2 shrink-0">
          {action}
          <button
            type="button"
            onClick={toggle}
            aria-expanded={isOpen}
            className="flex min-h-11 min-w-11 justify-center items-center gap-1 text-[11px] font-mono text-muted-foreground hover:text-foreground transition-colors p-1.5 rounded-md hover:bg-muted/50 cursor-pointer"
            title={isOpen ? 'Collapse section' : 'Expand section'}
            aria-label={isOpen ? 'Collapse section' : 'Expand section'}
          >
            <span className="hidden sm:inline text-[10px]">{isOpen ? 'Collapse' : 'Expand'}</span>
            {isOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4 text-primary" />}
          </button>
        </div>
      </div>

      {/* Content */}
      {isOpen && <div className="animate-fade-in">{children}</div>}
    </section>
  )
}
