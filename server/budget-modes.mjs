// Restore the assignment mode omitted by the previous importer. Pass only
// the source budgets array on stdin. Dry run unless --apply is present.
import { open, save } from './folio.mjs'
import { text } from 'node:stream/consumers'
import assert from 'node:assert/strict'
const source = JSON.parse(await text(process.stdin))
const db = open(process.env.FOLIO_DIR)
const { revision, data: original } = db.prepare('select revision,data from ledger').get()
const data = JSON.parse(original)
const budgets = JSON.parse(data.folio_budgets)
assert(source.length > 0 && new Set(source.map((b) => b.uuid)).size === source.length)
let changed = 0
for (const row of source) {
  const budget = budgets.find((b) => b.id === row.uuid)
  assert(
    budget &&
      budget.created === row.createdAt &&
      budget.updated === row.updatedAt &&
      budget.amount === row.amount,
    'Budget changed since import',
  )
  assert([0, 1].includes(row.mode))
  if (budget.manual !== undefined) continue
  budget.manual = row.mode === 1
  changed++
}
console.log({ matched: source.length, changed, manual: budgets.filter((b) => b.manual).length })
if (changed && process.argv.includes('--apply')) {
  data.folio_budgets = JSON.stringify(budgets)
  save(db, revision, data)
  const stored = JSON.parse(db.prepare('select data from ledger').get().data)
  assert(
    Object.keys(data).every((k) => data[k] === stored[k]),
    'Unexpected ledger changes',
  )
  console.log('Verified all ledger keys, including unchanged accounts and transactions.')
}
