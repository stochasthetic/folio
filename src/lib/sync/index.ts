import { delta, applyDelta } from '../../../server/delta.mjs'
import { merge, type Data } from './merge.ts'

export const browserOnly = import.meta.env?.MODE === 'browser'

type Remote = { revision: string; data: Data }
type State = {
  data: Data
  base: Remote
  linked: boolean
  lastSync?: number
  member?: string
}
const start: State = { data: {}, base: { revision: '', data: {} }, linked: false }
let state = start
let db: IDBDatabase
let broadcast: BroadcastChannel | undefined
let version = 0
let scheduled = false
let writing: Promise<void> = Promise.resolve()
let fatal = ''
let conflict: Remote | undefined
let syncRequest: Promise<void> | undefined
let timer: number | undefined
let notice = ''
let busy = false
let pending = 0
let online = typeof navigator !== 'undefined' && navigator.onLine
const listeners = new Set<() => void>()
let seq = 0
const changed = () => {
  seq++
  listeners.forEach((listener) => listener())
}
export const subscribe = (fn: () => void) => {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}
export const snapshot = () => seq
const dirty = () => !equal(state.data, state.base.data)
const equal = (a: Data, b: Data) =>
  Object.keys(a).length === Object.keys(b).length && Object.keys(a).every((key) => a[key] === b[key])
export const syncInfo = () => ({
  linked: state.linked,
  initialPull: state.linked && !state.base.revision && !state.lastSync && !state.data.folio_transactions,
  lastSync: state.lastSync,
  dirty: dirty(),
  busy,
  fatal,
  conflict,
  notice,
  online,
  pending,
})

function refresh() {
  window.dispatchEvent(new Event('folio-ledger-refresh'))
  const code = state.data.folio_default_currency?.replace(/"/g, '') || 'INR'
  window.dispatchEvent(new CustomEvent('folio-currency-change', { detail: code }))
}

function transaction(mode: IDBTransactionMode) {
  return db.transaction('ledger', mode, { durability: 'strict' })
}

function read(): Promise<{ version: number; state: State } | undefined> {
  return new Promise((resolve, reject) => {
    const tx = transaction('readonly')
    const req = tx.objectStore('ledger').get('current')
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
    tx.onabort = () => reject(tx.error ?? new Error('Local storage read was interrupted.'))
  })
}

// One durable IndexedDB transaction for all changes made by a single store
// operation. Detect stale tabs before writing, even without BroadcastChannel.
function commit(value: State): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = transaction('readwrite')
    const store = tx.objectStore('ledger')
    const req = store.get('version')
    tx.onabort = () => reject(tx.error ?? new Error('Another tab saved changes first.'))
    tx.oncomplete = () => {
      version++
      broadcast?.postMessage(version)
      resolve()
    }
    req.onsuccess = () => {
      if ((req.result ?? 0) !== version) {
        tx.abort()
        return
      }
      if (value.linked && value.base.revision && !equal(value.base.data, value.data)) {
        store.put({ revision: value.base.revision, changes: delta(value.base.data, value.data) }, 'outbox')
      } else store.delete('outbox')
      store.put(version + 1, 'version')
      store.put({ version: version + 1, state: value }, 'current')
    }
  })
}

function requestRetry() {
  if (!state.linked || !state.base.revision || fatal || conflict || !navigator.serviceWorker?.controller)
    return
  navigator.serviceWorker.controller.postMessage('folio-upload')
  void navigator.serviceWorker.ready
    .then((reg) => {
      const manager = (reg as ServiceWorkerRegistration & { sync?: { register(tag: string): Promise<void> } })
        .sync
      return manager?.register('folio-upload')
    })
    .catch(() => {}) // foreground retries also work on browsers without background sync
}

function scheduleSync(delay = 150) {
  if (browserOnly || !state.linked || !online || conflict || fatal) return
  window.clearTimeout(timer)
  timer = window.setTimeout(() => void syncNow(), delay)
}

