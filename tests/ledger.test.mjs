import 'fake-indexeddb/auto'
import test from 'node:test'
import assert from 'node:assert/strict'
import { FolioStore as db } from '../src/lib/store.ts'
import { initLedger, flushLedger } from '../src/lib/sync/index.ts'
import { localDate } from '../src/lib/ledgerMath.ts'
import { validateBackup, readBackup } from '../src/lib/backup.ts'
import { calculate, extractAmount } from '../src/lib/quick.ts'
import { zipSync, strToU8 } from 'fflate'
globalThis.window = Object.assign(new EventTarget(), { setInterval() {} })
globalThis.document = new EventTarget()
globalThis.localStorage = {
  getItem() {
    return null
  },
  removeItem() {},
}
await initLedger()
const account = (id, balance, currency = 'INR') =>
  db.saveAccount({ id, balance, currency, name: id, type: 'bank', color: '#111111' })
const amounts = () => Object.fromEntries(db.getAccounts('all').map((a) => [a.id, a.balance]))
const entry = {
  accountId: 'bank',
  amount: 12.34,
  date: localDate(),
  type: 'expense',
  categoryId: 'cat-food',
  note: 'Meal',
  tags: [],
}
test('no sample data, reversible transfers, atomic validation, profile isolation and recovery', async () => {
  assert.deepEqual(amounts(), {})
  account('bank', 1000)
  account('cash', 20)
  account('foreign', 0, 'USD')
  const transfer = db.saveTransaction({
    ...entry,
    type: 'transfer',
    amount: 200,
    transferToAccountId: 'cash',
  })
  assert.deepEqual(amounts(), { bank: 800, cash: 220, foreign: 0 })
  assert.throws(() => db.saveTransaction({ ...transfer, transferToAccountId: 'foreign' }))
  assert.deepEqual(amounts(), { bank: 800, cash: 220, foreign: 0 })
  db.saveTransaction({ ...transfer, amount: 85, transferToAccountId: 'foreign', receivedAmount: 1 })
  db.setRates({ USD: 85 })
  assert.equal(db.getNetWorthSummary().netWorth, 1020)
  assert.equal(db.getCashflowTrends('1M')[0].net, 0)
  db.deleteTransaction(transfer.id)
  assert.deepEqual(amounts(), { bank: 1000, cash: 20, foreign: 0 })
  assert.throws(() => db.batchAddTransactions([entry, { ...entry, accountId: 'missing' }]))
  assert.equal(db.getTransactions().length, 0)
  db.saveTransaction(entry)
  db.saveFamilyMember({ id: 'other', name: 'Other', relationship: 'other', avatarColor: '#222' })
  db.setActiveMemberId('other')
  account('otherBank', 400)
  db.saveTransaction({ ...entry, accountId: 'otherBank', amount: 25 })
  assert.equal(db.getTransactions().length, 1)
  assert.equal(db.getAccounts().length, 1)
  assert.deepEqual(amounts(), { bank: 987.66, cash: 20, foreign: 0, otherBank: 375 })
  const backup = db.exportFullBackup()
  assert.equal(backup.transactions.length, 2)
  validateBackup(backup)
  assert.throws(() => db.restoreBackup({ ...backup, accounts: [] }))
  assert.throws(() => db.restoreBackup({ ...backup, transactions: [entry] }))
  assert.throws(() =>
    db.restoreBackup({
      ...backup,
      budgets: [{ id: 'a', amount: 4, period: 'monthly', parentBudgetId: 'a' }],
    }),
  )
  const zip = new File([zipSync({ 'folio.json': strToU8(JSON.stringify(backup)) })], 'backup.zip')
  db.restoreBackup(await readBackup(zip))
  await flushLedger()
  assert.equal(db.getTransactions().length, 2)
  assert.equal(db.getCashflowTrends('1M')[0].expenses, 37.34)
  assert.equal(db.getNetWorthHistory('1M')[0].netWorth, 1382.66)
  assert.equal(db.getRates().USD, 85)
  assert.equal(db.getAudit().length, 5)
})
test('calculator and receipt amount extraction', () => {
  assert.equal(calculate('4*(2+1)+8/2'), 16)
  assert.equal(calculate('11/0'), null)
  assert.equal(calculate('4+'), null)
  assert.equal(extractAmount('Store no. 5\nTotal Rs 1,250.50'), 1250.5)
})
