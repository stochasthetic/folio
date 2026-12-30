import type { CsvColumnMapping } from '../types'

/**
 * RFC 4180 compliant CSV parser in pure TypeScript
 * Handles commas in quotes, escaped quotes (""), and varied line breaks (CRLF, LF)
 */
export function parseCsvRaw(csvText: string): string[][] {
  const rows: string[][] = []
  let currentRow: string[] = []
  let currentField = ''
  let inQuotes = false

  // Normalize line endings
  const text = csvText.replace(/\r\n/g, '\n').replace(/\r/g, '\n')

  for (let i = 0; i < text.length; i++) {
    const char = text[i]
    const nextChar = text[i + 1]

    if (inQuotes) {
      if (char === '"' && nextChar === '"') {
        currentField += '"'
        i++ // Skip next escaped quote
      } else if (char === '"') {
        inQuotes = false
      } else {
        currentField += char
      }
    } else {
      if (char === '"') {
        inQuotes = true
      } else if (char === ',') {
        currentRow.push(currentField.trim())
        currentField = ''
      } else if (char === '\n') {
        currentRow.push(currentField.trim())
        if (currentRow.some((f) => f.length > 0)) {
          rows.push(currentRow)
        }
        currentRow = []
        currentField = ''
      } else {
        currentField += char
      }
    }
  }

  // Final field/row if not trailing newline
  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField.trim())
    if (currentRow.some((f) => f.length > 0)) {
      rows.push(currentRow)
    }
  }

  return rows
}

/**
 * Automatically inspects CSV headers and infers best-fit column mappings
 */
export function detectColumnMapping(headers: string[]): CsvColumnMapping {
  const norm = headers.map((h) => h.toLowerCase().trim())

  // Date column
  const dateIdx = norm.findIndex(
    (h) => h.includes('date') || h.includes('posted') || h.includes('time')
  )

  // Description / Payee column
  const descIdx = norm.findIndex(
    (h) =>
      h.includes('desc') ||
      h.includes('payee') ||
      h.includes('merchant') ||
      h.includes('name') ||
      h.includes('detail')
  )

  // Split Debit / Credit columns (e.g. Chase)
  const debitIdx = norm.findIndex((h) => h.includes('debit'))
  const creditIdx = norm.findIndex((h) => h.includes('credit'))

  // Single Amount column
  const amountIdx = norm.findIndex(
    (h) => (h.includes('amount') || h.includes('total')) && !h.includes('fee')
  )

  return {
    dateColumn: dateIdx >= 0 ? headers[dateIdx] : headers[0] || '',
    descriptionColumn: descIdx >= 0 ? headers[descIdx] : headers[1] || '',
    amountColumn: amountIdx >= 0 ? headers[amountIdx] : undefined,
    debitColumn: debitIdx >= 0 ? headers[debitIdx] : undefined,
    creditColumn: creditIdx >= 0 ? headers[creditIdx] : undefined,
  }
}

/**
 * Normalizes varied bank date strings to ISO YYYY-MM-DD
 */
export function normalizeBankDate(raw: string): string {
  if (!raw) return ''

  const clean = raw.trim()

  // Case 1: Already ISO YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) {
    return clean
  }

  // Case 2: MM/DD/YYYY or M/D/YYYY (US format standard)
  const usMatch = clean.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)
  if (usMatch) {
    const [, m, d, y] = usMatch
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`
  }

  // Case 3: DD/MM/YYYY
  const intlMatch = clean.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/)
  if (intlMatch) {
    const [, d, m, y] = intlMatch
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`
  }

  // Fallback to Date parser
  const parsed = new Date(clean)
  if (!isNaN(parsed.getTime())) {
    return parsed.toISOString().split('T')[0]
  }

  return ''
}

/**
 * Normalizes currency amount string: removes "$", commas, parens for negatives
 */
export function normalizeAmount(raw: string): { amount: number; isNegative: boolean } {
  if (!raw) return { amount: 0, isNegative: false }

  const clean = raw.replace(/[$ ]/g, '').trim()

  // Accounting format: (120.50) is negative
  if (clean.startsWith('(') && clean.endsWith(')')) {
    const val = parseFloat(clean.slice(1, -1).replace(/,/g, ''))
    return { amount: isNaN(val) ? 0 : val, isNegative: true }
  }

  // Negative sign
  if (clean.startsWith('-')) {
    const val = parseFloat(clean.slice(1).replace(/,/g, ''))
    return { amount: isNaN(val) ? 0 : val, isNegative: true }
  }

  const val = parseFloat(clean.replace(/,/g, ''))
  return { amount: isNaN(val) ? 0 : val, isNegative: false }
}
