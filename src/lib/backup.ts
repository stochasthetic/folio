import { z } from 'zod'
import { zipSync, unzipSync, strToU8, strFromU8 } from 'fflate'
import type { FolioBackupPayload } from './types'

const text = z.string(),
  id = text.min(1),
  num = z.number(),
  currency = text.regex(/^[A-Z]{3}$/)
const flow = z.enum(['expense', 'income', 'transfer'])
const date = z.iso.date()
const row = z.looseObject({ id })
const named = row.extend({ name: id })
const rows = (schema: typeof row | z.ZodType<{ id: string }>) =>
  z.array(schema).refine((xs) => new Set(xs.map((x) => x.id)).size === xs.length, 'Duplicate ID')
const tx = row.extend({
  accountId: id,
  categoryId: text,
  type: flow,
  date,
  amount: num.positive(),
  note: text,
  tags: z.array(text),
  payee: text.optional(),
  place: text.optional(),
  time: text.optional(),
  receivedAmount: num.positive().optional(),
  splits: z.array(row.extend({ categoryId: text, amount: num.nonnegative() })).optional(),
  attachments: z
    .array(
      named.extend({
        type: text,
        size: num,
        dataUrl: text.regex(/^data:(image\/[\w.+-]+|application\/pdf);base64,/),
      }),
    )
    .optional(),
})
const schema = z.object({
  version: z.enum(['1.0.0', '2.0.0']),
  exportedAt: z.iso.datetime(),
  accounts: rows(named.extend({ balance: num, type: id, currency, color: text })),
  transactions: rows(tx),
  categories: rows(named.extend({ type: flow, color: text, icon: text })),
  holdings: rows(
    named.extend({ quantity: num, avgCostBasis: num, currentPrice: num, symbol: text, currency }),
  ),
  budgets: rows(
    row.extend({
      manual: z.boolean().optional(),
      amount: num,
      period: z.enum(['weekly', 'monthly', 'yearly', 'custom']),
    }),
  ),
  subscriptions: rows(named.extend({ amount: num, frequency: text, nextDueDate: date, active: z.boolean() })),
  debts: rows(
    row.extend({
      contactName: text,
      amount: num,
      balanceRemaining: num,
      payments: z.array(row.extend({ amount: num, date })),
    }),
  ).optional(),
  templates: rows(named.extend({ amount: num, type: flow, tags: z.array(text) })).optional(),
  goals: rows(row.extend({ title: text, targetAmount: num, currentAmount: num })).optional(),
  accountTypes: rows(row.extend({ label: text, nature: z.enum(['asset', 'liability']) })).optional(),
  familyMembers: rows(named.extend({ avatarColor: text })).optional(),
  userProfile: z.object({ name: text, email: text, currency }).optional(),
  defaultCurrency: currency.optional(),
  rates: z.record(currency, num.positive()).optional(),
  overviewWidgets: z.record(text, z.boolean()).optional(),
  audit: z
    .array(z.object({ action: text, at: text, before: tx.optional(), after: tx.optional() }))
    .optional(),
  preferences: z.record(text, text).optional(),
})

export function validateBackup(data: FolioBackupPayload) {
  const parsed = schema.safeParse(data)
  if (!parsed.success) {
    const issue = parsed.error.issues[0]
    throw Error('Invalid Folio backup at ' + issue.path.join('.') + ' — ' + issue.message)
  }
  const currencies = new Map(data.accounts.map((a) => [a.id, a.currency]))
  const ids = new Set(currencies.keys())
  if (data.userProfile && data.defaultCurrency && data.userProfile.currency !== data.defaultCurrency)
    throw Error('Base currencies do not match.')
  if (data.preferences?.folio_home_order) z.array(text).parse(JSON.parse(data.preferences.folio_home_order))
  if (data.preferences?.folio_account_layout) text.parse(JSON.parse(data.preferences.folio_account_layout))
  if (data.preferences?.folio_collapsed_sections) {
    const sections = JSON.parse(data.preferences.folio_collapsed_sections)
    if (!z.record(text, z.boolean()).safeParse(sections).success) throw Error('Invalid section preferences.')
  }
  for (const t of data.transactions) {
    const validMoney = (x: number) => Math.abs(x * 100 - Math.round(x * 100)) <= 0.00001
    if (!validMoney(t.amount) || (t.receivedAmount && !validMoney(t.receivedAmount)))
      throw Error('Invalid monetary precision.')
    if (
      t.type === 'transfer' &&
      t.transferToAccountId &&
      currencies.get(t.accountId) === currencies.get(t.transferToAccountId) &&
      t.receivedAmount &&
      t.receivedAmount !== t.amount
    )
      throw Error('Unbalanced transfer.')
    if (
      t.type === 'transfer' &&
      t.transferToAccountId &&
      currencies.get(t.accountId) !== currencies.get(t.transferToAccountId) &&
      !t.receivedAmount
    )
      throw Error('Foreign transfer is missing its destination amount.')
    if (
      !ids.has(t.accountId) ||
      (t.type === 'transfer' &&
        (!ids.has(t.transferToAccountId || '') || t.transferToAccountId === t.accountId))
    )
      throw Error('Unresolved transaction account. Review the source before restoring.')
  }
  for (const links of [
    data.budgets.map((x) => [x.id, x.parentBudgetId] as const),
    data.categories.map((x) => [x.id, x.parentId] as const),
  ]) {
    const parents = new Map<string, string | null | undefined>(links)
    for (const id of parents.keys()) {
      let cursor: string | null | undefined = id
      const visited = new Set<string>()
      while (cursor) {
        if (visited.has(cursor)) throw Error('Circular category or budget hierarchy.')
        visited.add(cursor)
        cursor = parents.get(cursor)
      }
    }
  }
}
export function backupFile(data: FolioBackupPayload, compressed = true) {
  const bytes = strToU8(JSON.stringify(data))
  const file = compressed ? zipSync({ 'folio.json': bytes }) : bytes
  return new File(
    [new Uint8Array(file)],
    'folio-' + data.exportedAt.replaceAll(':', '-') + (compressed ? '.zip' : '.json'),
    { type: compressed ? 'application/zip' : 'application/json' },
  )
}

export function downloadBackup(data: FolioBackupPayload, compressed = true) {
  downloadFile(backupFile(data, compressed))
}

export function downloadFile(file: File) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(file)
  link.download = file.name
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(link.href), 30000)
}
export async function readBackup(file: File) {
  const max = 100 * 1024 * 1024
  if (file.size > max) throw Error('Backup exceeds 100 MB.')
  const bytes = new Uint8Array(await file.arrayBuffer())
  const json =
    bytes[0] === 80
      ? unzipSync(bytes, { filter: (f) => f.name === 'folio.json' && f.originalSize <= max })['folio.json']
      : bytes
  if (!json) throw Error('Choose a Folio ZIP. Use Migration for Paisa exports.')
  const data = JSON.parse(strFromU8(json))
  validateBackup(data)
  return data as FolioBackupPayload
}
