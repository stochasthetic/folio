import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { ask, open, server, issuePairing, checkpoint, inspect, save } from './folio.mjs'
import { merge } from '../src/lib/sync/merge.ts'

const data = (balance, rows) => ({
  folio_default_currency: 'INR',
  folio_transactions: JSON.stringify(rows),
  folio_accounts: JSON.stringify([{ id: 'bank', balance }]),
})
const expense = { accountId: 'bank', amount: 5, id: 'a', type: 'expense' }
const original = data(100, [])
const first = data(95, [expense])
const second = data(95, [{ ...expense, id: 'b' }])

test('two concurrent equal-amount purchases apply twice, idempotent retries once', () => {
  const result = merge(original, first, second)
  assert.equal(JSON.parse(result.folio_accounts)[0].balance, 90)
  assert.equal(JSON.parse(result.folio_transactions).length, 2)
  assert.deepEqual(merge(original, first, first), first)
  assert.equal(merge(original, first, data(102, [])), undefined)
  assert.equal(merge(original, first, data(90, [{ ...expense, amount: 10 }])), undefined)
  assert.equal(merge(first, original, data(90, [{ ...expense, amount: 10 }])), undefined)
})

test('concurrent FX transfers and expenses reconcile both legs', () => {
  const withTarget = (source, balance) => ({
    ...source,
    folio_accounts: JSON.stringify([...JSON.parse(source.folio_accounts), { id: 'target', balance }]),
  })
  const transfer = { ...expense, type: 'transfer', transferToAccountId: 'target', receivedAmount: 12 }
  const right = withTarget(data(100, [{ ...expense, id: 'b', accountId: 'target' }]), 5)
  const result = merge(withTarget(original, 10), withTarget(data(95, [transfer]), 22), right)
  assert.deepEqual(
    JSON.parse(result.folio_accounts).map((a) => a.balance),
    [95, 17],
  )
})

test('pair once, sessions, optimistic concurrency, snapshots, migration payload and recovery', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'folio-spec-'))
  const db = open(dir)
  const origin = 'https://folio.test'
  const app = server(db, origin)
  await new Promise((resolve) => app.listen(0, '127.0.0.1', resolve))
  t.after(() => {
    app.close()
    db.close()
    rmSync(dir, { recursive: true })
  })
  const { request } = await import('node:http')
  const call = (path, method = 'GET', value, cookie = '', from = origin) =>
    new Promise((resolve, reject) => {
      const req = request(
        {
          hostname: '127.0.0.1',
          port: app.address().port,
          path: '/api/folio/' + path,
          method,
          headers: {
            Host: 'folio.test',
            'X-Folio': '1',
            'Content-Type': 'application/json',
            Origin: from,
            cookie,
          },
        },
        (res) => {
          let text = ''
          res.setEncoding('utf8')
          res.on('data', (chunk) => {
            text += chunk
          })
          res.on('end', () =>
            resolve({
              status: res.statusCode,
              cookie: res.headers['set-cookie']?.[0],
              value: text && JSON.parse(text),
            }),
          )
        },
      )
      req.on('error', reject)
      req.end(method === 'GET' ? undefined : JSON.stringify(value))
    })
  assert.equal((await call('health')).status, 200)
  assert.equal((await call('state')).status, 401)
  assert.equal((await call('ai-model')).status, 401)
  assert.equal((await call('backups')).status, 401)
  assert.equal((await call('ask', 'POST', {})).status, 401)
  assert.throws(() => ask({}, 'external:cloud'), { status: 503 })
  assert.throws(() => ask({}, 'qwen3:4b'), { status: 400 })
  const code = issuePairing(db)
  const auth = await call('pair', 'POST', { code })
  assert.equal(auth.status, 204)
  assert.match(auth.cookie, /HttpOnly; SameSite=Strict; Path=\/; Secure/)
  const cookie = auth.cookie.split(';')[0]
  assert.equal((await call('ai-model', 'GET', null, cookie)).status, 200)
  assert.equal((await call('pair', 'POST', { code })).status, 401)
  assert.equal((await call('state', 'GET', null, cookie, 'https://example.org')).status, 403)
  const initial = await call('state', 'PUT', { revision: '', data: original }, cookie)
  assert.equal(initial.status, 200)
  assert.equal((await call('state', 'PUT', { revision: '', data: first }, cookie)).status, 409)
  const { revision } = initial.value
  assert.equal((await call('drive','POST',{revision},cookie)).status,404)
  writeFileSync(join(dir,'drive-saved'),new Date().toISOString())
  assert.equal((await call('drive','POST',{revision:'stale'},cookie)).status,409)
  assert.equal((await call('drive','POST',{revision},cookie)).status,202)
  assert.equal((await call('offsite','GET',null,cookie)).value.drivePending,true)
  assert.equal((await call('interpret','POST',{question:'test',today:'bad',previous:''},cookie)).status,400)
  assert.equal((await call('state?revision=' + revision, 'GET', null, cookie)).status, 204)
  assert.equal((await call('state', 'PUT', { revision, data: { folio_accounts: '{}' } }, cookie)).status, 400)
  const full = { ...first, folio_migration: JSON.stringify({ image: 'z'.repeat(10 * 1024 * 1024) }) }
  const saved = await call('state', 'PUT', { revision, data: full }, cookie)
  assert.equal(saved.status, 200)
  assert.equal((await call('backups', 'POST', saved.value, cookie)).status, 200)
  assert.equal((await call('backups', 'GET', null, cookie)).value.length, 2)
  assert.deepEqual((await call('backups/1', 'GET', null, cookie)).value.data, original)
  const changed = await call(
    'state',
    'PATCH',
    { ...saved.value, changes: { folio_theme: [0, 0, 'ochre'] } },
    cookie,
  )
  assert.equal(changed.status, 200)
  assert.equal((await call('state', 'PATCH', { ...saved.value, changes: {} }, cookie)).status, 409)
  const diff = await call('state?delta=1&revision=' + saved.value.revision, 'GET', null, cookie)
  assert.deepEqual(diff.value.changes, { folio_theme: [0, 0, 'ochre'] })
  assert.equal(
    (await call('state', 'PATCH', { ...changed.value, changes: { folio_theme: [-1, 0, 'bad'] } }, cookie))
      .status,
    400,
  )
  assert.equal((await call('ask', 'POST', { model: 'unauthorized' }, cookie)).status, 400)
  const backup = checkpoint(db)
  assert.throws(() => inspect(backup.replace('bank', 'tank')))
  const restored = open(join(dir, 'test'))
  save(restored, '', inspect(backup))
  assert.equal(checkpoint(restored), backup)
  restored.close()
  assert.equal((await call('disconnect', 'POST', null, cookie)).status, 204)
  assert.equal((await call('state', 'GET', null, cookie)).status, 401)
})
