import { useState } from 'react'
import { useCurrency } from '@/lib/currency'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts'
import { usePrivacy } from '@/lib/privacy'

interface ReportCashflowChartProps {
  data: {
    period: string
    inflow: number
    outflow: number
    net: number
  }[]
}

export function ReportCashflowChart({ data }: ReportCashflowChartProps) {
  const { formatAmount: formatCurrency, isMasked } = usePrivacy()
  const { defaultCurrency } = useCurrency()
  const compact = new Intl.NumberFormat('en-IN', {
    notation: 'compact',
    style: 'currency',
    currency: defaultCurrency,
    maximumFractionDigits: 1,
  })
  const [view, setView] = useState('Spending')
  const spending = data.some((row) => row.outflow > 0)
  const income = data.some((row) => row.inflow > 0)
  const active = spending && income ? view : spending ? 'Spending' : 'Income'
  if (!data || data.length === 0) {
    return (
      <div className="h-64 flex items-center justify-center text-xs font-mono text-muted-foreground">
        No time-series cashflow recorded for this selection
      </div>
    )
  }

  return (
    <>
      {spending && income && (
        <div className="mb-3 flex gap-1 bg-muted p-1 rounded-xl">
          {['Spending', 'Income', 'Both'].map((label) => (
            <button
              type="button"
              key={label}
              aria-pressed={active === label}
              onClick={() => setView(label)}
              className="min-h-11 flex-1 rounded-xl text-sm aria-pressed:bg-card aria-pressed:font-bold"
            >
              {label}
            </button>
          ))}
        </div>
      )}
      <div className="h-56 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} barGap={1} barCategoryGap="13%">
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
            <XAxis dataKey="period" minTickGap={16} stroke="#64748B" fontSize={11} tickLine={false} />
            <YAxis
              stroke="#64748B"
              fontSize={11}
              tickLine={false}
              tickFormatter={(v) => (isMasked ? '•••' : compact.format(v))}
            />
            <Tooltip
              contentStyle={{
                backgroundColor: '#111827',
                borderColor: 'rgba(255,255,255,0.1)',
                borderRadius: '8px',
                fontSize: '12px',
                fontFamily: 'monospace',
              }}
              formatter={(val, name) => [
                formatCurrency(Number(val) || 0),
                name === 'inflow' ? 'Income' : 'Expense',
              ]}
            />
            {active !== 'Spending' && (
              <Bar dataKey="inflow" fill="#10B981" radius={[2, 2, 0, 0]} name="inflow" />
            )}
            {active !== 'Income' && (
              <Bar dataKey="outflow" fill="#EF4444" radius={[2, 2, 0, 0]} name="outflow" />
            )}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </>
  )
}
