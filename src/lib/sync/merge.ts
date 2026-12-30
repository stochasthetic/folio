// Never apply last-write-wins to financial data. Concurrent edits to the same
// record require review, except account changes explained by journal entries.
export type Data = Record<string, string>
type Row = { id: string; [key: string]: unknown }
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

function records(raw?: string): Row[] | undefined {
  if (raw !== undefined && !raw.trimStart().startsWith('[')) return
  const rows = JSON.parse(raw ?? '[]')
  if (!Array.isArray(rows) || rows.some((r) => !r || typeof r.id !== 'string')) return
  if (new Set(rows.map((r) => r.id)).size !== rows.length) return
  return rows
}

function union(
  before: Row[],
  left: Row[],
  right: Row[],
  accountMerge?: (b: Row, l: Row, r: Row) => Row | undefined,
) {
  const base = new Map(before.map((row) => [row.id, row]))
  const local = new Map(left.map((row) => [row.id, row]))
  const remote = new Map(right.map((row) => [row.id, row]))
  const output: Row[] = []
  for (const id of new Set([...local.keys(), ...remote.keys(), ...base.keys()])) {
    const b = base.get(id),
      l = local.get(id),
      r = remote.get(id)
    if (!l && !r) continue
    if (b && (!l || !r)) return // a deletion could orphan changes on another device
    if (accountMerge && b && l && r) {
      const merged = accountMerge(b, l, r)
      if (!merged) return
      output.push(merged)
    } else if (same(l, b)) output.push(r!)
    else if (same(r, b)) output.push(l!)
    else if (l && same(l, r)) output.push(l)
    else return
  }
  return output
}

function impact(rows: Row[], accountId: string) {
  let sum = 0
  for (const row of rows) {
    if (row.accountId === accountId) sum += (row.type === 'income' ? 1 : -1) * Number(row.amount)
    if (row.type === 'transfer' && row.transferToAccountId === accountId)
      sum += Number(row.receivedAmount ?? row.amount)
  }
  return sum
}

export function merge(base: Data, local: Data, remote: Data): Data | undefined {
  const result: Data = {}
  const b = records(base.folio_transactions),
    l = records(local.folio_transactions),
    r = records(remote.folio_transactions)
  if (!b || !l || !r) return
  const combined = union(b, l, r)
  if (!combined) return
  function accountMerge(original: Row, left: Row, right: Row) {
    const id = original.id
    // A net-zero transaction batch can leave an account identical to base
    // even when its changes overlap one already acknowledged expense.
    if (same(l, b) && same(left, original)) return right
    if (same(r, b) && same(right, original)) return left
    if (same(left, right) && same(l, r)) return left
    const meta = (row: Row) => ({ ...row, balance: null, updated: null })
    if (!same(meta(original), meta(left)) || !same(meta(original), meta(right))) return
    const opening = Number(original.balance) - impact(b!, id)
    const agrees = (row: Row, txs: Row[]) => Math.abs(Number(row.balance) - opening - impact(txs, id)) < 1e-6
    if (!agrees(left, l!) || !agrees(right, r!)) return
    return { ...left, balance: Number((opening + impact(combined!, id)).toFixed(8)) }
  }
  for (const key of new Set([...Object.keys(base), ...Object.keys(local), ...Object.keys(remote)])) {
    const original = base[key],
      left = local[key],
      right = remote[key]
    if (key === 'folio_audit') {
      const byId = new Map<string, Row>()
      for (const row of [...(records(left) ?? []), ...(records(right) ?? [])]) byId.set(row.id, row)
      result[key] = JSON.stringify(
        [...byId.values()].sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, 200),
      )
      continue
    }
    if (
      [
        'folio_theme',
        'folio_privacy_mode',
        'folio_collapsed_sections',
        'folio_nav',
        'folio_language',
      ].includes(key)
    ) {
      const value = left === original ? right : left
      if (value !== undefined) result[key] = value
      continue
    }
    if (key === 'folio_transactions') {
      result[key] = JSON.stringify(combined)
      continue
    }
    if (original !== undefined && (left === undefined || right === undefined)) return
    if (key === 'folio_accounts' || (left !== right && left !== original && right !== original)) {
      const rows = [original, left, right].map(records)
      if (!rows[0] || !rows[1] || !rows[2]) return
      const merged = union(rows[0], rows[1], rows[2], key === 'folio_accounts' ? accountMerge : undefined)
      if (!merged) return
      result[key] = JSON.stringify(merged)
    } else {
      const value = left === original ? right : left
      if (value !== undefined) {
        const old = records(original)
        if (old && original !== value) {
          const ids = new Set(records(value)?.map((row) => row.id))
          if (old.some((row) => !ids.has(row.id))) return
        }
        result[key] = value
      }
    }
  }
  return result
}
