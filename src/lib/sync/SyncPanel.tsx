import { useEffect, useState, useSyncExternalStore } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Cloud, CloudOff, HardDrive } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  backupNow,
  requestDriveBackup,
  disconnect,
  backupStatus,
  listBackups,
  pair,
  recoveryCopy,
  resolveConflict,
  restoreBackup,
  snapshot,
  subscribe,
  syncInfo,
  syncNow,
  type Backup,
} from './index'

function useStatus() {
  useSyncExternalStore(subscribe, snapshot)
  const status = syncInfo()
  const label = status.fatal
    ? 'Storage error'
    : status.pending
      ? 'Saving…'
      : status.conflict
        ? 'Review sync conflict'
        : !status.online
          ? 'Offline'
          : !status.linked
            ? 'On this device only'
            : status.busy
              ? 'Syncing…'
              : status.notice
                ? 'Sync paused'
                : status.dirty
                  ? 'Waiting to sync'
                  : 'Synced'
  return { ...status, label }
}

export function SyncStatus() {
  const client = useQueryClient()
  const { fatal, conflict, notice, label, online, pending, linked, dirty, busy } = useStatus()
  useEffect(() => {
    const refresh = () => void client.invalidateQueries()
    window.addEventListener('folio-ledger-refresh', refresh)
    return () => window.removeEventListener('folio-ledger-refresh', refresh)
  }, [client])
  if (fatal)
    return (
      <div role="alert" className="fixed inset-0 z-[999] grid place-items-center bg-background p-6">
        <div className="max-w-md space-y-4">
          <h2 className="font-semibold">Folio couldn’t save your changes</h2>
          <p>{fatal}</p>
          <Button onClick={() => recoveryCopy()}>Download recovery copy</Button>
        </div>
      </div>
    )
  if (import.meta.env.MODE === 'browser') return null
  if (!notice && !conflict && online && !(linked && dirty) && !pending) return null
  return (
    <a
      href="/settings#sync"
      role="status"
      className="fixed left-1/2 top-[max(4px,env(safe-area-inset-top))] z-50 -translate-x-1/2 rounded-full border bg-card px-3 py-1 text-xs shadow"
    >
      {linked && dirty && !notice && !pending && !busy && !fatal && !conflict
        ? 'Saved locally · Sync pending'
        : label}
    </a>
  )
}

