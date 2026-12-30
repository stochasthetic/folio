import { Component, type ErrorInfo, type ReactNode } from 'react'
import { recoveryCopy } from '@/lib/sync'

type Props = { children: ReactNode }
type State = { error: Error | null }

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Folio display error:', error, info.componentStack)
  }

  private downloadRecovery() {
    try {
      recoveryCopy()
    } catch {
      alert('Could not prepare a recovery copy from this screen.')
    }
  }

  render() {
    if (!this.state.error) return this.props.children
    return (
      <main
        role="alert"
        className="flex min-h-dvh items-center justify-center bg-background p-6 text-foreground"
      >
        <div className="w-full max-w-md space-y-4 rounded-2xl border bg-card p-6 shadow-sm">
          <h1 className="text-lg font-semibold">Folio ran into a display error</h1>
          <p className="text-sm text-muted-foreground">
            Your records in local storage have not been deleted. Reload to recover, or download a recovery
            copy before trying again.
          </p>
          {this.state.error.message && (
            <p className="break-words rounded-lg bg-muted p-3 font-mono text-xs text-muted-foreground">
              {this.state.error.message}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
            >
              Reload Folio
            </button>
            <button
              type="button"
              onClick={() => this.downloadRecovery()}
              className="rounded-lg border px-4 py-2 text-sm font-medium"
            >
              Download recovery copy
            </button>
          </div>
        </div>
      </main>
    )
  }
}
