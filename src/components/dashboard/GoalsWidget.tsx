import { useState } from 'react'
import { Target, Plus, Clock, CheckCircle2 } from 'lucide-react'
import { useGoals } from '@/lib/queries'
import { FolioStore } from '@/lib/store'
import { usePrivacy } from '@/lib/privacy'
import { useCurrency } from '@/lib/currency'
import { GoalModal } from '@/components/modals/GoalModal'
import { formatDate } from '@/lib/utils'
import type { FinancialGoal } from '@/lib/types'

export function GoalsWidget() {
  const { data: goals = [] } = useGoals()
  const { defaultCurrency } = useCurrency()
  const [modalOpen, setModalOpen] = useState(false)
  const [editingGoal, setEditingGoal] = useState<FinancialGoal | null>(null)

  const cur = defaultCurrency

  const {formatAmount:formatCurrency}=usePrivacy()
  const rates=FolioStore.getRates()
  const rate=(currency=defaultCurrency)=>currency===defaultCurrency?1:rates[currency]
  const missing=goals.some(g=>!rate(g.currency))
  const totalTarget = goals.reduce((sum, g) => sum + g.targetAmount*(rate(g.currency)||0), 0)
  const totalSaved = goals.reduce((sum, g) => sum + g.currentAmount*(rate(g.currency)||0), 0)
  const totalPct = totalTarget > 0 ? Math.round((totalSaved / totalTarget) * 100) : 0

  return (
    <>
      <div className="rounded-xl border border-border bg-card p-4 sm:p-5 space-y-4">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-border/60">
          <div className="flex items-center gap-2.5">
            <div className="h-7 w-7 rounded-md bg-emerald-500/10 text-emerald-500 flex items-center justify-center">
              <Target className="h-4 w-4" />
            </div>
            <div>
              <h3 className="font-mono text-sm font-bold text-foreground">
                Financial Milestones & Goals
              </h3>
              <p className="text-[11px] text-muted-foreground font-mono">
                {missing?'Set currency rates for a combined total.':<>{formatCurrency(totalSaved, cur)} saved of {formatCurrency(totalTarget, cur)} total targets ({totalPct}%)</>}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setEditingGoal(null)
              setModalOpen(true)
            }}
            className="inline-flex items-center gap-1 text-xs font-mono text-primary font-bold hover:underline cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Target</span>
          </button>
        </div>

        {/* Goals Grid */}
        {goals.length === 0 ? (
          <div className="py-8 text-center text-xs font-mono text-muted-foreground border border-dashed border-border rounded-lg">
            No active targets set. Click "+ Add Target" to track savings goals.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {goals.map((goal) => {
              const pct = goal.targetAmount > 0 ? Math.min(100, Math.round((goal.currentAmount / goal.targetAmount) * 100)) : 0
              const remaining = Math.max(0, goal.targetAmount - goal.currentAmount)
              const isAchieved = goal.currentAmount >= goal.targetAmount

              return (
                <div
                  key={goal.id}
                  onClick={() => {
                    setEditingGoal(goal)
                    setModalOpen(true)
                  }}
                  className="rounded-xl border border-border bg-muted/20 hover:bg-muted/40 p-4 transition-all cursor-pointer flex flex-col justify-between group"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: goal.color }}
                        />
                        <span className="font-mono text-xs font-bold text-foreground group-hover:text-primary transition-colors truncate">
                          {goal.title}
                        </span>
                      </div>

                      {isAchieved ? (
                        <span className="text-[10px] font-mono font-bold text-emerald-500 bg-emerald-500/10 px-2 py-0.5 rounded-full flex items-center gap-1">
                          <CheckCircle2 className="h-3 w-3" />
                          Achieved
                        </span>
                      ) : (
                        <span className="text-[10px] font-mono text-muted-foreground">
                          {pct}%
                        </span>
                      )}
                    </div>

                    {/* Numbers */}
                    <div className="flex items-baseline justify-between text-xs font-mono">
                      <div>
                        <span className="text-base font-bold text-foreground tnum">
                          {formatCurrency(goal.currentAmount, goal.currency || cur)}
                        </span>
                      </div>
                      <span className="text-muted-foreground text-[11px] tnum">
                        Target: {formatCurrency(goal.targetAmount, goal.currency || cur)}
                      </span>
                    </div>

                    {/* Progress Bar */}
                    <div className="w-full bg-muted rounded-full h-2 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${pct}%`,
                          backgroundColor: isAchieved ? '#10B981' : goal.color || '#3B82F6',
                        }}
                      />
                    </div>
                  </div>

                  {/* Footer details */}
                  <div className="mt-3 pt-2.5 border-t border-border/50 flex items-center justify-between text-[10px] font-mono text-muted-foreground">
                    <div className="flex items-center gap-1">
                      <Clock className="h-3 w-3 text-muted-foreground" />
                      <span>{formatDate(goal.targetDate)}</span>
                    </div>

                    <span>
                      {isAchieved ? '100% funded' : `${formatCurrency(remaining, goal.currency || cur)} left`}
                    </span>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      <GoalModal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false)
          setEditingGoal(null)
        }}
        goal={editingGoal}
      />
    </>
  )
}
