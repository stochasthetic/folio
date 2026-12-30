import type { Account, Budget, Category, Holding, RecurringSubscription } from '@/lib/types'
import { SUPPORTED_CURRENCIES } from '@/lib/currency'
import { useAccounts } from '@/lib/queries'

interface Props<T> {
  value: Partial<T>
  change: (v: Partial<T>) => void
}

const fields =
  'grid gap-3 grid-cols-2 text-xs rounded-xl bg-muted/30 p-3 [&_input:not([type=checkbox])]:block [&_input:not([type=checkbox])]:w-full [&_select]:block [&_select]:w-full [&_select]:mt-1 [&_select]:h-10 [&_select]:bg-background [&_select]:rounded-md [&_input:not([type=checkbox])]:bg-background [&_input:not([type=checkbox])]:h-10 [&_input:not([type=checkbox])]:px-2 [&_input:not([type=checkbox])]:mt-1 [&_input:not([type=checkbox])]:rounded-md'
const num = (s: string) => (s === '' ? undefined : Number(s))

export function BankFields({ value: v, change, type }: Props<Account> & { type: string }) {
  const { data: accounts = [] } = useAccounts()
  const isParent = (account: Account) => {
    const seen = new Set([v.id])
    let current: Account | undefined = account
    while (current) {
      if (seen.has(current.id)) return true
      seen.add(current.id)
      const parent: string | undefined = current.parentId
      current = accounts.find((a) => a.id === parent)
    }
    return false
  }
  return (
    <div className={fields}>
      <label>
        Currency
        <select value={v.currency} onChange={(e) => change({ ...v, currency: e.target.value })}>
          {[...new Set([...SUPPORTED_CURRENCIES.map((c) => c.code), v.currency])]
            .filter(Boolean)
            .map((code) => (
              <option key={code}>{code}</option>
            ))}
        </select>
      </label>
      <label>
        Parent account
        <select
          value={v.parentId || ''}
          onChange={(e) => change({ ...v, parentId: e.target.value || undefined })}
        >
          <option value="">None</option>
          {accounts
            .filter((a) => !isParent(a))
            .map((a) => (
              <option value={a.id} key={a.id}>
                {a.name}
              </option>
            ))}
        </select>
      </label>
      <label>
        Bank
        <input value={v.bankName || ''} onChange={(e) => change({ ...v, bankName: e.target.value })} />
      </label>
      <label>
        Last four digits
        <input
          inputMode="numeric"
          maxLength={4}
          value={v.accountNumber?.slice(-4) || ''}
          onChange={(e) => change({ ...v, accountNumber: e.target.value.replace(/\D/g, '') })}
        />
      </label>
      {type === 'credit' && (
        <>
          <label>
            Credit limit
            <input
              type="number"
              min={0}
              value={v.creditLimit ?? ''}
              onChange={(e) => change({ ...v, creditLimit: num(e.target.value) })}
            />
          </label>
          <label>
            Statement day
            <input
              type="number"
              min={1}
              max={31}
              value={v.statementDay ?? ''}
              onChange={(e) => change({ ...v, statementDay: num(e.target.value) })}
            />
          </label>
        </>
      )}
      {type === 'loan' && (
        <>
          <label>
            Annual interest (%)
            <input
              type="number"
              min={0}
              step=".01"
              value={v.annualRate ?? ''}
              onChange={(e) => change({ ...v, annualRate: num(e.target.value) })}
            />
          </label>
          <label>
            Monthly installment
            <input
              type="number"
              min={0}
              step=".01"
              value={v.installment ?? ''}
              onChange={(e) => change({ ...v, installment: num(e.target.value) })}
            />
          </label>
        </>
      )}
      {(type === 'credit' || type === 'loan') && (
        <>
          <label>
            Due day
            <input
              type="number"
              min={1}
              max={31}
              value={v.dueDay ?? ''}
              onChange={(e) => change({ ...v, dueDay: num(e.target.value) })}
            />
          </label>
          <label>
            Remind days before
            <input
              type="number"
              min={0}
              max={31}
              value={v.dueReminderDays ?? 3}
              onChange={(e) => change({ ...v, dueReminderDays: num(e.target.value) })}
            />
          </label>
        </>
      )}
      <label className="col-span-2">
        <input
          type="checkbox"
          checked={!!v.excluded}
          onChange={(e) => change({ ...v, excluded: e.target.checked })}
        />{' '}
        Exclude from net worth and spending plan
      </label>
      <label className="col-span-2">
        <input
          type="checkbox"
          checked={!!v.archived}
          onChange={(e) => change({ ...v, archived: e.target.checked })}
        />{' '}
        Archive account
      </label>
    </div>
  )
}

