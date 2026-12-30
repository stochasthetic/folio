import { useState } from 'react'
import type { ReportCategorySummary, ReportTagSummary } from '@/lib/types'
import { usePrivacy } from '@/lib/privacy'

interface ReportRankedTableProps {
  categories: ReportCategorySummary[]
  tags: ReportTagSummary[]
  onSelectCategory?: (categoryId: string) => void
}

export function ReportRankedTable({
  categories,
  tags,
  onSelectCategory,
}: ReportRankedTableProps) {
  const { formatAmount } = usePrivacy()
  const [groupBy, setGroupBy] = useState<'category' | 'tag'>('category')

  const items = groupBy === 'category' ? categories : tags

  return (
    <div className="space-y-4">
      {/* Table Controls */}
      <div className="flex items-center justify-between gap-3">
        <span className="text-xs font-mono text-muted-foreground uppercase">
          Ranked Volume Breakdown ({items.length})
        </span>

        {/* Category vs Label View Toggle */}
        <div className="flex items-center gap-1 bg-muted/60 p-0.5 rounded-lg border border-border text-xs font-mono">
          <button
            type="button"
            onClick={() => setGroupBy('category')}
            className={`min-h-11 px-3 py-1 rounded-md transition-all cursor-pointer ${
              groupBy === 'category'
                ? 'bg-card text-foreground font-bold shadow-2xs'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            By Category
          </button>
          <button
            type="button"
            onClick={() => setGroupBy('tag')}
            className={`min-h-11 px-3 py-1 rounded-md transition-all cursor-pointer ${
              groupBy === 'tag'
                ? 'bg-card text-foreground font-bold shadow-2xs'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            By Label
          </button>
        </div>
      </div>

      {items.length === 0 ? (
        <div className="p-8 text-center text-xs font-mono text-muted-foreground">
          No records match the active criteria
        </div>
      ) : (
        <div className="rounded-xl border border-border bg-card overflow-hidden">
          {/* Desktop Table View */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-border bg-muted/40 font-mono text-[11px] text-muted-foreground uppercase tracking-wider">
                  <th className="py-3 px-4 w-12 text-center">#</th>
                  <th className="py-3 px-4">
                    {groupBy === 'category' ? 'Category' : 'Label'}
                  </th>
                  <th className="py-3 px-4 text-right">Transactions</th>
                  <th className="py-3 px-4 text-right">Total Amount</th>
                  <th className="py-3 px-4 text-right">% of Total</th>
                  {groupBy === 'category' && (
                    <th className="py-3 px-4 text-right">Avg Size</th>
                  )}
                  <th className="py-3 px-4 w-36">Share</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {items.map((item, idx) => {
                  const isCat = 'categoryId' in item
                  const name = isCat ? item.categoryName : `#${item.tag}`
                  const color = isCat ? item.categoryColor : '#3B82F6'

                  return (
                    <tr
                      key={idx}
                      onClick={() => isCat && onSelectCategory?.(item.categoryId)}
                      className={`hover:bg-muted/30 transition-colors ${
                        isCat ? 'cursor-pointer' : ''
                      }`}
                    >
                      <td className="py-3 px-4 text-center font-mono text-muted-foreground font-bold">
                        {idx + 1}
                      </td>
                      <td className="py-3 px-4 font-semibold text-foreground">
                        <div className="flex items-center gap-2">
                          <span
                            className="h-2.5 w-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: color }}
                          />
                          <span>{name}</span>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-muted-foreground">
                        {item.transactionCount} txs
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-bold text-foreground tnum">
                        {formatAmount(item.totalAmount)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-bold text-primary tnum">
                        {item.percentOfTotal.toFixed(1)}%
                      </td>
                      {isCat && (
                        <td className="py-3 px-4 text-right font-mono text-muted-foreground tnum">
                          {formatAmount(item.averageTransaction)}
                        </td>
                      )}
                      <td className="py-3 px-4">
                        <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-300"
                            style={{
                              width: `${Math.min(item.percentOfTotal, 100)}%`,
                              backgroundColor: color,
                            }}
                          />
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Stacked Rows (Zero horizontal scroll) */}
          <div className="md:hidden divide-y divide-border">
            {items.map((item, idx) => {
              const isCat = 'categoryId' in item
              const name = isCat ? item.categoryName : `#${item.tag}`
              const color = isCat ? item.categoryColor : '#3B82F6'

              return (
                <div
                  key={idx}
                  onClick={() => isCat && onSelectCategory?.(item.categoryId)}
                  className={`p-3.5 space-y-1.5 hover:bg-muted/30 transition-colors ${
                    isCat ? 'cursor-pointer' : ''
                  }`}
                >
                  {/* Top Line: Name (left) & Total Amount (right) */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-mono text-xs font-bold text-muted-foreground">
                        #{idx + 1}
                      </span>
                      <span
                        className="h-2 w-2 rounded-full shrink-0"
                        style={{ backgroundColor: color }}
                      />
                      <span className="font-semibold text-xs text-foreground truncate">
                        {name}
                      </span>
                    </div>
                    <div className="font-mono text-xs font-bold text-foreground tnum shrink-0">
                      {formatAmount(item.totalAmount)}
                    </div>
                  </div>

                  {/* Middle Line: Progress bar */}
                  <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${Math.min(item.percentOfTotal, 100)}%`,
                        backgroundColor: color,
                      }}
                    />
                  </div>

                  {/* Bottom Line: Metadata */}
                  <div className="flex items-center justify-between text-[11px] font-mono text-muted-foreground pt-0.5">
                    <span>{item.transactionCount} transactions</span>
                    <span className="font-bold text-primary tnum">
                      {item.percentOfTotal.toFixed(1)}% of total
                    </span>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
