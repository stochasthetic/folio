import { useState, useRef, type ReactNode } from 'react'
import { Check, ChevronDown } from 'lucide-react'
export interface MultiSelectOption {
  value: string
  label: string
  color?: string
  icon?: ReactNode
}
interface Props {
  options: MultiSelectOption[]
  selected: string[]
  onChange: (ids: string[]) => void
  placeholder: string
  allLabel?: string
  className?: string
}
export function MultiSelect({
  options,
  selected,
  onChange,
  placeholder,
  allLabel = 'All',
  className,
}: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const [query, setQuery] = useState('')
  const shown = options.filter((o) => o.label.toLowerCase().includes(query.trim().toLowerCase()))
  return (
    <div className={className}>
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={() => {
          setQuery('')
          ref.current?.showModal()
        }}
        className={
          'w-full flex justify-between items-center gap-1 rounded-xl min-h-11 px-3 text-sm border ' +
          (selected.length ? 'bg-primary/15 text-primary border-primary' : 'bg-muted/50')
        }
      >
        <span className="truncate">
          {selected.length === 1
            ? options.find((o) => o.value === selected[0])?.label
            : selected.length
              ? selected.length + ' ' + placeholder
              : allLabel + ' ' + placeholder}
        </span>
        <ChevronDown size={16} className="shrink-0" />
      </button>
      <dialog
        aria-label={placeholder}
        ref={ref}
        className="m-auto mt-auto mb-0 md:mb-auto w-full max-w-lg max-h-[85dvh] bg-card text-foreground rounded-t-3xl md:rounded-3xl backdrop:bg-black/60 p-0"
        onClick={(e) => {
          if (e.target === ref.current) ref.current.close()
        }}
      >
        <div className="flex flex-col p-4 gap-2 max-h-[83dvh] pb-[max(16px,env(safe-area-inset-bottom))]">
          <div className="flex justify-between items-center">
            <h3 className="font-semibold text-lg">{placeholder}</h3>
            <button type="button" className="text-primary min-h-11 px-3" onClick={() => onChange([])}>
              Reset
            </button>
          </div>
          {options.length > 7 && (
            <input
              type="search"
              aria-label={'Find ' + placeholder}
              placeholder={'Find ' + placeholder.toLowerCase()}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="rounded-xl bg-muted px-4 min-h-12 text-base"
            />
          )}
          <div className="overflow-y-auto overscroll-contain">
            {shown.map((o) => {
              const active = selected.includes(o.value)
              return (
                <button
                  type="button"
                  key={o.value}
                  aria-pressed={active}
                  className="flex gap-3 items-center w-full text-left min-h-12 py-2 px-3 rounded-xl aria-pressed:bg-primary/15 hover:bg-muted"
                  onClick={() =>
                    onChange(active ? selected.filter((v) => v !== o.value) : [...selected, o.value])
                  }
                >
                  {o.color && (
                    <span className="size-3 rounded-full shrink-0" style={{ backgroundColor: o.color }} />
                  )}
                  {o.icon}
                  <span className="flex-1 break-words">{o.label}</span>
                  {active && <Check size={20} />}
                </button>
              )
            })}
            {!shown.length && <p className="p-4 text-muted-foreground">No matches</p>}
          </div>
          <button
            type="button"
            className="rounded-2xl bg-primary text-primary-foreground min-h-12 font-semibold"
            onClick={() => ref.current?.close()}
          >
            Done · {selected.length || allLabel}
          </button>
        </div>
      </dialog>
    </div>
  )
}