function persist(value: State) {
  if (fatal) throw new Error(fatal)
  state = value
  if (!scheduled) {
    scheduled = true
    pending++
    queueMicrotask(() => {
      scheduled = false
      const batch = state
      writing = writing
        .then(async () => {
          if (!fatal) await commit(batch)
        })
        .catch((error) => {
          fatal =
            'Changes have not been saved. ' +
            String(error.message ?? error) +
            ' Download a recovery copy before reloading.'
        })
        .finally(() => {
          pending--
          changed()
          if (dirty() && !pending) {
            requestRetry()
            scheduleSync()
          }
        })
    })
  }
  changed()
}

export async function flushLedger() {
  do {
    await Promise.resolve()
    await writing
  } while (scheduled || pending)
  if (fatal) throw new Error(fatal)
}

const localKey = 'folio_active_member'
const preferences = [
  'theme',
  'privacy_mode',
  'collapsed_sections',
  'nav',
  'language',
  'account_layout',
  'home_order',
]
const hasLedger = (data: Data) => Object.keys(data).some((key) => !preferences.includes(key.slice(6)))
export const ledger = {
  getItem(key: string) {
    return (key === localKey ? state.member : state.data[key]) ?? null
  },
  setItem(key: string, value: string) {
    if (!/^folio_[a-zA-Z0-9_-]+$/.test(key)) throw new Error('Invalid ledger key')
    if (this.getItem(key) === value) return
    persist(
      key === localKey ? { ...state, member: value } : { ...state, data: { ...state.data, [key]: value } },
    )
  },
  removeItem(key: string) {
    if (this.getItem(key) == null) return
    const data = { ...state.data }
    delete data[key]
    persist(key === localKey ? { ...state, member: undefined } : { ...state, data })
  },
  keys() {
    return [...Object.keys(state.data), ...(state.member ? [localKey] : [])]
  },
}

async function readTab() {
  if (pending || fatal) return
  const row = await read()
  if (row && row.version > version && !pending && !fatal) {
    const different = !equal(row.state.data, state.data) || row.state.member !== state.member
    version = row.version
    state = row.state
    conflict = undefined
    changed()
    if (different) refresh()
  }
}

export async function initLedger() {
  db = await new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open('folio-ledger', 1)
    req.onupgradeneeded = () => req.result.createObjectStore('ledger')
    req.onerror = () => reject(req.error)
    req.onblocked = () => reject(new Error('Close other Folio tabs and retry.'))
    req.onsuccess = () => {
      const opened = req.result
      opened.onversionchange = () => {
        opened.close()
        if (!fatal) {
          fatal =
            'Local storage changed in another tab. Download a recovery copy before reloading.'
          changed()
        }
      }
      resolve(opened)
    }
  })
  const row = await read()
  if (row) {
    version = row.version
    state = row.state
  } else {
    // Import exactly once, without copying unrelated app settings or credentials.
    const keys = [
      'accounts',
      'transactions',
      'categories',
      'holdings',
      'budgets',
      'subscriptions',
      'account_types',
      'user_profile',
      'default_currency',
      'templates',
      'debts',
      'family_members',
      'active_member',
      'goals',
      'overview_widgets',
      ...preferences,
    ].map((s) => 'folio_' + s)
    const data: Data = {}
    for (const key of keys) {
      const val = localStorage.getItem(key)
      if (val !== null) {
        if (key !== 'folio_default_currency' && !preferences.includes(key.slice(6))) JSON.parse(val)
        data[key] = val
      }
    }
    const member = data[localKey]
    delete data[localKey]
    persist({ ...state, data, member })
    await flushLedger()
    for (const key of keys) localStorage.removeItem(key)
  }
  if ('BroadcastChannel' in window) {
    broadcast = new BroadcastChannel('folio-ledger')
    broadcast.onmessage = () => void readTab()
  }
  navigator.serviceWorker?.addEventListener('message', (e) => {
    if (e.data === 'folio-reconcile') scheduleSync(0)
  })
  window.addEventListener('online', () => {
    online = true
    changed()
    scheduleSync(0)
  })
  window.addEventListener('offline', () => {
    online = false
    changed()
  })
  window.addEventListener('beforeunload', (e) => {
    if (pending || fatal) {
      e.preventDefault()
      e.returnValue = true
    }
  })
  const wake = async () => {
    if (!document.hidden) {
      await readTab()
      scheduleSync(0)
    }
  }
  document.addEventListener('visibilitychange', wake)
  window.addEventListener('pageshow', wake)
  window.setInterval(wake, 30000)
  // Only request automatic owner pairing on a clean browser installation.
  if (!browserOnly && !row && !hasLedger(state.data) && typeof location !== 'undefined' && navigator.onLine) {
    await pair('').catch(() => undefined)
  }
  scheduleSync(0)
}

