import test from 'node:test'
import assert from 'node:assert/strict'
import { matchesTransaction } from '../src/lib/search.ts'
const item = { amount: 240, note: 'Lunch • team outing', payee: 'Cafe', place: 'Downtown', tags: ['Office'] }
test('transaction search accepts amount formatting, descriptions, people, tags, and both accounts', () => {
  for (const q of ['240', '₹240.00', ' TEAM OUTING ', 'cafE', 'office', 'Downtown', 'Food', 'Everyday', 'Cash'])
    assert.ok(matchesTransaction(item, q, 'Food', 'Everyday Cash'), q)
  assert.ok(matchesTransaction({ ...item, amount: 123456.78 }, '₹1,23,456.78'))
  assert.ok(matchesTransaction({ ...item, receivedAmount: 8500 }, '8,500.00'))
  assert.ok(!matchesTransaction(item, '2400'))
  assert.ok(!matchesTransaction(item, 'rent'))
})
