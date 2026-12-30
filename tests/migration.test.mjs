import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { zipSync, strToU8 } from 'fflate'
import { planMigration, finalizeMigration } from '../src/lib/migration/plan.ts'
import { originalFile } from '../src/lib/migration/source.ts'
import { validateBackup } from '../src/lib/backup.ts'

const hash = (bytes) => createHash('sha256').update(bytes).digest('hex')
const stamp = '2025-09-01T18:00:00.000'
const image = new Uint8Array([0xff, 0xd8, 0xff, 0xd9])
function fixture(overrides = {}) {
  const data = {
    backupVersion: 4,
    users: [{ uuid: 'person', name: 'Example', currency: 'INR' }],
    accounts: [
      { uuid: 'cash', type: 1, name: 'Cash', amount: 1000 },
      { uuid: 'card', type: 0, name: 'Card', amount: -100 },
    ],
    categories: [{ uuid: 'food', name: 'Food', type: 0 }],
    transactions: [
      {
        uuid: 'shopping',
        type: 0,
        account: 'cash',
        name: 'Bread',
        category: 'food',
        amount: 10,
        createdAt: stamp,
      },
      { uuid: 'payment', type: 2, fromAccount: 'cash', toAccount: 'card', amount: 45.91, createdAt: stamp },
    ],
    netWorthHistory: [{ currency: 'INR', snapshots: [{ month: stamp, liquid: 890, assets: 0 }] }],
    ...overrides,
  }
  const checksum = { algorithm: 'SHA-256', value: hash(JSON.stringify(data)) }
  return JSON.stringify({ ...data, checksum })
}
const json = (text) => new File([text], 'paisa.json')
const header = 'date,category,account,amount_inr,note\r\n'
const wallet = new File(
  [header + '"Sep 1, 2025",Food,Cash,-10,"Bread, toast"\r\n"Aug 1, 2024",Gift,Bank,100,Gift\r\n'],
  'wallet.csv',
)

test('replays both sides once, rejects implicit deduplication and keeps Wallet out of net worth', async () => {
  const plan = await planMigration(json(fixture()), wallet)
  const first = finalizeMigration(plan, [])
  assert.equal(first.transactions.length, 4)
  assert.equal(plan.matches.length, 1)
  assert.equal(plan.matches[0].walletRow.note, 'Bread, toast')
  assert.equal(first.accounts[0].balance, 944.09)
  assert.equal(first.accounts[1].balance, -54.09)
  assert.equal(first.accounts.filter((a) => !a.excluded).length, 2)
  assert.equal(first.migration.reconciliation.liquid, 890)
  assert.equal(first.transactions.find((t) => t.id === 'payment').transferToAccountId, 'card')
  const accepted = finalizeMigration(plan, ['wallet-row-2'])
  assert.equal(accepted.transactions.length, 3)
  assert.throws(() => finalizeMigration(plan, ['wallet-row-3']), /Unknown duplicate/)
  assert.deepEqual(first, finalizeMigration(plan, []))
  validateBackup(JSON.parse(JSON.stringify(accepted)))
})

test('preserves ZIP media and produces byte-identical archived originals', async () => {
  const data = fixture({
    images: [{ parentId: 'shopping', filePath: 'images/pic.jpg', sha256: hash(image) }],
  })
  const bytes = zipSync({ 'backup.json': strToU8(data), 'images/pic.jpg': image })
  const plan = await planMigration(new File([bytes], 'test.zip'), wallet)
  assert.equal(plan.draft.transactions[0].attachments[0].type, 'image/jpeg')
  assert.deepEqual(originalFile(plan.archive.source), bytes)
  assert.deepEqual(originalFile(plan.archive.wallet), new Uint8Array(await wallet.arrayBuffer()))
  validateBackup(finalizeMigration(plan, []))
  await assert.rejects(planMigration(json(data)), /Missing or damaged/)
})

test('rejects corrupt checksums, broken transfers, malformed calendar dates and invalid Wallet amounts', async () => {
  await assert.rejects(planMigration(json(fixture().replace('Bread', 'Milk'))), /checksum/)
  const bad = fixture({
    transactions: [
      { uuid: 't', type: 2, fromAccount: 'cash', toAccount: 'lost', amount: 1, createdAt: stamp },
    ],
  })
  await assert.rejects(planMigration(json(bad)), /account/)
  await assert.rejects(
    planMigration(json(fixture()), new File([header + '2025-02-31,Food,Cash,-12,Milk'], 'test.csv')),
    /date/,
  )
  await assert.rejects(
    planMigration(json(fixture()), new File([header + '2025-03-01,Food,Cash,nan,Milk'], 'test.csv')),
    /row 2/,
  )
})

test('Paisa budget assignment mode survives migration independently of rollover', async () => {
  const budgets = [0, 1].map(mode=>({uuid:'mode-'+mode, name:'Budget', amount:500, period:2, mode, isRolling:true}))
  const plan = await planMigration(json(fixture({budgets})), wallet)
  assert.deepEqual(finalizeMigration(plan, []).budgets.map(b=>b.manual), [false,true])
})
