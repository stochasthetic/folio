import { Calendar, ArrowRight } from 'lucide-react'
import type { ReportTimeframePreset } from '@/lib/types'
import { Input } from '@/components/ui/input'

interface ReportTimeframeBarProps {
  preset: ReportTimeframePreset
  onSelectPreset: (preset: ReportTimeframePreset) => void
  startDate: string
  endDate: string
  onChangeDates: (start: string, end: string) => void
  flowType: 'all' | 'expense' | 'income'
  onChangeFlowType: (flow: 'all' | 'expense' | 'income') => void
}

const PRESETS: { id: ReportTimeframePreset; label: string }[] = [
  { id: 'this_month', label: 'This Month' },
  { id: 'last_month', label: 'Last Month' },
  { id: 'last_3_months', label: 'Last 3 Mo' },
  { id: 'ytd', label: 'YTD' },
  { id: 'full_year', label: 'Full Year' },
  { id: 'all_time', label: 'All Time' },
  { id: 'custom', label: 'Custom' },
]

export function ReportTimeframeBar({
  preset,
  onSelectPreset,
  startDate,
  endDate,
  onChangeDates,
  flowType,
  onChangeFlowType,
}: ReportTimeframeBarProps) {
  return (
    <div className="space-y-3 rounded-xl border border-border bg-card p-4">
      {/* Top row: Presets pills on left, Flow type toggle on right */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        {/* Presets */}
        <div className="flex items-center gap-1.5 overflow-x-auto p-0.5 no-scrollbar">
          {PRESETS.map((p) => {
            const isSelected = preset === p.id
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => onSelectPreset(p.id)}
                className={`min-h-11 px-3 py-1.5 rounded-lg text-xs font-mono transition-all whitespace-nowrap cursor-pointer ${
                  isSelected
                    ? 'bg-primary text-primary-foreground font-bold shadow-xs'
                    : 'bg-muted/60 text-muted-foreground hover:text-foreground hover:bg-muted'
                }`}
              >
                {p.label}
              </button>
            )
          })}
        </div>

        {/* Flow Type Toggle (Expense / Income / All) */}
        <div className="flex items-center gap-1 bg-muted/60 p-1 rounded-lg border border-border self-start sm:self-auto shrink-0">
          {(
            [
              { id: 'all', label: 'All Flows' },
              { id: 'expense', label: 'Expenses' },
              { id: 'income', label: 'Income' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => onChangeFlowType(tab.id)}
              className={`min-h-11 px-2.5 py-1 rounded-md text-xs font-mono font-medium transition-all cursor-pointer ${
                flowType === tab.id
                  ? 'bg-card text-foreground shadow-2xs font-bold'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Custom Date Range Row */}
      {preset === 'custom' && (
        <div className="pt-2 border-t border-border/50 flex flex-wrap items-center gap-2.5 text-xs font-mono animate-fade-in">
          <Calendar className="h-4 w-4 text-primary shrink-0" />
          <span className="text-muted-foreground">Range:</span>
          <div className="flex items-center flex-wrap gap-2">
            <Input
              type="date"
              value={startDate}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => onChangeDates(e.target.value, endDate)}
              className="h-11 text-sm font-mono w-36"
            />
            <ArrowRight className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
            <Input
              type="date"
              value={endDate}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => onChangeDates(startDate, e.target.value)}
              className="h-11 text-sm font-mono w-36"
            />
          </div>
        </div>
      )}
    </div>
  )
}
