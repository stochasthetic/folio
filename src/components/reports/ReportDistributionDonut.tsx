import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from 'recharts'
import { usePrivacy } from '@/lib/privacy'
import type { ReportCategorySummary, ReportTagSummary } from '@/lib/types'

interface ReportDistributionDonutProps {
  categories?: ReportCategorySummary[]
  tags?: ReportTagSummary[]
  mode: 'category' | 'tag'
  totalVolume: number
}

const PALETTE = [
  '#3B82F6', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6',
  '#EC4899', '#06B6D4', '#14B8A6', '#6366F1', '#84CC16',
  '#F97316', '#64748B',
]

export function ReportDistributionDonut({
  categories = [],
  tags = [],
  mode,
  totalVolume,
}: ReportDistributionDonutProps) {
  const { formatAmount:formatCurrency } = usePrivacy()
  const data =
    mode === 'category'
      ? categories.map((c) => ({
          name: c.categoryName,
          value: c.totalAmount,
          percent: c.percentOfTotal,
          color: c.categoryColor || '#3B82F6',
        }))
      : tags.map((t, idx) => ({
          name: `#${t.tag}`,
          value: t.totalAmount,
          percent: t.percentOfTotal,
          color: PALETTE[idx % PALETTE.length],
        }))

  if (!data || data.length === 0 || totalVolume === 0) {
    return (
      <div className="h-64 flex items-center justify-center text-xs font-mono text-muted-foreground">
        No breakdown data available for this criteria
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
                  ((Number(val) || 0) / totalVolume) *
                  100
                ).toFixed(1)}%)`,
                String(name),
              ]}
            />
            <Pie
              data={data}
              dataKey="value"
              nameKey="name"
              cx="50%"
              cy="50%"
              innerRadius={66}
              outerRadius={93}
              paddingAngle={data.length > 20 ? 0 : 1.5} cornerRadius={data.length > 20 ? 0 : 5} isAnimationActive={false}
              stroke="none"
            >
              {data.map((entry, index) => (
                <Cell key={`cell-${index}`} fill={entry.color} />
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
            {formatCurrency(totalVolume)}
          </span>
        </div>
      </div>

      {/* Top 4 Legend */}
      <div className="grid gap-2 pt-3 border-t border-border">
        {data.slice(0, 6).map((item, idx) => (
          <div key={idx} className="flex items-center justify-between text-xs font-mono">
            <div className="flex items-center gap-1.5 truncate">
              <span
                className="h-2 w-2 rounded-full shrink-0"
                style={{ backgroundColor: item.color }}
              />
              <span className="text-muted-foreground truncate">{item.name}</span>
            </div>
            <span className="font-semibold text-foreground tnum shrink-0">
              {formatCurrency(item.value)} · {item.percent.toFixed(1)}%
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}
