// Ledger values are strings. Splice only the changed interval, preserving JSON
// order, whitespace, and UTF-16 offsets without reparsing attachments or rows.
export function delta(base, data) {
  const changes = {}
  for (const key of new Set([...Object.keys(base), ...Object.keys(data)])) {
    if (base[key] === data[key]) continue
    if (!(key in data)) {
      changes[key] = null
      continue
    }
    const a = base[key] ?? '',
      b = data[key]
    let first = 0,
      end = 0
    const length = Math.min(a.length, b.length)
    while (first < length && a.charCodeAt(first) === b.charCodeAt(first)) first++
    while (end < length - first && a.charCodeAt(a.length - end - 1) === b.charCodeAt(b.length - end - 1))
      end++
    changes[key] = [first, end, b.slice(first, b.length - end)]
  }
  return changes
}

export function applyDelta(base, changes) {
  function invalid() {
    throw Object.assign(new Error('Invalid ledger changes'), { status: 400 })
  }
  if (!changes || typeof changes !== 'object' || Array.isArray(changes)) invalid()
  const next = { ...base }
  for (const [key, edit] of Object.entries(changes)) {
    if (!/^folio_[a-zA-Z0-9_-]+$/.test(key)) invalid()
    if (edit === null) {
      delete next[key]
      continue
    }
    if (!Array.isArray(edit) || edit.length !== 3) invalid()
    const [first, end, text] = edit,
      old = base[key] ?? ''
    if (
      !Number.isSafeInteger(first) ||
      !Number.isSafeInteger(end) ||
      first < 0 ||
      end < 0 ||
      first + end > old.length ||
      typeof text !== 'string'
    )
      invalid()
    next[key] = old.slice(0, first) + text + old.slice(old.length - end)
  }
  return next
}
