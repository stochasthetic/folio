import { useState, useMemo } from 'react'
import { ChevronLeft, ChevronRight, Calendar, X, Receipt } from 'lucide-react'
import { usePrivacy } from '@/lib/privacy'
import { formatDate } from '@/lib/utils'
import type { Transaction } from '@/lib/types'

interface Props {
  transactions: Transaction[]
}

interface DayData {
  dateStr: string
  dayNum: number
  inflow: number
  outflow: number
  net: number
  txs: Transaction[]
}

export function CalendarHeatmap({ transactions }: Props) {
  const { formatAmount: formatCurrency, isMasked } = usePrivacy()
  const [currentDate, setCurrentDate] = useState(() => new Date())
  const [selectedDate, setSelectedDate] = useState<string | null>(null)

  const year = currentDate.getFullYear()
  const month = currentDate.getMonth()

  const monthName = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' }).format(currentDate)

  function dayAmount(value: number) {
    const n = Math.abs(Math.round(value * 100) / 100)
    if (String(n).length <= 8) return String(n)
    return new Intl.NumberFormat('en-IN', { notation: 'compact', maximumFractionDigits: 1 }).format(n)
  }

  // Navigate months
  const handlePrevMonth = () => {
    setCurrentDate(new Date(year, month - 1, 1))
    setSelectedDate(null)
  }

  const handleNextMonth = () => {
    setCurrentDate(new Date(year, month + 1, 1))
    setSelectedDate(null)
  }

  // Aggregate transactions by date for the active month
  const daysGrid = useMemo(() => {
    const daysInMonth = new Date(year, month + 1, 0).getDate()
    const firstDayIndex = new Date(year, month, 1).getDay()

    // Map YYYY-MM-DD -> transactions
    const dateMap = new Map<string, Transaction[]>()
    for (const tx of transactions) {
      const existing = dateMap.get(tx.date) || []
      existing.push(tx)
      dateMap.set(tx.date, existing)
    }

    const days: (DayData | null)[] = []

    // Empty lead cells
    for (let i = 0; i < firstDayIndex; i++) {
      days.push(null)
    }

    // Days in current month
    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`
      const dayTxs = dateMap.get(dateStr) || []

      let inflow = 0
      let outflow = 0
      for (const t of dayTxs) {
        if (t.type === 'income') inflow += t.amount
        else if (t.type === 'expense') outflow += t.amount
      }

      days.push({
        dateStr,
        dayNum: d,
        inflow,
        outflow,
        net: inflow - outflow,
        txs: dayTxs,
      })
    }

    return days
  }, [transactions, year, month])

  const selectedDay = daysGrid.find((d) => d?.dateStr === selectedDate)
  return (
    <div className="rounded-xl border border-border bg-card px-2 py-4 sm:p-5 space-y-3 scroll-mt-20">
      {/* Header & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-border/60">
        <div className="flex items-center gap-2.5">
          <div className="h-7 w-7 rounded-md bg-primary/10 text-primary flex items-center justify-center">
            <Calendar className="h-4 w-4" />
          </div>
          <div>
            <h3 className="font-mono text-sm font-bold text-foreground">Calendar</h3>
          </div>
        </div>
        <div>
          <div className="flex items-center gap-1 bg-muted/60 rounded-lg p-0.5 border border-border/80">
            <button
              type="button"
              onClick={handlePrevMonth}
              className="p-3 rounded hover:bg-muted text-muted-foreground hover:text-foreground cursor-pointer"
              title="Previous month"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="px-2 text-xs font-mono font-bold text-foreground whitespace-nowrap min-w-[120px] text-center">
              {monthName}
            </span>
            <button
              type="button"
              onClick={handleNextMonth}
              className="p-3 rounded hover:bg-muted text-muted-foreground hover:text-foreground cursor-pointer"
              title="Next month"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* 7-Day Column Headers */}
      <div className="grid grid-cols-7 gap-0.5 sm:gap-2 text-center text-[10px] font-mono text-muted-foreground uppercase">
        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day) => (
          <div key={day} className="py-1">
            {day}
          </div>
        ))}
      </div>

      {/* Calendar Grid */}
      <div className="grid grid-cols-7 gap-0.5 sm:gap-2">
        {daysGrid.map((day, idx) => {
          if (!day) {
            return <div key={`empty-${idx}`} className="h-14 sm:h-16 rounded-lg bg-muted/10 opacity-30" />
          }

          const hasActivity = day.inflow > 0 || day.outflow > 0
          const isPositive = day.net > 0
          const isNegative = day.net < 0
          const isSelected = selectedDay?.dateStr === day.dateStr

          // Intensity classes
          let bgClass = 'bg-muted/30 border-border/60 hover:border-primary/40'
          if (isPositive) {
            bgClass =
              day.net > 1000
                ? 'bg-emerald-500/30 border-emerald-500/50 text-emerald-400'
                : 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400'
          } else if (isNegative) {
            bgClass =
              Math.abs(day.net) > 500
                ? 'bg-destructive/30 border-destructive/50 text-rose-400'
                : 'bg-destructive/15 border-destructive/30 text-rose-400'
          }

          return (
            <button
              key={day.dateStr}
              type="button"
              style={{ containerType: 'inline-size' }}
              aria-pressed={isSelected}
              aria-label={day.dateStr + ' · ' + formatCurrency(day.net)}
              onClick={() => {
                setSelectedDate(isSelected ? null : day.dateStr)
                if (!isSelected)
                  requestAnimationFrame(() =>
                    document.getElementById('day-detail')?.scrollIntoView({ block: 'nearest' }),
                  )
              }}
              className={`h-14 sm:h-16 py-2 px-0 rounded-lg border text-center flex flex-col items-center justify-between min-w-0 transition-all cursor-pointer relative ${bgClass} ${
                isSelected ? 'ring-2 ring-primary border-primary shadow-sm' : ''
              }`}
              title={`${day.dateStr}: ${hasActivity ? `${isPositive ? '+' : ''}${formatCurrency(day.net)}` : 'No activity'}`}
            >
              <span className="font-mono text-[10px] sm:text-xs font-bold text-foreground">{day.dayNum}</span>

              {hasActivity && (
                <span
                  className="day-net w-full text-center font-semibold tabular-nums tracking-tight"
                  style={{ fontSize: 'min(14px,' + 155 / dayAmount(day.net).length + 'cqi)' }}
                >
                  {isMasked ? '•••' : dayAmount(day.net)}
                </span>
              )}
            </button>
          )
        })}
      </div>

      {/* Selected Day Transaction Drawer */}
      {selectedDay && (
        <div
          id="day-detail"
          style={{ scrollMarginBottom: 100 }}
          className="p-3.5 rounded-xl border border-border bg-muted/40 animate-in fade-in-0 space-y-2.5"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs font-bold text-foreground">
                {formatDate(selectedDay.dateStr)}
              </span>
              <span
                className={`text-[10px] font-mono font-bold px-1.5 py-0.2 rounded ${
                  selectedDay.net >= 0
                    ? 'bg-emerald-500/15 text-emerald-500'
                    : 'bg-destructive/15 text-destructive'
                }`}
              >
                Net: {selectedDay.net >= 0 ? '+' : ''}
                {formatCurrency(selectedDay.net)}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setSelectedDate(null)}
              className="p-1 rounded text-muted-foreground hover:text-foreground cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          {selectedDay.txs.length === 0 ? (
            <p className="text-xs font-mono text-muted-foreground">No transactions recorded on this date.</p>
          ) : (
            <div className="space-y-1.5 divide-y divide-border/40">
              {selectedDay.txs.map((t) => (
                <div
                  key={t.id}
                  className="pt-1.5 first:pt-0 flex items-center justify-between text-xs font-mono"
                >
                  <div className="flex items-center gap-2 truncate">
                    <Receipt className="h-3.5 w-3.5 text-primary shrink-0" />
                    <span className="font-medium text-foreground truncate">{t.note || 'Untitled'}</span>
                    {t.payee && <span className="text-[10px] text-muted-foreground">@{t.payee}</span>}
                  </div>
                  <span
                    className={`font-bold shrink-0 ${
                      t.type === 'transfer'
                        ? 'text-muted-foreground'
                        : t.type === 'income'
                          ? 'text-emerald-500'
                          : 'text-red-500'
                    }`}
                  >
                    {t.type === 'transfer' ? '⇄ ' : t.type === 'income' ? '+' : '-'}
                    {formatCurrency(t.amount, t.currency)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
