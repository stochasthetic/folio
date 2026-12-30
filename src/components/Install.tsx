import { useEffect, useState } from 'react'
import { Button } from './ui/button'

interface Prompt extends Event {
  prompt(): Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}
let available: Prompt | null = null
const event = 'folio-install-change'
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault()
  available = e as Prompt
  window.dispatchEvent(new Event(event))
})
window.addEventListener('appinstalled', () => {
  available = null
  window.dispatchEvent(new Event(event))
})
export function Install() {
  const [ready, setReady] = useState(Boolean(available))
  const [message, update] = useState('')
  useEffect(() => {
    const refresh = () => setReady(Boolean(available))
    window.addEventListener(event, refresh)
    return () => window.removeEventListener(event, refresh)
  }, [])
  if (matchMedia('(display-mode: standalone)').matches) return null
  return (
    <details
      id="install"
      open={location.hash === '#install'}
      className="border rounded-xl p-4 bg-card text-sm space-y-2"
    >
      <summary className="cursor-pointer font-semibold">Install Folio on this device</summary>
      {ready && (
        <Button
          onClick={async () => {
            const prompt = available
            if (!prompt) return
            available = null
            setReady(false)
            await prompt.prompt()
            update(
              (await prompt.userChoice).outcome === 'accepted'
                ? 'Installation requested.'
                : 'Installation cancelled.',
            )
          }}
        >
          Install Folio
        </Button>
      )}
      <p>{message}</p>
      <p>
        Android · Open the browser menu and choose Install app or Add to Home screen. In Hermit, create a Lite
        App using this address.
      </p>
      <p>iPhone or iPad · Open in Safari, choose Share → Add to Home Screen and enable Open as Web App.</p>
      <p className="text-muted-foreground">
        Launch from the new icon and check sync before removing an old copy. Different browsers can keep
        separate data.
      </p>
    </details>
  )
}
