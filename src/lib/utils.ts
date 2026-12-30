import {language} from './language'
import { clsx } from 'clsx'
import { twMerge } from 'tailwind-merge'
import type { ClassValue } from 'clsx'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}
export { formatCurrency, getCurrencySymbol, getCurrencyInfo, getDefaultCurrency } from './currency'

export function formatDate(dateString: string): string {
  try {
    const d=new Date(dateString.length===10?dateString+'T12:00:00':dateString)
    return new Intl.DateTimeFormat(language(), {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }).format(d)
  } catch {
    return dateString
  }
}

export function formatRelativeTime(dateString: string): string {
  try {
    const diff = Date.now() - new Date(dateString).getTime()
    if (diff < 60_000) return 'Just now'
    if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`
    if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h ago`
    return `${Math.floor(diff / 86_400_000)}d ago`
  } catch {
    return dateString
  }
}
