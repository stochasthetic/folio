import 'fake-indexeddb/auto'
import test from 'node:test'
import assert from 'node:assert/strict'
import { FolioStore as db } from '../src/lib/store.ts'
import { initLedger, flushLedger } from '../src/lib/sync/index.ts'
import { localDate } from '../src/lib/ledgerMath.ts'

globalThis.window = Object.assign(new EventTarget(), { setInterval() {} })
globalThis.document = new EventTarget()
globalThis.localStorage = {
  getItem() {
    return null
  },
  removeItem() {},
}

await initLedger()

test('Pending Splits accounting, default repayment account, edit conversion, legacy settlement, and Settle All per person', async () => {
  const card = db.saveAccount({ id: 'card', name: 'Example Card', type: 'credit', currency: 'INR', balance: -1000, color: '#8B5CF6' })
  const checking = db.saveAccount({ id: 'checking', name: 'Checking', type: 'bank', currency: 'INR', balance: 5000, color: '#0D9488' })
  db.saveUserProfile({ splitRepaymentAccountId: checking.id })

  const bal = (id) => db.getAccounts('all').find((a) => a.id === id)?.balance
  const pending = () => db.ensurePendingSplitsAccount('INR')

  // 1. Split Rs 400 Lunch equally with Alex on Example Card
  const lunch = db.saveSplitTransaction(
    {
      accountId: card.id,
      categoryId: 'cat-food',
      type: 'expense',
      amount: 400,
      date: localDate(),
      note: 'Lunch',
      tags: [],
    },
    [{ contactName: 'Alex', amount: 200, note: 'Bill split share (₹400.00 bill)' }],
  )
  assert.equal(lunch.amount, 200)
  assert.equal(lunch.type, 'expense')
  assert.equal(bal(card.id), -1400) // -1000 - 200 - 200
  assert.equal(bal(pending().id), 200)
  assert.equal(bal(checking.id), 5000) // untouched until repaid
  assert.equal(db.getTransactions('all').filter((t) => t.type === 'income').length, 0)

  const alexDebts1 = db.getDebts('all')
  assert.equal(alexDebts1.length, 1)
  assert.equal(alexDebts1[0].sourceAccountId, pending().id)
  assert.equal(alexDebts1[0].repaymentAccountId, checking.id)
  assert.ok(alexDebts1[0].splitTransferId)

  // 2. Refuse splitting out of Pending Splits itself or settling into Pending Splits itself
  assert.throws(() =>
    db.saveSplitTransaction(
      { accountId: pending().id, categoryId: 'cat-food', type: 'expense', amount: 100, date: localDate(), note: 'Bad', tags: [] },
      [{ contactName: 'Alex', amount: 50, note: '' }],
    ),
  )
  assert.throws(() => db.recordDebtPayment(alexDebts1[0].id, 200, 'Bad', pending().id))

  // 3. Bill paid entirely for friends (yourShare === 0) creates no Rs 0 expense
  const beforeCount = db.getTransactions('all').length
  db.saveSplitTransaction(
    { accountId: card.id, categoryId: 'cat-food', type: 'expense', amount: 150, date: localDate(), note: 'Snacks', tags: [] },
    [{ contactName: 'alex', amount: 150, note: 'Full share' }],
  )
  const afterTxs = db.getTransactions('all')
  assert.equal(afterTxs.length, beforeCount + 1) // only the transfer, no Rs 0 expense
  assert.equal(bal(card.id), -1550)
  assert.equal(bal(pending().id), 350)

  // 4. Another friend Sam owes Rs 100
  db.saveSplitTransaction(
    { accountId: card.id, categoryId: 'cat-food', type: 'expense', amount: 200, date: localDate(), note: 'Coffee', tags: [] },
    [{ contactName: 'Sam', amount: 100, note: 'Half share' }],
  )
  assert.equal(bal(card.id), -1750)
  assert.equal(bal(pending().id), 450)

  // 5. Settle ALL pending items for Alex in one click (case-insensitive) -> single Rs 350 transfer to Checking
  const settled = db.settleAllForContact('ALEX', 'INR', checking.id)
  assert.equal(settled.count, 2)
  assert.equal(settled.totalLent, 350)
  assert.equal(settled.transactions.length, 1) // ONE combined bank transfer!
  assert.equal(settled.transactions[0].type, 'transfer')
  assert.equal(settled.transactions[0].amount, 350)
  assert.equal(settled.transactions[0].accountId, pending().id)
  assert.equal(settled.transactions[0].transferToAccountId, checking.id)
  assert.equal(bal(checking.id), 5350) // 5000 + 350
  assert.equal(bal(pending().id), 100) // only Sam left
  assert.equal(bal(card.id), -1750) // unchanged
  assert.equal(db.getTransactions('all').filter((t) => t.type === 'income').length, 0)
  assert.equal(db.getDebts('all').filter((d) => !d.settled).length, 1)
  assert.equal(db.getDebts('all').find((d) => !d.settled)?.contactName, 'Sam')

  // 6. Legacy debt (no sourceAccountId) still settles as income without touching Pending Splits
  const legacy = db.saveDebt({
    contactName: 'OldFriend',
    type: 'lent',
    amount: 50,
    currency: 'INR',
    date: localDate(),
  })
  db.recordDebtPayment(legacy.id, 50, 'Old repayment', checking.id)
  assert.equal(bal(pending().id), 100) // unchanged
  assert.equal(bal(checking.id), 5400) // +50 income
  assert.ok(db.getCategories().some((c) => c.id === 'settlement-income'))

  // 7. Editing an existing unsplit Rs 400 expense with peerDebts converts it cleanly
  const existing = db.saveTransaction({
    accountId: card.id,
    categoryId: 'cat-food',
    type: 'expense',
    amount: 400,
    date: localDate(),
    note: 'Legacy Lunch',
    tags: [],
  })
  assert.equal(bal(card.id), -2150)
  const converted = db.saveSplitTransaction(
    { ...existing },
    [{ contactName: 'Jo', amount: 200, note: 'Half share' }],
  )
  assert.equal(converted.id, existing.id)
  assert.equal(converted.amount, 200)
  assert.equal(bal(card.id), -2150) // STILL exact -2150!
  assert.equal(bal(pending().id), 300) // 100 + 200

  await flushLedger()
})
