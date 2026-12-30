import Planner, { PlannerAutomation } from './pages/Planner'
import { SyncStatus } from './lib/sync/SyncPanel'
import { AppLock } from './components/AppLock'
import { flushLedger } from './lib/sync'
import { MutationCache } from '@tanstack/react-query'
import { BrowserRouter, Routes, Route } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ThemeProvider } from '@/lib/theme'
import { CurrencyProvider } from '@/lib/currency'
import { PrivacyProvider } from '@/lib/privacy'
import { UndoProvider } from '@/lib/undo'
import { Shell } from '@/components/layout/Shell'
import { Dashboard } from '@/pages/Dashboard'
import { Transactions } from '@/pages/Transactions'
import { Accounts } from '@/pages/Accounts'
import { Investments } from '@/pages/Investments'
import { Budgets } from '@/pages/Budgets'
import { Reports } from '@/pages/Reports'
import { Settings } from '@/pages/Settings'
import { Tools } from '@/pages/Tools'

const queryClient = new QueryClient({
  mutationCache: new MutationCache({
    onSuccess: async () => {
      await flushLedger()
      void queryClient.invalidateQueries()
    },
    onError: (err) => alert(err.message || 'The change could not be saved.'),
  }),
  defaultOptions: {
    mutations: { networkMode: 'always' },
    queries: {
      retry: 1,
      networkMode: 'always',
      refetchOnWindowFocus: false,
    },
  },
})

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AppLock>
        <SyncStatus />
        <ThemeProvider>
          <CurrencyProvider>
            <PrivacyProvider>
              <UndoProvider>
                <BrowserRouter>
                  <PlannerAutomation />
                  <Routes>
                    <Route element={<Shell />}>
                      <Route path="/" element={<Dashboard />} />
                      <Route path="/investments" element={<Investments />} />
                      <Route path="/transactions" element={<Transactions />} />
                      <Route path="/budgets" element={<Budgets />} />
                      <Route path="/reports" element={<Reports />} />
                      <Route path="/accounts" element={<Accounts />} />
                      <Route path="/planner" element={<Planner />} />
                      <Route path="/tools" element={<Tools />} />
                      <Route path="/settings" element={<Settings />} />
                    </Route>
                  </Routes>
                </BrowserRouter>
              </UndoProvider>
            </PrivacyProvider>
          </CurrencyProvider>
        </ThemeProvider>
      </AppLock>
    </QueryClientProvider>
  )
}
