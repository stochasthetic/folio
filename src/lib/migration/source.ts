import { unzipSync, strFromU8, strToU8, gzipSync, gunzipSync } from 'fflate'
import { parseCsvRaw } from '../csv/parser.ts'

export interface SourceFile {
  format: 'zip' | 'json' | 'csv'
  gzipBase64: string
}

export function asBase64(data: Uint8Array) {
  let text = ''
  for (let i = 0; i < data.length; i += 16384) text += String.fromCharCode(...data.subarray(i, i + 16384))
  return btoa(text)
}

export function originalFile(file: SourceFile) {
  const bytes = Uint8Array.from(atob(file.gzipBase64), (c) => c.charCodeAt(0))
  if (bytes.length < 18 || new DataView(bytes.buffer).getUint32(bytes.length - 4, true) > MAX_FILE) {
    throw Error('Invalid source archive.')
  }
  return gunzipSync(bytes)
}

function archive(format: SourceFile['format'], bytes: Uint8Array): SourceFile {
  return { format, gzipBase64: asBase64(gzipSync(bytes, { level: 1 })) }
}

const MAX_FILE = 32 * 1024 * 1024
async function read(file: File) {
  if (!file.size || file.size > MAX_FILE) throw Error('Choose a nonempty export up to 32 MiB.')
  return new Uint8Array(await file.arrayBuffer())
}

async function sha256(input: Uint8Array) {
  const hash = await crypto.subtle.digest('SHA-256', new Uint8Array(input))
  return [...new Uint8Array(hash)].map((x) => x.toString(16).padStart(2, '0')).join('')
}

interface Item {
  uuid: string
  name: string
  type: number
  amount: number
  description?: string
  currencyCode?: string
  color?: number
  parent?: string
  user?: string
  account?: string
  category?: string
  budget?: string
  place?: string
  people?: string | string[]
  isArchived?: boolean
  createdAt: string
  updatedAt?: string
  expiryDateTime?: string
}
interface Payment extends Item {
  tags?: string[]
  labels?: string[]
  fromAccount?: string
  toAccount?: string
  exchangeRate?: number
  recurring?: string
  refundOfUuid?: string
}
interface Paisa {
  backupVersion: number
  checksum: { algorithm: string; value: string }
  users: (Item & { currency: string; image?: string })[]
  accounts: (Item & {
    sortOrder?: number
    bankName?: string
    accountNumber?: string
    isLoanAccount?: boolean
    creditLimit?: number
    statementDay?: number
    dueDay?: number
    dueReminderDays?: number
    isExcluded?: boolean
    leftOutOfTotal?: boolean
  })[]
  categories: Item[]
  transactions: Payment[]
  templates?: Payment[]
  budgets?: (Item & {
    period: number
    mode?: number
    isRolling?: boolean
    customStartDay?: number
    customStartDate?: string
    customEndDate?: string
    alertPercent?: number
    accounts?: string[]
    categories?: string[]
    excludedCategories?: string[]
  })[]
  assets?: (Item & {
    quantity: number
    currentValue: number
    annualRate?: number
    startDate?: string
    maturityDate?: string
  })[]
  goals?: Item[]
  goalAllocations?: (Item & { goal: string })[]
  recurrings?: (Payment & {
    interval: number
    period: number
    anchorDay: number
    reminderDaysBefore?: number
    autoRecord?: boolean
    pausedUntil?: string
  })[]
  labels?: Item[]
  peoples?: Item[]
  places?: Item[]
  billSplitters?: (Item & { totalAmount: number; isSettled: boolean })[]
  billParticipants?: (Item & {
    billSplitter: string
    person: string
    shareAmount: number
    paidAmount: number
    isPayer: boolean
    isSettled: boolean
  })[]
  images?: { parentId: string; filePath: string; sha256: string }[]
  netWorthHistory?: { currency: string; snapshots: { month: string; liquid: number; assets: number }[] }[]
  loans?: unknown[]
  bankLoans?: unknown[]
  attachments?: unknown[]
}

