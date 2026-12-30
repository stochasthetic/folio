import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { X, Trash2, ChevronLeft } from 'lucide-react'
import { Button } from './button'

export interface AdaptiveSheetProps {
  open: boolean
  onClose: () => void
  title: string
  subtitle?: string
  icon?: React.ReactNode
  onSave?: (e: React.FormEvent) => void
  stickySave?: boolean
  saveLabel?: string
  isSaving?: boolean
  saveDisabled?: boolean
  onDelete?: () => void
  deleteLabel?: string
  children: React.ReactNode
}

export function AdaptiveSheet({
  open,
  onClose,
  title,
  subtitle,
  icon,
  onSave,
  stickySave,
  saveLabel = 'Save',
  isSaving = false,
  saveDisabled = false,
  onDelete,
  deleteLabel = 'Delete',
  children,
}: AdaptiveSheetProps) {
  const panelRef = useRef<HTMLDivElement>(null)
  const onCloseRef = useRef(onClose)
  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  // Escape key listener
  useEffect(() => {
    if (!open) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [open])

  // History back-action support: listen for user navigating back
  useEffect(() => {
    if (!open) return
    const handlePopState = () => {
      onCloseRef.current()
    }
    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [open])

  // Nested sheets must not unlock the page while their parent is still open.
  useEffect(() => {
    if (!open) return
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previous
    }
  }, [open])

  if (!open) return null

  return createPortal(
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
      className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-xs"
    >
      {/*
        Responsive Container:
        - Mobile: Full-screen app view (100% width & height)
        - Desktop: Slide-over drawer on right (480px width, full height)
      */}
      <div
        ref={panelRef}
        className="w-full h-full md:w-[480px] bg-card text-foreground md:border-l md:border-border md:shadow-2xl flex flex-col justify-between overflow-hidden"
      >
        {/* Mobile Sticky Header */}
        <div className="md:hidden min-h-[56px] pt-[env(safe-area-inset-top,0px)] border-b border-border bg-card px-4 flex items-center justify-between shrink-0 sticky top-0 z-10">
          <button
            type="button"
            onClick={onClose}
            className="flex min-h-11 items-center gap-1 text-xs font-mono text-muted-foreground hover:text-foreground py-2 px-1 cursor-pointer"
            aria-label="Back"
          >
            <ChevronLeft className="h-4 w-4" />
            <span>Back</span>
          </button>
          <span className="font-mono text-xs font-bold text-foreground truncate max-w-[180px]">{title}</span>
          {onSave && !stickySave ? (
            <button
              type="button"
              onClick={onSave}
              disabled={isSaving || saveDisabled}
              className="font-mono text-xs font-bold text-primary disabled:opacity-40 py-2 px-1 cursor-pointer"
            >
              {isSaving ? 'Saving...' : saveLabel}
            </button>
          ) : (
            <div className="w-12" />
          )}
        </div>

        {/* Desktop Header */}
        <div className="hidden md:flex items-center justify-between p-6 pb-4 border-b border-border shrink-0">
          <div className="flex items-center gap-2.5">
            {icon && (
              <div className="h-8 w-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                {icon}
              </div>
            )}
            <div>
              <h2 className="font-mono text-base font-bold text-foreground">{title}</h2>
              {subtitle && <p className="text-xs text-muted-foreground mt-0.5">{subtitle}</p>}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer"
            title="Close panel"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Form Body */}
        <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-4">
          {children}

          {/* Mobile Bottom Delete Button */}
          {onDelete && (
            <div className="md:hidden pt-4 border-t border-border mt-6">
              <Button
                type="button"
                variant="destructive"
                onClick={onDelete}
                className="w-full text-xs font-mono h-11 gap-1.5"
              >
                <Trash2 className="h-4 w-4" />
                <span>{deleteLabel}</span>
              </Button>
            </div>
          )}
        </div>

        {stickySave && onSave && (
          <div
            className="md:hidden p-3 border-t shrink-0 bg-card"
            style={{ paddingBottom: 'max(12px,env(safe-area-inset-bottom))' }}
          >
            <Button
              className="w-full rounded-2xl min-h-12 font-semibold text-base"
              type="button"
              onClick={onSave}
              disabled={isSaving || saveDisabled}
            >
              {isSaving ? 'Saving…' : saveLabel}
            </Button>
          </div>
        )}
        {/* Desktop Footer Actions */}
        <div className="hidden md:flex items-center justify-between p-6 pt-4 border-t border-border shrink-0 gap-2 bg-card">
          {onDelete ? (
            <Button
              type="button"
              variant="destructive"
              onClick={onDelete}
              className="text-xs font-mono px-3 gap-1.5"
              title="Delete record"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>{deleteLabel}</span>
            </Button>
          ) : (
            <div />
          )}
          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" onClick={onClose} className="text-xs font-mono">
              Cancel
            </Button>
            {onSave && (
              <Button
                type="button"
                onClick={onSave}
                disabled={isSaving || saveDisabled}
                className="text-xs font-mono font-bold"
              >
                {isSaving ? 'Saving...' : saveLabel}
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  )
}
