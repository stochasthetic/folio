import { useEffect, useState, type ReactNode } from 'react'
import { Button } from './ui/button'
const key = 'device-folio-lock'
const challenge = () => crypto.getRandomValues(new Uint8Array(32))
async function verify(credential = localStorage.getItem(key)) {
  if (!credential) throw Error('No credential')
  const result = await navigator.credentials.get({
    publicKey: {
      challenge: challenge(),
      userVerification: 'required',
      allowCredentials: [
        {
          type: 'public-key',
          id: Uint8Array.from(atob(credential.replaceAll('-', '+').replaceAll('_', '/')), (c) =>
            c.charCodeAt(0),
          ),
        },
      ],
    },
  })
  if (result?.id !== credential) throw Error('Could not verify device.')
}
export function LockSettings() {
  const [enabled, set] = useState(!!localStorage.getItem(key))
  async function change() {
    try {
      if (enabled) {
        await verify()
        localStorage.removeItem(key)
      } else {
        const credential = await navigator.credentials.create({
          publicKey: {
            challenge: challenge(),
            rp: { name: 'Folio' },
            user: { id: challenge(), name: 'Folio on this device', displayName: 'Folio' },
            pubKeyCredParams: [
              { type: 'public-key', alg: -7 },
              { type: 'public-key', alg: -257 },
            ],
            authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required' },
          },
        })
        if (!credential) throw Error()
        await verify(credential.id)
        localStorage.setItem(key, credential.id)
      }
      set(!enabled)
    } catch {
      alert('Device verification unavailable or cancelled. Try a supported browser with a screen lock.')
    }
  }
  return (
    <div className="space-y-2">
      <Button variant="outline" onClick={change}>
        {enabled ? 'Disable' : 'Enable'} device lock
      </Button>
      {enabled && (
        <Button className="ml-2" onClick={() => window.dispatchEvent(new Event('folio-lock'))}>
          Lock now
        </Button>
      )}
      <p className="text-xs text-muted-foreground">
        Setup verifies your device twice. Requires device verification on launch and after a minute away. This
        hides the interface on this device. It does not encrypt browser storage. Keep a separate backup.
      </p>
    </div>
  )
}
export function AppLock({ children }: { children: ReactNode }) {
  const [locked, setLocked] = useState(!!localStorage.getItem(key))
  const [error, setError] = useState(false)
  useEffect(() => {
    let hiddenAt = 0
    const lock = () => setLocked(!!localStorage.getItem(key))
    const visibility = () => {
      if (document.hidden) hiddenAt = Date.now()
      else if (hiddenAt && Date.now() - hiddenAt >= 60000) lock()
    }
    window.addEventListener('folio-lock', lock)
    document.addEventListener('visibilitychange', visibility)
    return () => {
      window.removeEventListener('folio-lock', lock)
      document.removeEventListener('visibilitychange', visibility)
    }
  }, [])
  if (!locked) return children
  return (
    <main className="h-dvh grid place-content-center text-center gap-4">
      <h1>Folio is locked</h1>
      <Button
        onClick={() =>
          verify()
            .then(() => setLocked(false))
            .catch(() => setError(true))
        }
      >
        Unlock Folio
      </Button>
      {error && <p>Device verification failed. Try again.</p>}
    </main>
  )
}
