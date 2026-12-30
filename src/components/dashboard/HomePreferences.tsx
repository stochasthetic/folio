import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowUp, ArrowDown, LayoutGrid } from 'lucide-react'
import { DEFAULT_OVERVIEW_WIDGETS as defaults, type OverviewWidgetConfig } from '@/lib/types'
import { useOverviewWidgets, useSaveOverviewWidgets } from '@/lib/queries'
import { ledger } from '@/lib/sync'
import { AdaptiveSheet } from '@/components/ui/adaptive-sheet'

const labels = {
  kpiCards: 'Balance & monthly overview',
  repeatYesterday: 'Repeat from yesterday',
  lastMonthFlow: 'Last 30 days',
  weeklyHabits: 'Spending habits',
  accountStrip: 'Accounts',
  trackedBudgets: 'Tracked budgets',
  recentTransactions: 'Recent transactions',
  reportLinks: 'Reports by category',
  calendarHeatmap: 'Calendar',
  trendProjections: 'Spending trend',
  financialGoals: 'Goals',
  insightsAlerts: 'Insights & upcoming bills',
  durationCharts: 'Cash flow & net worth charts',
  achievements: 'Achievements',
} satisfies Partial<Record<keyof OverviewWidgetConfig, string>>
type Section = keyof typeof labels
const sections = Object.keys(labels) as Section[]
const orderKey = 'folio_home_order'
export function useHomeOrder() {
  const { data = sections } = useQuery({
    queryKey: [orderKey],
    queryFn: () => {
      try {
        const raw: unknown = JSON.parse(ledger.getItem(orderKey) || '[]')
        if (Array.isArray(raw))
          return [...new Set([...raw.filter((s): s is Section => sections.includes(s)), ...sections])]
      } catch {
        /* Restore the default order for an invalid preference. */
      }
      return sections
    },
  })
  return data
}

export function HomePreferences() {
  const order = useHomeOrder()
  const { data: widgets = defaults } = useOverviewWidgets()
  const save = useSaveOverviewWidgets()
  const query = useQueryClient()
  function update(next: Section[]) {
    ledger.setItem(orderKey, JSON.stringify(next))
    query.setQueryData([orderKey], next)
  }
  function move(i: number, delta: number) {
    const next = [...order]
    next.splice(i + delta, 0, ...next.splice(i, 1))
    update(next)
  }
  function toggle(key: keyof OverviewWidgetConfig, title: string) {
    return (
      <button
        type="button"
        role="switch"
        aria-checked={widgets[key]}
        className="flex flex-1 items-center gap-2 justify-between py-2 min-h-12 text-left text-sm"
        onClick={() => save.mutate({ [key]: !widgets[key] })}
      >
        {title}
        <span
          className={
            'shrink-0 rounded-full p-1 w-10 ' + (widgets[key] ? 'bg-primary' : 'bg-muted-foreground/40')
          }
        >
          <span
            className={
              'block rounded-full bg-background size-4 transition-transform ' +
              (widgets[key] ? 'translate-x-4' : '')
            }
          />
        </span>
      </button>
    )
  }
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-2">
        {['Cards', 'Stacked', 'Compact'].map((s, i) => (
          <button
            key={s}
            type="button"
            className="rounded-xl text-sm bg-muted min-h-12 aria-pressed:bg-primary aria-pressed:text-primary-foreground"
            aria-pressed={i === (widgets.compactHome ? 2 : widgets.stackHome ? 1 : 0)}
            onClick={() => save.mutate({ stackHome: i === 1, compactHome: i === 2 })}
          >
            {s}
          </button>
        ))}
      </div>
      <section>
        <h3 className="font-semibold">Overview cards</h3>
        <div className="flex flex-col">
          {toggle('showIncome', 'Income')}
          {toggle('showExpense', 'Expenses')}
          {toggle('showNet', 'Net flow')}
        </div>
      </section>
      <section>
        <h3 className="font-semibold">Sections</h3>
        <p className="text-xs text-muted-foreground mb-2">
          Move sections up or down and hide any you don’t need.
        </p>
        {order.map((key, i) => (
          <div className="flex items-center border-b gap-1" key={key}>
            <button
              className="size-11 shrink-0 grid place-items-center disabled:opacity-20"
              aria-label={'Move ' + labels[key] + ' up'}
              disabled={i === 0}
              onClick={() => move(i, -1)}
              type="button"
            >
              <ArrowUp size={17} />
            </button>
            <button
              className="size-11 shrink-0 grid place-items-center disabled:opacity-20"
              aria-label={'Move ' + labels[key] + ' down'}
              disabled={i === order.length - 1}
              onClick={() => move(i, 1)}
              type="button"
            >
              <ArrowDown size={17} />
            </button>
            {toggle(key, labels[key])}
          </div>
        ))}
      </section>
      <button
        type="button"
        className="min-h-11 text-primary"
        onClick={() => {
          update(sections)
          save.mutate(defaults)
        }}
      >
        Reset Home layout
      </button>
    </div>
  )
}

export function HomeControls() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button
        type="button"
        aria-label="Customize Home"
        title="Customize Home"
        className="size-11 grid place-items-center rounded-xl bg-muted/60"
        onClick={() => setOpen(true)}
      >
        <LayoutGrid size={19} />
      </button>
      <AdaptiveSheet title="Customize Home" open={open} onClose={() => setOpen(false)}>
        <HomePreferences />
      </AdaptiveSheet>
    </>
  )
}
