// The page owns the ledger. Only attempt the queued, revision-guarded write.
// On reopening the page reconciles the server response like any interrupted save.
async function uploadPending() {
  await new Promise((resolve) => setTimeout(resolve, 900))
  const upload = async () => {
    const item = await new Promise((resolve, reject) => {
      const open = indexedDB.open('folio-ledger')
      open.onupgradeneeded = () => open.transaction.abort()
      open.onblocked = () => reject(new Error('Database blocked'))
      open.onerror = () => reject(open.error)
      open.onsuccess = () => {
        const db = open.result
        let result
        try {
          const tx = db.transaction('ledger')
          const read = tx.objectStore('ledger').get('outbox')
          read.onsuccess = () => {
            result = read.result
          }
          read.onerror = () => reject(read.error)
          tx.oncomplete = () => {
            db.close()
            resolve(result)
          }
          tx.onerror = () => {
            db.close()
            reject(tx.error ?? new Error('Read failed'))
          }
          tx.onabort = () => {
            db.close()
            reject(tx.error ?? new Error('Read aborted'))
          }
        } catch (err) {
          db.close()
          reject(err)
        }
      }
    })
    if (!item?.revision) return
    const res = await fetch('/api/folio/state', {
      method: 'PATCH',
      redirect: 'error',
      credentials: 'same-origin',
      headers: { 'X-Folio': '1', 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(30000),
      body: JSON.stringify(item),
    })
    if (res.status >= 500 || res.status === 429) throw new Error('Retry upload')
    for (const client of await self.clients.matchAll({ type: 'window' }))
      client.postMessage('folio-reconcile')
  }
  const lockOptions =
    typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
      ? { signal: AbortSignal.timeout(45000) }
      : {}
  if (navigator.locks) await navigator.locks.request('folio-exchange', lockOptions, upload)
  else await upload()
}
let active
function runUpload() {
  active ??= uploadPending().finally(() => {
    active = undefined
  })
  return active
}
self.addEventListener('sync', (event) => {
  if (event.tag === 'folio-upload') event.waitUntil(runUpload())
})
self.addEventListener('message', (event) => {
  if (
    event.data === 'folio-upload' &&
    event.source?.url &&
    new URL(event.source.url).origin === self.location.origin
  )
    event.waitUntil(runUpload().catch(() => {}))
})
