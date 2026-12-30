import { ledger } from '@/lib/sync'
import React, { createContext, useContext, useState, useEffect, useCallback } from 'react'

export interface CurrencyInfo {
  code: string
  symbol: string
  name: string
  decimals?: number
}

export const SUPPORTED_CURRENCIES: CurrencyInfo[] = [
  { code: 'USD', symbol: '$', name: 'US Dollar' },
  { code: 'EUR', symbol: '€', name: 'Euro' },
  { code: 'GBP', symbol: '£', name: 'British Pound' },
  { code: 'INR', symbol: '₹', name: 'Indian Rupee' },
  { code: 'JPY', symbol: '¥', name: 'Japanese Yen', decimals: 0 },
  { code: 'CAD', symbol: '$', name: 'Canadian Dollar' },
  { code: 'AUD', symbol: '$', name: 'Australian Dollar' },
  { code: 'CHF', symbol: 'CHF', name: 'Swiss Franc' },
  { code: 'CNY', symbol: '¥', name: 'Chinese Yuan' },
  { code: 'SGD', symbol: '$', name: 'Singapore Dollar' },
  { code: 'AED', symbol: 'AED', name: 'UAE Dirham' },
  { code: 'BRL', symbol: 'R$', name: 'Brazilian Real' },
  { code: 'NZD', symbol: '$', name: 'New Zealand Dollar' },
  { code: 'KRW', symbol: '₩', name: 'South Korean Won', decimals: 0 },
  { code: 'SEK', symbol: 'kr', name: 'Swedish Krona' },
  { code: 'MXN', symbol: '$', name: 'Mexican Peso' },
]

const K_DEFAULT_CURRENCY = 'folio_default_currency'

export function getDefaultCurrency(): string {
  try {
    const raw = ledger.getItem(K_DEFAULT_CURRENCY)
    if (!raw) return 'INR'
    const clean = raw.replace(/^["']|["']$/g, '').trim().toUpperCase()
    return clean || 'INR'
  } catch {
    return 'INR'
  }
}

export function setDefaultCurrency(code: string): void {
  try {
    const clean = String(code).replace(/^["']|["']$/g, '').trim().toUpperCase()
    ledger.setItem(K_DEFAULT_CURRENCY, clean)
    // Dispatch a storage event so all tabs and listeners sync
    window.dispatchEvent(new CustomEvent('folio-currency-change', { detail: clean }))
  } catch (err) {
    console.error('Failed to save default currency:', err)
  }
}

export function getCurrencyInfo(code?: string): CurrencyInfo {
  const rawCode = code || getDefaultCurrency()
  const targetCode = String(rawCode).replace(/^["']|["']$/g, '').trim().toUpperCase()
  const found = SUPPORTED_CURRENCIES.find((c) => c.code === targetCode)
  return found || { code: targetCode, symbol: targetCode, name: targetCode }
}

export function getCurrencySymbol(code?: string): string {
  return getCurrencyInfo(code).symbol
}

const numberFormats = new Map<string, Intl.NumberFormat>()

export function formatCurrency(amount: number, currency?: string): string {
  const cur = (currency || getDefaultCurrency()).toUpperCase()
  const info = getCurrencyInfo(cur)
  const fractionDigits = info.decimals !== undefined ? info.decimals : 2
  const num = typeof amount === 'number' && !isNaN(amount) ? amount : 0
  const isNegative = num < 0
  const absNum = Math.abs(num)

  // Use en-IN for Indian Rupee numbering, en-US for standard thousands
  const locale = cur === 'INR' ? 'en-IN' : 'en-US'
  const key = locale + fractionDigits
  let formatter = numberFormats.get(key)
  if (!formatter) {
    formatter = new Intl.NumberFormat(locale, {
      minimumFractionDigits: fractionDigits,
      maximumFractionDigits: fractionDigits,
    })
    numberFormats.set(key, formatter)
  }
  const formattedNum = formatter.format(absNum)

  // Alphabetical symbols (like CHF, AED, kr) need a space; graphic symbols ($, ₹, €, £, ¥, ₩) do not
  const needsSpace = /^[A-Za-z]+$/.test(info.symbol)
  const space = needsSpace ? ' ' : ''

  if (isNegative) {
    return `-${info.symbol}${space}${formattedNum}`
  }
  return `${info.symbol}${space}${formattedNum}`
}

interface CurrencyContextType {
  defaultCurrency: string
  setDefaultCurrency: (code: string) => void
  currencies: CurrencyInfo[]
  currencyInfo: CurrencyInfo
  symbol: string
  format: (amount: number, currency?: string) => string
  formatCurrency: (amount: number, currency?: string) => string
}

const CurrencyContext = createContext<CurrencyContextType>({
  defaultCurrency: 'USD',
  setDefaultCurrency: () => null,
  currencies: SUPPORTED_CURRENCIES,
  currencyInfo: SUPPORTED_CURRENCIES[0],
  symbol: '$',
  format: (amount: number, currency?: string) => formatCurrency(amount, currency),
  formatCurrency: (amount: number, currency?: string) => formatCurrency(amount, currency),
})
export function CurrencyProvider({ children }: { children: React.ReactNode }) {
  const [currency, setCurrencyState] = useState<string>(() => getDefaultCurrency())

  const handleSetCurrency = useCallback((code: string) => {
    setDefaultCurrency(code)
    setCurrencyState(code)
  }, [])

  useEffect(() => {
    const handleCustomChange = (e: Event) => {
      const customEvent = e as CustomEvent<string>
      if (customEvent.detail) {
        const clean = String(customEvent.detail).replace(/^["']|["']$/g, '').trim().toUpperCase()
        setCurrencyState(clean)
      }
    }
    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === K_DEFAULT_CURRENCY && e.newValue) {
        const clean = String(e.newValue).replace(/^["']|["']$/g, '').trim().toUpperCase()
        setCurrencyState(clean)
      }
    }

    window.addEventListener('folio-currency-change', handleCustomChange)
    window.addEventListener('storage', handleStorageChange)
    return () => {
      window.removeEventListener('folio-currency-change', handleCustomChange)
      window.removeEventListener('storage', handleStorageChange)
    }
  }, [])

  const info = getCurrencyInfo(currency)

  const format = useCallback(
    (amount: number, cur?: string) => {
      return formatCurrency(amount, cur || currency)
    },
    [currency]
  )

  return (
    <CurrencyContext.Provider
      value={{
        defaultCurrency: currency,
        setDefaultCurrency: handleSetCurrency,
        currencies: SUPPORTED_CURRENCIES,
        currencyInfo: info,
        symbol: info.symbol,
        format,
        formatCurrency: format,
      }}
    >
      {children}
    </CurrencyContext.Provider>
  )
}

export function useCurrency() {
  const context = useContext(CurrencyContext)
  if (!context) {
    throw new Error('useCurrency must be used within a CurrencyProvider')
  }
  return context
}
