export interface LiabilityItem {
  id: string
  name: string
  balance: number
  aprPercent: number
  minimumPayment: number
}

export interface PayoffStrategyResult {
  strategy: 'snowball' | 'avalanche'
  monthsToDebtFree: number
  totalInterestPaid: number
  totalAmountPaid: number
  monthlyPaymentTotal: number
  timeline: {
    month: number
    totalRemainingBalance: number
    debtsClearedCount: number
  }[]
}

export function simulateDebtPayoff({
  debts,
  extraMonthlyPayment = 0,
}: {
  debts: LiabilityItem[]
  extraMonthlyPayment?: number
}): {
  snowball: PayoffStrategyResult
  avalanche: PayoffStrategyResult
  interestDifference: number
  monthsDifference: number
} {
  const runSimulation = (strategy: 'snowball' | 'avalanche'): PayoffStrategyResult => {
    // Clone debts
    let active = debts.map((d) => ({
      ...d,
      currentBalance: d.balance,
    }))

    // Sort priority
    if (strategy === 'snowball') {
      active.sort((a, b) => a.currentBalance - b.currentBalance)
    } else {
      active.sort((a, b) => b.aprPercent - a.aprPercent)
    }

    let month = 0
    let totalInterest = 0
    let totalPrincipalPaid = 0
    const timeline = []
    const maxMonths = 360 // 30 years cap

    const baseMinSum = active.reduce((s, d) => s + d.minimumPayment, 0)
    const totalMonthlyBudget = baseMinSum + extraMonthlyPayment

    while (month < maxMonths) {
      const remainingDebts = active.filter((d) => d.currentBalance > 0.5)
      if (remainingDebts.length === 0) break

      month++
      let availableSnowball = extraMonthlyPayment

      // 1. Accrue monthly interest on all active debts
      for (const d of remainingDebts) {
        const monthlyApr = d.aprPercent / (12 * 100)
        const interest = d.currentBalance * monthlyApr
        totalInterest += interest
        d.currentBalance += interest

        // Pay minimum
        const minPay = Math.min(d.currentBalance, d.minimumPayment)
        d.currentBalance -= minPay
        totalPrincipalPaid += minPay

        // If min payment wasn't fully used because debt got cleared, roll extra into snowball
        if (d.minimumPayment > minPay) {
          availableSnowball += (d.minimumPayment - minPay)
        }
      }

      // Re-sort priority for remaining
      if (strategy === 'snowball') {
        remainingDebts.sort((a, b) => a.currentBalance - b.currentBalance)
      } else {
        remainingDebts.sort((a, b) => b.aprPercent - a.aprPercent)
      }

      // 2. Apply extra snowball payment to top priority debt
      for (const target of remainingDebts) {
        if (availableSnowball <= 0) break
        if (target.currentBalance <= 0.5) continue

        const extraToApply = Math.min(target.currentBalance, availableSnowball)
        target.currentBalance -= extraToApply
        totalPrincipalPaid += extraToApply
        availableSnowball -= extraToApply
      }

      const totalRemaining = active.reduce((s, d) => s + Math.max(0, d.currentBalance), 0)
      const cleared = active.filter((d) => d.currentBalance <= 0.5).length

      if (month % 3 === 0 || totalRemaining <= 0 || month === 1) {
        timeline.push({
          month,
          totalRemainingBalance: Math.round(totalRemaining),
          debtsClearedCount: cleared,
        })
      }
    }

    return {
      strategy,
      monthsToDebtFree: month,
      totalInterestPaid: Math.round(totalInterest),
      totalAmountPaid: Math.round(totalPrincipalPaid + totalInterest),
      monthlyPaymentTotal: Math.round(totalMonthlyBudget),
      timeline,
    }
  }

  const snowball = runSimulation('snowball')
  const avalanche = runSimulation('avalanche')

  return {
    snowball,
    avalanche,
    interestDifference: Math.max(0, snowball.totalInterestPaid - avalanche.totalInterestPaid),
    monthsDifference: Math.max(0, snowball.monthsToDebtFree - avalanche.monthsToDebtFree),
  }
}
