import { MultiSelect } from '@/components/ui/multi-select'
import { Filter, RotateCcw } from 'lucide-react'
import type { Category, Account, Budget, FilterDimension } from '@/lib/types'
import type { ReportFilters } from '@/lib/analytics/engine'
import { CollapsibleSection } from '@/components/ui/collapsible-section'
import { cn } from '@/lib/utils'

interface ReportFilterMatrixProps {
  filters: ReportFilters
  onChangeFilters: (updated: ReportFilters) => void
  categories: Category[]
  accounts: Account[]
  budgets: Budget[]
  allTags: string[]
  allPeople?: string[]
  embedded?: boolean
}

const EMPTY_DIMENSION: FilterDimension<string> = { mode: 'include', selected: [] }

export function ReportFilterMatrix({
  filters,
  onChangeFilters,
  categories,
  accounts,
  budgets,
  allTags,
  allPeople = [],
  embedded = false,
}: ReportFilterMatrixProps) {
  const peopleFilter = filters.people ?? EMPTY_DIMENSION

  const activeCount =
    filters.categories.selected.length +
    filters.accounts.selected.length +
    filters.tags.selected.length +
    filters.budgets.selected.length +
    peopleFilter.selected.length

  const handleResetFilters = () => {
    onChangeFilters({
      ...filters,
      categories: { mode: 'include', selected: [] },
      accounts: { mode: 'include', selected: [] },
      tags: { mode: 'include', selected: [] },
      budgets: { mode: 'include', selected: [] },
      people: { mode: 'include', selected: [] },
    })
  }

  const rows: {
    key: 'accounts' | 'categories' | 'budgets' | 'tags' | 'people'
    label: string
    item: FilterDimension<string>
    options: { value: string; label: string; color?: string }[]
  }[] = [
    {
      key: 'accounts',
      label: 'Accounts',
      item: filters.accounts,
      options: accounts.map((a) => ({ value: a.id, label: a.name, color: a.color })),
    },
    {
      key: 'categories',
      label: 'Categories',
      item: filters.categories,
      options: categories.map((c) => ({
        value: c.id,
        label: c.name + ' · ' + (c.id.startsWith('wallet-category-') ? 'Wallet · ' : '') + c.type,
        color: c.color,
      })),
    },
    {
      key: 'budgets',
      label: 'Budgets',
      item: filters.budgets,
      options: budgets.map((b) => ({
        value: b.id,
        label: b.name || categories.find((c) => c.id === b.categoryId)?.name || 'Budget',
      })),
    },
    {
      key: 'tags',
      label: 'Labels',
      item: filters.tags,
      options: allTags.map((tag) => ({ value: tag, label: tag })),
    },
    {
      key: 'people',
      label: 'People',
      item: peopleFilter,
      options: allPeople.map((person) => ({ value: person, label: person })),
    },
  ]

  const content = (
    <div className={cn('grid gap-3', embedded ? 'grid-cols-1' : 'md:grid-cols-2 pt-2')}>
      {rows.map(({ key, label, item, options }) => (
        <div key={key} className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-foreground">{label}</span>
            {item.selected.length > 0 && (
              <span className="text-[11px] text-muted-foreground">
                {item.mode === 'exclude' ? 'Excluding' : 'Including'} {item.selected.length}
              </span>
            )}
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              className={cn(
                'min-h-11 rounded-xl border px-3 text-sm font-medium capitalize shrink-0 cursor-pointer transition-colors',
                item.mode === 'exclude'
                  ? 'border-expense/40 bg-expense/10 text-expense'
                  : 'border-border bg-muted text-foreground hover:bg-muted/80',
              )}
              aria-label={`${item.mode} ${label.toLowerCase()}`}
              onClick={() =>
                onChangeFilters({
                  ...filters,
                  [key]: { ...item, mode: item.mode === 'exclude' ? 'include' : 'exclude' },
                })
              }
            >
              {item.mode}
            </button>
            <MultiSelect
              className="flex-1 min-w-0"
              options={options}
              selected={item.selected}
              placeholder={label}
              onChange={(selected) => onChangeFilters({ ...filters, [key]: { ...item, selected } })}
            />
          </div>
        </div>
      ))}
    </div>
  )

  if (embedded) return content

  return (
    <CollapsibleSection
      id="reports-filter-matrix"
      title="Filters"
      icon={<Filter className="h-4 w-4 text-primary" />}
      defaultOpen={activeCount > 0}
      badge={
        activeCount > 0 ? (
          <span className="text-[10px] bg-primary/20 text-primary px-2 py-0.5 rounded font-mono font-bold">
            {activeCount} active
          </span>
        ) : undefined
      }
      action={
        activeCount > 0 ? (
          <button
            type="button"
            onClick={handleResetFilters}
            className="flex items-center gap-1 min-h-11 px-2 text-xs font-mono text-muted-foreground hover:text-foreground transition-colors cursor-pointer mr-1"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset</span>
          </button>
        ) : undefined
      }
      className="rounded-xl border border-border bg-card p-4 sm:p-5"
    >
      {content}
    </CollapsibleSection>
  )
}