export function BudgetFields({
  value: v,
  change,
  categories,
  autoSum,
}: Props<Budget> & { categories: Category[]; autoSum: boolean }) {
  const { data: accounts = [] } = useAccounts()
  function checklist(
    key: 'accountIds' | 'categoryIds' | 'excludedCategoryIds',
    title: string,
    items: { name: string; id: string }[],
  ) {
    const selected = v[key] || []
    return (
      <details className="col-span-2">
        <summary className="cursor-pointer">
          {title} ({selected.length})
        </summary>
        <div className="max-h-44 overflow-y-auto mt-2">
          {items.map((item) => (
            <label key={item.id} className="block py-2">
              <input
                type="checkbox"
                checked={selected.includes(item.id)}
                onChange={(e) =>
                  change({
                    ...v,
                    [key]: e.target.checked
                      ? [...selected, item.id]
                      : selected.filter((id) => id !== item.id),
                  })
                }
              />{' '}
              {item.name}
            </label>
          ))}
        </div>
      </details>
    )
  }
  return (
    <div className={fields}>
      <label>
        Period
        <select
          aria-label="Period"
          value={v.period || 'monthly'}
          onChange={(e) => change({ ...v, period: e.target.value as Budget['period'] })}
        >
          {['weekly', 'monthly', 'yearly', 'custom'].map((p) => (
            <option key={p}>{p}</option>
          ))}
        </select>
      </label>
      <label>
        Alert at (%)
        <input
          type="number"
          min={1}
          max={100}
          value={v.alertPercent ?? 80}
          onChange={(e) => change({ ...v, alertPercent: num(e.target.value) })}
        />
      </label>
      {v.period === 'custom' ? (
        <>
          <label>
            Start
            <input
              type="date"
              value={v.customStartDate || ''}
              onChange={(e) => change({ ...v, customStartDate: e.target.value })}
            />
          </label>
          <label>
            End
            <input
              type="date"
              value={v.customEndDate || ''}
              onChange={(e) => change({ ...v, customEndDate: e.target.value })}
            />
          </label>
        </>
      ) : (
        <>
          {(!v.period || v.period === 'monthly') && (
            <label>
              Start day
              <input
                type="number"
                min={1}
                max={31}
                value={v.customStartDay ?? 1}
                onChange={(e) => change({ ...v, customStartDay: num(e.target.value) })}
              />
            </label>
          )}
          {!autoSum && (
            <label className="self-center">
              <input
                type="checkbox"
                checked={!!v.isRolling}
                onChange={(e) => change({ ...v, isRolling: e.target.checked })}
              />{' '}
              Carry surplus or deficit forward
            </label>
          )}
        </>
      )}
      {!v.manual && <>
      <label className="col-span-2">
        <input
          type="checkbox"
          checked={!!v.allExpenses}
          onChange={(e) => change({ ...v, allExpenses: e.target.checked })}
        />{' '}
        Track all expenses
      </label>
      {checklist('accountIds', 'Restrict to selected accounts', accounts)}
      {!v.allExpenses && checklist('categoryIds', 'Additional categories', categories)}
      {checklist('excludedCategoryIds', 'Exclude categories', categories)}
      </>}
    </div>
  )
}

export function ScheduleFields({
  value: v,
  change,
  accounts,
  accountId,
}: Props<RecurringSubscription> & { accounts: Account[]; accountId: string }) {
  return (
    <div className={fields}>
      <label>
        Type
        <select
          aria-label="Schedule type"
          value={v.type || 'expense'}
          onChange={(e) => change({ ...v, type: e.target.value as RecurringSubscription['type'] })}
        >
          <option>expense</option>
          <option>income</option>
          <option>transfer</option>
        </select>
      </label>
      <label>
        Remind days before
        <input
          type="number"
          min={0}
          max={31}
          value={v.reminderDaysBefore ?? 3}
          onChange={(e) => change({ ...v, reminderDaysBefore: num(e.target.value) })}
        />
      </label>
      {v.type === 'transfer' && (
        <label className="col-span-2">
          Transfer to
          <select
            value={v.transferToAccountId || ''}
            onChange={(e) => change({ ...v, transferToAccountId: e.target.value })}
          >
            <option value="">Choose destination</option>
            {accounts
              .filter(
                (a) =>
                  a.id !== accountId &&
                  !a.archived &&
                  a.currency === accounts.find((b) => b.id === accountId)?.currency,
              )
              .map((a) => (
                <option value={a.id} key={a.id}>
                  {a.name}
                </option>
              ))}
          </select>
        </label>
      )}
      <label>
        Skip until
        <input
          type="date"
          value={v.pausedUntil || ''}
          onChange={(e) => change({ ...v, pausedUntil: e.target.value || undefined })}
        />
      </label>
      <label className="self-center">
        <input
          type="checkbox"
          checked={v.active ?? true}
          onChange={(e) => change({ ...v, active: e.target.checked })}
        />{' '}
        Schedule enabled
      </label>
      <label className="col-span-2">
        <input
          type="checkbox"
          checked={!!v.autoRecord}
          onChange={(e) => change({ ...v, autoRecord: e.target.checked })}
        />{' '}
        Record automatically when Folio opens, including overdue dates
      </label>
    </div>
  )
}

export function DepositFields({ value: v, change }: Props<Holding>) {
  return (
    <div className={fields}>
      <label>
        Start date
        <input
          type="date"
          value={v.startDate || ''}
          onChange={(e) => change({ ...v, startDate: e.target.value })}
        />
      </label>
      <label>
        Maturity date
        <input
          type="date"
          value={v.maturityDate || ''}
          onChange={(e) => change({ ...v, maturityDate: e.target.value })}
        />
      </label>
      <label>
        Annual rate (%)
        <input
          type="number"
          min={0}
          step=".01"
          value={v.annualRate ?? ''}
          onChange={(e) => change({ ...v, annualRate: num(e.target.value) })}
        />
      </label>
      <label>
        Compounds per year
        <select
          value={v.compoundsPerYear || 4}
          onChange={(e) => change({ ...v, compoundsPerYear: Number(e.target.value) })}
        >
          {[1, 2, 4, 12, 365].map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
      </label>
    </div>
  )
}