async function api(path: string, method = 'GET', payload?: unknown) {
  if (browserOnly) throw new Error('Server features are disabled in this browser edition.')
  const response = await fetch('/api/folio/' + path, {
    method,
    cache: 'no-store',
    credentials: 'same-origin',
    redirect: 'error',
    headers: { 'X-Folio': '1', 'Content-Type': 'application/json' },
    body: payload === undefined ? undefined : JSON.stringify(payload),
    signal: AbortSignal.timeout(['ask', 'interpret'].includes(path) ? 95000 : 45000),
  })
  if (response.status === 204) return null
  if (response.status === 401) throw new Error('Pair this device again to resume sync.')
  if (path === 'interpret' && !response.ok)
    throw new Error(
      response.status === 422
        ? 'Try naming one merchant or category and a date range.'
        : 'Local AI is unavailable. Check the server connection and try again.',
    )
  if (path === 'ask' && response.status === 503) throw new Error('Local AI is disabled on this server.')
  if (path === 'ask' && response.status === 400)
    throw new Error('Shorten the question or reduce the summary size.')
  if (path === 'ask' && !response.ok)
    throw new Error('Local AI is unavailable. Check the model on the server.')
  if (response.status === 409) throw new Error('Server changed. Sync again before continuing.')
  if (response.status === 413)
    throw new Error('Ledger exceeds the server size limit. Reduce large attachments.')
  if (!response.ok || !response.headers.get('content-type')?.includes('application/json'))
    throw new Error('Folio server unavailable. Local changes will stay on this device.')
  return response.json()
}

export async function pair(code: string) {
  await api('pair', 'POST', { code: code.trim() })
  persist({ ...state, linked: true })
  await flushLedger()
  await navigator.storage?.persist?.().catch(() => false)
  await syncNow()
}

export async function disconnect() {
  await api('disconnect', 'POST')
  conflict = undefined
  persist({ ...state, linked: false })
  await flushLedger()
  notice = ''
  changed()
}

async function exchange() {
  await flushLedger()
  const sent = state
  const resultData = await api('state?delta=1&revision=' + encodeURIComponent(sent.base.revision))
  const remote: Remote | null = resultData?.changes
    ? { revision: resultData.revision, data: applyDelta(sent.base.data, resultData.changes) }
    : resultData
  if (state !== sent) {
    scheduleSync()
    return
  }
  if (remote) {
    // A fresh browser can pull a populated vault. Never overwrite an unrelated
    // local ledger at pairing time or silently accept a reset server.
    const data = equal(sent.data, remote.data)
      ? sent.data
      : !remote.revision && sent.base.revision
        ? undefined
        : !dirty() || (!sent.base.revision && !hasLedger(sent.data))
          ? remote.data
          : !sent.base.revision && !hasLedger(remote.data)
            ? sent.data
            : sent.base.revision
              ? merge(sent.base.data, sent.data, remote.data)
              : undefined
    if (!data) {
      conflict = remote
      return
    }
    persist({ ...sent, data, base: remote, lastSync: Date.now() })
    if (!equal(sent.data, data)) refresh()
    await flushLedger()
  }
  if (!dirty() || !state.linked) return
  const upload = state
  const revision = upload.base.revision
  const result = revision
    ? await api('state', 'PATCH', { revision, changes: delta(upload.base.data, upload.data) })
    : await api('state', 'PUT', { revision, data: upload.data })
  // Local edits made while uploading are still dirty against the acknowledged version.
  if (state.linked && state.base.revision === upload.base.revision) {
    persist({ ...state, base: { data: upload.data, revision: result.revision }, lastSync: Date.now() })
    await flushLedger()
  }
}

