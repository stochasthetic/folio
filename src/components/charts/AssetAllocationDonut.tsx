import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from 'recharts'
import { useCurrency } from '@/lib/currency'
import type { PortfolioSummary } from '@/lib/types'

interface Props {
  summary: PortfolioSummary
}

export function AssetAllocationDonut({ summary }: Props) {
  const { formatCurrency } = useCurrency()
  const data = summary.assetClassAllocation

  if (!data || data.length === 0) {
    return (
      <div className="h-64 flex items-center justify-center text-xs font-mono text-muted-foreground">
        No asset allocations recorded
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="h-56 w-full relative">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Tooltip
              contentStyle={{
                backgroundColor: '#111827',
                borderColor: 'rgba(255,255,255,0.1)',
                borderRadius: '8px',
                fontSize: '12px',
                fontFamily: 'monospace',
              }}
              formatter={(val, name) => [
                `${formatCurrency(Number(val) || 0)} (${(
                  ((Number(val) || 0) / summary.totalPortfolioValue) *
                  100
                ).toFixed(1)}%)`,
                String(name),
              ]}
            />
            <Pie
              data={data}
              dataKey="value"
              nameKey="label"
              cx="50%"
              cy="50%"
              innerRadius={55}
              outerRadius={80}
              paddingAngle={3}
              stroke="none"
            >
              {data.map((entry) => (
                <Cell key={entry.assetClass} fill={entry.color} />
              ))}
            </Pie>
          </PieChart>
        </ResponsiveContainer>

        {/* Center label */}
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
          <span className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider">
            Total
          </span>
          <span className="text-sm font-bold font-mono text-foreground tnum">
            {formatCurrency(summary.totalPortfolioValue)}
          </span>
        </div>
      </div>

      {/* Legend list */}
      <div className="grid grid-cols-2 gap-2 pt-2 border-t border-border">
        {data.map((item) => (
          <div key={item.assetClass} className="flex items-center justify-between text-xs font-mono">
            <div className="flex items-center gap-1.5 truncate">
              <span
                className="h-2 w-2 rounded-full shrink-0"
                style={{ backgroundColor: item.color }}
              />
              <span className="text-muted-foreground truncate">{item.label}</span>
            </div>
            <span className="font-semibold text-foreground tnum shrink-0">
              {item.percent.toFixed(1)}%
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}
