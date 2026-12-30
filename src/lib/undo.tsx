import { createContext, useContext, useState, useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { Undo2, X } from 'lucide-react'

interface UndoToastItem {
  id: string
  message: string
  onUndo: () => void
  duration: number
}

interface UndoContextType {
  showUndo: (message: string, onUndo: () => void, durationMs?: number) => void
  dismiss: () => void
}

const UndoContext = createContext<UndoContextType>({
  showUndo: () => null,
  dismiss: () => null,
})

export function UndoProvider({ children }: { children: React.ReactNode }) {
  const [toast, setToast] = useState<UndoToastItem | null>(null)
  const [timeLeft, setTimeLeft] = useState<number>(6)
  const timerRef = useRef<number | null>(null)
  const intervalRef = useRef<number | null>(null)

  const dismiss = () => {
    clearTimeout(timerRef.current!)
    clearInterval(intervalRef.current!)
    setToast(null)
  }

  const showUndo = (message: string, onUndo: () => void, duration = 6000) => {
    // Clear existing timer
    dismiss()

    const item: UndoToastItem = {
      id: `undo-${Date.now()}`,
      message,
      onUndo,
      duration,
    }

    setToast(item)
    const startTime = Date.now()
    intervalRef.current = window.setInterval(() => {
      const elapsed = Date.now() - startTime
      const remaining = Math.max(0, Math.ceil((duration - elapsed) / 1000))
      setTimeLeft(remaining)
    }, 500)

    timerRef.current = window.setTimeout(() => {
      dismiss()
    }, duration)
  }

  const handleExecuteUndo = () => {
    if (toast) {
      toast.onUndo()
      dismiss()
    }
  }

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      clearTimeout(timerRef.current!)
      clearInterval(intervalRef.current!)
    }
  }, [])

  return (
    <UndoContext value={{ showUndo, dismiss }}>
      {children}

      {/* Floating Undo Toast Portal */}
      {toast &&
        createPortal(
          <div className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-50 w-[92%] sm:w-auto max-w-md animate-fade-in pointer-events-auto">
            <div className="rounded-xl border border-border bg-card/95 backdrop-blur-md px-4 py-3 shadow-2xl flex items-center justify-between gap-3 text-xs font-mono">
              <div className="flex items-center gap-2 truncate">
                <span className="h-2 w-2 rounded-full bg-primary animate-pulse shrink-0" />
                <span className="text-foreground font-medium truncate">
                  {toast.message}
                </span>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={handleExecuteUndo}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary text-primary-foreground font-bold hover:opacity-90 active:scale-95 transition-all shadow-xs cursor-pointer"
                >
                  <Undo2 className="h-3.5 w-3.5" />
                  <span>Undo ({timeLeft}s)</span>
                </button>

                <button
                  type="button"
                  onClick={dismiss}
                  className="p-1 rounded text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                  title="Dismiss"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </UndoContext>
  )
}

export function useUndo() {
  return useContext(UndoContext)
}
