import { GalleryHorizontal, Layers, LayoutGrid, List, Rows3 } from 'lucide-react'
import { ledger } from '@/lib/sync'

export type AccountLayout = 'grouped' | 'horizontal' | 'grid' | 'compact' | 'stacked'

export const ACCOUNT_LAYOUT_KEY = 'folio_account_layout'
export const DEFAULT_ACCOUNT_LAYOUT: AccountLayout = 'grouped'

export interface AccountLayoutOption {
  id: AccountLayout
  label: string
  shortLabel: string
  description: string
  icon: typeof Layers
}

export const ACCOUNT_LAYOUT_OPTIONS: readonly AccountLayoutOption[] = [
  {
    id: 'grouped',
    label: 'Grouped sections',
    shortLabel: 'Grouped',
    description: 'Collapsible Banking, Investments, and Liabilities sections',
    icon: Layers,
  },
  {
    id: 'horizontal',
    label: 'Horizontal scroll',
    shortLabel: 'Scroll',
    description: 'Swipeable wallet card deck',
    icon: GalleryHorizontal,
  },
  {
    id: 'grid',
    label: 'Grid tiles',
    shortLabel: 'Grid',
    description: 'Uniform multi-column account tiles',
    icon: LayoutGrid,
  },
  {
    id: 'compact',
    label: 'Compact list',
    shortLabel: 'List',
    description: 'High-density ledger rows',
    icon: List,
  },
  {
    id: 'stacked',
    label: 'Stacked wallet',
    shortLabel: 'Stacked',
    description: 'Layered interactive card stack',
    icon: Rows3,
  },
] as const

const VALID_LAYOUTS = new Set<string>(ACCOUNT_LAYOUT_OPTIONS.map((o) => o.id))

export function readAccountLayout(): AccountLayout {
  try {
    const raw = ledger.getItem(ACCOUNT_LAYOUT_KEY)
    if (!raw) return DEFAULT_ACCOUNT_LAYOUT
    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed === 'string' && VALID_LAYOUTS.has(parsed)) {
      return parsed as AccountLayout
    }
  } catch {
    // Malformed stored value falls back to default layout.
  }
  return DEFAULT_ACCOUNT_LAYOUT
}

export function writeAccountLayout(layout: AccountLayout): void {
  try {
    ledger.setItem(ACCOUNT_LAYOUT_KEY, JSON.stringify(layout))
  } catch {
    // Ignore storage write failure so UI stays responsive.
  }
}
