import { ledger } from '@/lib/sync'
import { createContext, useContext, useState, useEffect, useCallback } from 'react'
import { formatCurrency, getCurrencySymbol, useCurrency } from './currency'

interface PrivacyContextType {
  isMasked: boolean
  togglePrivacy: () => void
  formatAmount: (amount: number, currency?: string) => string
}

const PrivacyContext = createContext<PrivacyContextType>({
  isMasked: false,
  togglePrivacy: () => null,
  formatAmount: (amount: number, currency?: string) => formatCurrency(amount, currency),
})

export function PrivacyProvider({ children }: { children: React.ReactNode }) {
  const { defaultCurrency } = useCurrency()
  const [isMasked, setIsMasked] = useState<boolean>(() => {
    return ledger.getItem('folio_privacy_mode') === 'true'
  })

  useEffect(() => {
    ledger.setItem('folio_privacy_mode', String(isMasked))
  }, [isMasked])

  const togglePrivacy = () => {
    setIsMasked((prev) => !prev)
  }

  const formatAmount = useCallback(
    (amount: number, currency?: string) => {
      const cur = currency || defaultCurrency
      if (isMasked) {
        const sym = getCurrencySymbol(cur)
        return `${sym}••••••`
      }
      return formatCurrency(amount, cur)
    },
    [isMasked, defaultCurrency]
  )

  return (
    <PrivacyContext.Provider value={{ isMasked, togglePrivacy, formatAmount }}>
      {children}
    </PrivacyContext.Provider>
  )
}

export function usePrivacy() {
  return useContext(PrivacyContext)
}
