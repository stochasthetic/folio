import type { Transaction } from './types'

export function matchesTransaction(tx: Transaction, input: string, category = '', account = '') {
  const query = input.trim().toLowerCase()
  if (!query) return true
  const numeric = query.replace(/[₹$€£,\s]/g, '')
  if (
    /^\d+(\.\d*)?$/.test(numeric) &&
    [tx.amount, tx.receivedAmount].some(
      (value) =>
        value !== undefined && (value.toString().includes(numeric) || value.toFixed(2).includes(numeric)),
    )
  )
    return true
  return [tx.note, tx.payee, tx.place, category, account, ...(tx.tags || [])].some((value) =>
    value?.toLowerCase().includes(query),
  )
}