export function syncNow() {
  if (syncRequest) return syncRequest
  if (!state.linked || fatal || conflict || !online) return Promise.resolve()
  busy = true
  notice = ''
  const lockOptions =
    typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
      ? { signal: AbortSignal.timeout(60000) }
      : {}
  const run = navigator.locks
    ? navigator.locks.request('folio-exchange', lockOptions, async () => {
        await readTab()
        if (state.linked && !conflict && !fatal) await exchange()
      })
    : exchange()
  syncRequest = run
    .catch((error) => {
      notice =
        error?.name === 'TimeoutError' || error?.name === 'AbortError'
          ? 'Another Folio tab is busy with sync. Close other Folio tabs and retry.'
          : error.message || 'Unable to connect. Changes remain here.'
    })
    .finally(() => {
      busy = false
      syncRequest = undefined
      changed()
    })
  changed()
  return syncRequest
}

export async function resolveConflict(useServer: boolean) {
  if (!conflict) return
  const data = useServer ? conflict.data : state.data
  persist({ ...state, data, base: conflict })
  conflict = undefined
  refresh()
  await flushLedger()
  await syncNow()
}

export type Backup = { id: number; created: number; bytes: number }
export const backupStatus = async (): Promise<{
  verified: number | null
  independent?: number | null
  driveSaved?: number | null
  drivePending?: boolean
}> => api('offsite')
export const listBackups = (): Promise<Backup[]> => api('backups')
export async function requestDriveBackup() {
  await flushLedger()
  await syncNow()
  await flushLedger()
  if (!state.linked || dirty() || notice || conflict || fatal || !online || !state.base.revision)
    throw new Error('Wait for sync before requesting a Drive backup.')
  await api('drive', 'POST', { revision: state.base.revision })
}
export async function backupNow() {
  await syncNow()
  if (dirty() || notice || conflict || fatal || !online)
    throw new Error('Sync all changes before backing up.')
  const current = state
  const row = await api('backups', 'POST', { revision: current.base.revision })
  if (current !== state) throw new Error('Newer changes pending. Back up again.')
  return row
}
export async function restoreBackup(id: number) {
  const sent = state
  const remote: Remote = await api('backups/' + id)
  await backupNow()
  if (sent !== state) throw new Error('Ledger changed. Please retry.')
  persist({ ...state, data: remote.data })
  await flushLedger()
  refresh()
  await syncNow()
}
export function recoveryCopy(remote = false) {
  const data = remote ? conflict?.data : state.data
  const url = URL.createObjectURL(
    new Blob([JSON.stringify({ format: 'folio-recovery-v1', data })], { type: 'application/json' }),
  )
  const a = document.createElement('a')
  a.href = url
  a.download = 'folio-' + (remote ? 'server' : 'device') + '-' + Date.now() + '.json'
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 30000)
}

export function interpret(question: string, today: string, previous: string) {
  if (!state.linked) throw new Error('Pair Folio to use the local model.')
  return api('interpret', 'POST', { question, today, previous })
}
export async function localModels(): Promise<{ provider?: string; model: string | null; models: string[] }> {
  if (!state.linked) throw new Error('Pair this device first.')
  const config = await api('ai-model')
  return { ...config, models: config.models ?? [config.model].filter(Boolean) }
}

export async function askLocal(question: string, summary: string, model?: string): Promise<string> {
  if (!state.linked) throw new Error('Pair this device with your Folio server in Settings first.')
  return (await api('ask', 'POST', { question, summary, model })).answer
}
