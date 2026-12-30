import { initLedger } from './lib/sync'
import { ErrorBoundary } from './components/ErrorBoundary'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

const root = document.getElementById('root')!
let settled = false

function showStartupMessage(title: string, message: string, detail?: string, retry = false) {
  if (settled) return
  const main = document.createElement('main')
  main.setAttribute('role', retry ? 'alert' : 'status')
  main.className = 'flex min-h-dvh items-center justify-center bg-background p-6 text-foreground'

  const card = document.createElement('div')
  card.className = 'w-full max-w-md space-y-4 rounded-2xl border bg-card p-6 shadow-sm'

  const heading = document.createElement('h1')
  heading.className = 'text-lg font-semibold'
  heading.textContent = title
  card.append(heading)

  const body = document.createElement('p')
  body.className = 'text-sm text-muted-foreground'
  body.textContent = message
  card.append(body)

  if (detail) {
    const info = document.createElement('p')
    info.className = 'break-words rounded-lg bg-muted p-3 font-mono text-xs text-muted-foreground'
    info.textContent = detail
    card.append(info)
  }

  if (retry) {
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground'
    button.textContent = 'Retry'
    button.addEventListener('click', () => window.location.reload())
    card.append(button)
  }

  main.append(card)
  root.replaceChildren(main)
}

async function checkSyncLock() {
  if (!navigator.locks?.query) return false
  try {
    const result = await Promise.race([
      navigator.locks.query(),
      new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 1500)),
    ])
    return !!result?.held?.some((lock) => lock.name === 'folio-exchange')
  } catch {
    return false
  }
}

const slowTimer = window.setTimeout(() => {
  showStartupMessage(
    'Opening local storage…',
    'This is taking longer than usual. Your records are safe.',
  )
}, 4000)

const stuckTimer = window.setTimeout(() => {
  void checkSyncLock().then((held) => {
    showStartupMessage(
      'Folio is waiting for local storage',
      held
        ? 'Another Folio tab is currently holding the sync lock. Keep your site data intact, close other Folio tabs (or restart your browser), then retry.'
        : 'Another Folio tab may be busy or stuck. Keep your site data intact, close other Folio tabs (or restart your browser), then retry.',
      undefined,
      true,
    )
  })
}, 10000)

const clearStartupTimers = () => {
  window.clearTimeout(slowTimer)
  window.clearTimeout(stuckTimer)
}

initLedger()
  .then(() => {
    settled = true
    clearStartupTimers()
    createRoot(root).render(
      <StrictMode>
        <ErrorBoundary>
          <App />
        </ErrorBoundary>
      </StrictMode>,
    )
  })
  .catch((error) => {
    clearStartupTimers()
    const detail = error instanceof Error ? error.message : ''
    showStartupMessage(
      'Folio could not open local storage',
      'Keep your site data intact, close other Folio tabs and retry in a regular browser window.',
      detail,
      true,
    )
    settled = true
  })