export async function readPaisa(file: File) {
  const bytes = await read(file)
  const isZip = bytes[0] === 80 && bytes[1] === 75
  let size = 0
  let count = 0
  const files = isZip
    ? unzipSync(bytes, {
        filter(entry) {
          size += entry.originalSize
          if (
            ++count > 5000 ||
            size > MAX_FILE * 2 ||
            !/^(backup\.json|images\/[\w.-]*|attachments\/[\w.-]*)$/.test(entry.name)
          ) {
            throw Error('Unsupported Paisa archive entries or size.')
          }
          return true
        },
      })
    : { 'backup.json': bytes }
  if (!files['backup.json']) throw Error('Paisa ZIP must include backup.json.')
  const raw = strFromU8(files['backup.json']).trim()
  const data: Paisa = JSON.parse(raw)
  if (
    data?.backupVersion !== 4 ||
    !Array.isArray(data.accounts) ||
    !Array.isArray(data.transactions) ||
    !Array.isArray(data.categories) ||
    !Array.isArray(data.users)
  )
    throw Error('Expected a Paisa version 4 export.')
  const hashIndex = raw.lastIndexOf(',"checksum":')
  if (
    data.checksum?.algorithm !== 'SHA-256' ||
    hashIndex < 0 ||
    (await sha256(strToU8(raw.slice(0, hashIndex) + '}'))) !== data.checksum.value
  ) {
    throw Error('Paisa checksum mismatch. Choose the original, unedited export.')
  }
  const media = new Map<string, { name: string; type: string; dataUrl: string; size: number }[]>()
  for (const image of data.images ?? []) {
    const entry: Uint8Array = files[image.filePath as keyof typeof files]
    if (!entry || (await sha256(entry)) !== image.sha256)
      throw Error('Missing or damaged Paisa image. Choose the original ZIP.')
    const ext = image.filePath.split('.').pop()?.toLowerCase()
    if (!ext || !['jpg', 'jpeg', 'png', 'webp'].includes(ext)) continue
    const type = 'image/' + (ext === 'jpg' ? 'jpeg' : ext)
    const group = media.get(image.parentId) ?? []
    group.push({
      name: image.filePath.split('/').pop()!,
      type,
      size: entry.length,
      dataUrl: 'data:' + type + ';base64,' + asBase64(entry),
    })
    media.set(image.parentId, group)
  }
  if (data.users.length !== 1) throw Error('This importer requires a single-profile Paisa export.')
  return { data, media, source: archive(isZip ? 'zip' : 'json', bytes) }
}

export function isoDate(value: string) {
  const day = value?.slice(0, 10)
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(day) ||
    !Number.isFinite(Date.parse(day)) ||
    new Date(day).toISOString().slice(0, 10) !== day
  )
    throw Error('Invalid calendar date in export.')
  return day
}

function walletDate(text: string) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return isoDate(text)
  const match = /^([a-z]{3}) (\d{1,2}), (\d{4})$/i.exec(text)
  if (!match) throw Error('Expected Wallet dates like Sep 1, 2025.')
  const month =
    'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ').indexOf(match[1].toLowerCase()) + 1
  return isoDate([match[3], String(month).padStart(2, '0'), match[2].padStart(2, '0')].join('-'))
}

export async function readWallet(file: File) {
  const bytes = await read(file)
  const [header, ...rows] = parseCsvRaw(strFromU8(bytes).replace(/^\uFEFF/, ''))
  if (header?.join(',').toLowerCase() !== 'date,category,account,amount_inr,note' || !rows.length) {
    throw Error('Expected Wallet CSV with date, category, account, amount_inr and note columns.')
  }
  const records = rows.map((row, index) => {
    const [date, category, account, value, note] = row
    if (
      row.length !== 5 ||
      !account ||
      !/^[+-]?\d+(?:\.\d{1,2})?$/.test(value) ||
      !Number(value) ||
      !Number.isSafeInteger(Math.round(Number(value) * 100))
    ) {
      throw Error('Invalid Wallet row ' + (index + 2) + '. Check amount, account and column count.')
    }
    return {
      date: walletDate(date),
      category: category || 'Uncategorized',
      account,
      amount: Number(value),
      note,
    }
  })
  return { records, source: archive('csv', bytes) }
}
