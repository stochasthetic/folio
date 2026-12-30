import test from 'node:test'
import assert from 'node:assert/strict'
import { resolveQuestion, period } from '../src/lib/chat.ts'
const now = new Date(2026, 11, 29)
const parse = (q, last = null) => resolveQuestion(q, last, ['Cash'], ['Living expenses'], now)
test('deterministic merchant and follow-up date resolution', () => {
  const p = parse('How much did I spend at Sample Cafe last month?')
  assert.deepEqual(p, {
    action: 'spend',
    from: '2026-11-01',
    to: '2026-11-30',
    filter: 'sample cafe',
    account: '',
  })
  assert.deepEqual(parse('What about last year?', p), { ...p, from: '2025-01-01', to: '2025-12-31' })
  assert.equal(parse('How much did I spend on Swiggy in January 2026?').filter, 'swiggy')
  assert.equal(parse('How much did I spend this month?').action, 'spend')
  assert.equal(parse('Show my biggest spending categories this month').action, 'categories')
  assert.equal(parse('How much is left in my Living expenses budget?').filter, 'Living expenses')
  assert.equal(parse('How much is left in my budgets?').action, 'budgets')
  assert.equal(parse('Top categories last month').action, 'categories')
  assert.equal(parse('Show my bank balances').action, 'accounts')
  assert.equal(parse('How about Swiggy?', p).filter, 'swiggy')
  assert.equal(period('last month', new Date(2024, 2, 31)).to, '2024-02-29')
  assert.throws(() => period('2026-02-30', now))
})
