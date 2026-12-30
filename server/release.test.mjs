import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { mkdtempSync, rmSync } from 'node:fs'
import { open, save } from './folio.mjs'
import { insights } from './insights.mjs'
import { delta, applyDelta } from './delta.mjs'

test('one expense sends a small delta and preserves exact JSON', () => {
  const base = {
    folio_theme: 'xyz',
    folio_transactions: JSON.stringify([{ note: '☀️', attachment: 'z'.repeat(3700000) }]),
  }
  const next = { folio_transactions: '[{"id":"a"},' + base.folio_transactions.slice(1), folio_language: 'en' }
  const changes = delta(base, next)
  assert.ok(JSON.stringify(changes).length < 150)
  assert.deepEqual(applyDelta(base, changes), next)
  assert.deepEqual(applyDelta(next, delta(next, base)), base)
  assert.throws(() => applyDelta(base, JSON.parse('{"__proto__":[0,0,"bad"]}')))
})
test('transaction summaries exclude transfers, foreign currency and identifying text', () => {
  const row = { type: 'expense', date: '2026-12-01', note: 'Private', amount: 10.02, currency: 'INR' }
  const result = insights(
    [row, { ...row, type: 'transfer' }, { ...row, currency: 'USD' }, { ...row, note: 'other' }],
    { currency: 'INR', search: 'private', from: '2026-12-01', to: '2026-12-31' },
  )
  assert.equal(result.count, 1)
  assert.equal(result.excluded, 1)
  assert.equal(result.expenses, 10.02)
  assert.ok(!JSON.stringify(result).toLowerCase().includes('private'))
})
test('MCP is read-only by default, proposals never write the ledger and approval requires a terminal', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'folio-mcp-'))
  const db = open(dir)
  t.after(() => {
    db.close()
    rmSync(dir, { recursive: true })
  })
  const { revision } = save(db, '', {
    folio_accounts: JSON.stringify([
      { id: 'a', type: 'cash', currency: 'INR', balance: 100, accountNumber: 'secret' },
    ]),
    folio_categories: JSON.stringify([{ id: 'c', type: 'expense' }]),
    folio_transactions: '[]',
  })
  const run = (args, input) =>
    spawnSync(process.execPath, ['server/mcp.mjs', ...args], {
      input,
      env: { ...process.env, FOLIO_DIR: dir },
      encoding: 'utf8',
    })
  const invoke = (method, params = {}, args = []) => {
    const r = run(args, JSON.stringify({ id: 1, jsonrpc: '2.0', method, params }) + '\n')
    assert.equal(r.status, 0, r.stderr)
    return JSON.parse(r.stdout).result
  }
  assert.equal(invoke('tools/list').tools.length, 5)
  assert.ok(!JSON.stringify(invoke('tools/call', { name: 'accounts' })).includes('secret'))
  const params = {
    name: 'propose_create',
    arguments: { accountId: 'a', categoryId: 'c', date: '2026-12-29', amount: 5 },
  }
  assert.ok(invoke('tools/call', params).isError)
  const plan = JSON.parse(invoke('tools/call', params, ['serve', '--allow-proposals']).content[0].text)
  assert.equal(plan.balance, 95)
  assert.notEqual(run(['approve', plan.id], 'approve ' + plan.id.slice(-6) + '\n').status, 0)
  assert.equal(db.prepare('SELECT revision FROM ledger').get().revision, revision)
  assert.throws(() =>
    save(db, revision, {}, () => {
      throw Error('audit failed')
    }),
  )
  assert.equal(db.prepare('SELECT revision FROM ledger').get().revision, revision)
})

test('alternate local provider receives only the configured chat payload', async (t) => {
  const { createServer } = await import('node:http')
  const { ask } = await import('./folio.mjs')
  const server = createServer(async (req, res) => {
    let input = ''
    for await (const chunk of req) input += chunk
    const body = JSON.parse(input)
    if (req.url === '/v1/chat/completions' && body.model === 'local-test' && body.messages.length === 2)
      res.end(JSON.stringify({ choices: [{ message: { content: 'OK' } }] }))
    else {
      res.writeHead(400)
      res.end()
    }
  })
  await new Promise((done) => server.listen(0, '127.0.0.1', done))
  const original = { ...process.env }
  t.after(() => {
    server.close()
    for (const k of ['FOLIO_CHAT_PORT', 'FOLIO_CHAT_MODEL', 'FOLIO_AI_PROVIDER'])
      if (original[k] === undefined) delete process.env[k]
      else process.env[k] = original[k]
  })
  process.env.FOLIO_CHAT_PORT = String(server.address().port)
  process.env.FOLIO_CHAT_MODEL = 'local-test'
  process.env.FOLIO_AI_PROVIDER = 'local-chat'
  assert.deepEqual(await ask({ question: 'Test', summary: '{}' }), { answer: 'OK' })
})