export function SyncPanel() {
  const { label, linked, conflict, notice, lastSync, busy, online } = useStatus()
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [backups, setBackups] = useState<Backup[]>([])
  const [status, setStatus] = useState<Awaited<ReturnType<typeof backupStatus>> & { checked: number }>()
  const [waiting, setWaiting] = useState(false)
  useEffect(() => {
    if (!linked || !online || !status?.drivePending) return
    const timer = setInterval(
      () =>
        void backupStatus()
          .then((s) => setStatus({ ...s, checked: Date.now() }))
          .catch(() => {}),
      15000,
    )
    return () => clearInterval(timer)
  }, [linked, online, status?.drivePending])
  const disabled = waiting || busy || !online
  async function run(action: () => Promise<unknown>) {
    setWaiting(true)
    setError('')
    try {
      await action()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Please retry.')
    } finally {
      setWaiting(false)
    }
  }
  const load = async () => setBackups(await listBackups())
  useEffect(() => {
    if (!linked || !online) return
    let active = true
    backupStatus()
      .then((date) => {
        if (active) setStatus({ ...date, checked: Date.now() })
      })
      .catch(() => {})
    listBackups()
      .then((rows) => {
        if (active) setBackups(rows)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [linked, online, lastSync])
  const Icon = !online ? CloudOff : linked ? Cloud : HardDrive
  return (
    <section id="sync" className="space-y-4 rounded-2xl border bg-card p-5 text-sm">
      <h2 className="flex items-center gap-2 text-base font-semibold">
        <Icon size={18} /> Device sync & recovery
      </h2>
      <p role="status">
        {label}
        {linked && lastSync ? ' · Last data exchange ' + new Date(lastSync).toLocaleString() : ''}
      </p>
      <p className="text-muted-foreground">
        {linked
          ? 'Keep Folio open until Synced appears before switching devices or uninstalling. Folio tries to finish uploads in the background. Reopen it if changes are still pending.'
          : 'Local data can be lost if you clear site storage. Pair with your private Folio server or export a backup.'}
      </p>
      {(error || notice) && (
        <p role="alert" className="text-destructive">
          {error || notice}
        </p>
      )}
      {(!linked || notice) && (
        <form
          className="flex flex-wrap gap-2"
          onSubmit={(event) => {
            event.preventDefault()
            void run(async () => {
              await pair(code)
              setCode('')
            })
          }}
        >
          <Input
            className="min-w-36 flex-1"
            aria-label="One-time pairing code"
            type="password"
            autoComplete="off"
            placeholder="One-time pairing code"
            value={code}
            onChange={(e) => setCode(e.target.value)}
          />
          <Button disabled={disabled}>{code.trim() ? 'Pair device' : 'Connect as owner'}</Button>
        </form>
      )}
      {conflict && (
        <div className="space-y-3 rounded-lg border border-amber-500 p-3">
          <p>
            These versions differ. Automatic sync paused to protect your records. Download both before
            choosing which whole ledger to keep.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => recoveryCopy()}>
              Download device
            </Button>
            <Button variant="outline" onClick={() => recoveryCopy(true)}>
              Download server
            </Button>
            {[true, false].map((server) => (
              <Button
                key={String(server)}
                disabled={disabled}
                onClick={() => {
                  if (
                    confirm(
                      server
                        ? 'Replace this device’s records with the server copy?'
                        : 'Replace the server records with this device’s copy?',
                    )
                  )
                    void run(() => resolveConflict(server))
                }}
              >
                Keep {server ? 'server' : 'device'}
              </Button>
            ))}
          </div>
        </div>
      )}
      {linked && (
        <>
          <div className="flex flex-wrap gap-2">
            <Button disabled={disabled || !!conflict} onClick={() => void run(syncNow)}>
              Sync now
            </Button>
            <Button
              variant="outline"
              disabled={disabled || !!conflict}
              onClick={() =>
                void run(async () => {
                  await backupNow()
                  await load()
                })
              }
            >
              Save snapshot
            </Button>
            <Button variant="ghost" disabled={disabled} onClick={() => void run(disconnect)}>
              Disconnect
            </Button>
          </div>
          <section className="space-y-2 border-t pt-3">
            <h3 className="font-semibold">Backup health</h3>
            {status?.driveSaved && (
              <div className="bg-muted p-3 space-y-2 rounded-xl">
                <h4 className="font-semibold">Google Drive</h4>
                <p className="text-xs">
                  Encrypted copy saved to the Drive folder on your Mac ·{' '}
                  {new Date(status.driveSaved).toLocaleString()}
                </p>
                <Button
                  className="w-full min-h-11"
                  disabled={disabled || !!conflict || status.drivePending}
                  onClick={() =>
                    void run(async () => {
                      await requestDriveBackup()
                      setStatus({ ...(await backupStatus()), checked: Date.now() })
                    })
                  }
                >
                  {status.drivePending ? 'Waiting for Mac…' : 'Back up to Google Drive'}
                </Button>
                <p className="text-xs text-muted-foreground">
                  Your Mac checks every five minutes when awake. Drive for desktop uploads the file. Open
                  Drive to confirm the upload.
                </p>
              </div>
            )}
            {(
              [
                ['Server backup', status?.verified],
                ['Second Restic repository', status?.independent],
              ] as const
            )
              .filter(([name, date]) => name === 'Server backup' || date)
              .map(([name, date]) => (
                <div key={name} className="text-sm">
                  <p>{name}</p>
                  <p className="text-muted-foreground text-xs">
                    {date
                      ? ((status?.checked ?? date) - date > 86400000
                          ? 'Over 24 hours old · '
                          : 'Verified · ') + new Date(date).toLocaleString()
                      : status
                        ? 'No verification reported'
                        : 'Status unavailable'}
                  </p>
                </div>
              ))}
            <p className="text-xs text-muted-foreground">Snapshots below share the server’s disk.</p>
          </section>
          <details>
            <summary className="cursor-pointer">Server snapshots ({backups.length})</summary>
            <p className="my-2 text-xs text-muted-foreground">
              Up to 20 versions on the same server. Restoring checks the snapshot and saves the current
              version first. Keep independent off-site backups too.
            </p>
            {backups.map((item) => (
              <div key={item.id} className="flex items-center justify-between gap-2 border-t py-2">
                <span>
                  {new Date(item.created).toLocaleString()} · {Math.ceil(item.bytes / 1024)} KB
                </span>
                <Button
                  variant="outline"
                  disabled={disabled || !!conflict}
                  onClick={() => {
                    if (confirm('Replace all synced records on all devices with this snapshot?'))
                      void run(async () => {
                        await restoreBackup(item.id)
                        await load()
                      })
                  }}
                >
                  Restore
                </Button>
              </div>
            ))}
          </details>
        </>
      )}
    </section>
  )
}
