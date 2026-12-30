export interface FireProjectionPoint {
  age: number
  year: number
  portfolioValue: number
  fireTarget: number
  isRetired: boolean
}

export interface FireMilestones {
  leanFireNumber: number
  traditionalFireNumber: number
  fatFireNumber: number
  coastFireNumber: number
  annualExpenses: number
  annualSavings: number
  yearsToFire: number
  projectedRetirementAge: number
  isAlreadyFire: boolean
  projectionCurve: FireProjectionPoint[]
}

export function calculateFireMilestones({
  currentAge,
  targetRetirementAge,
  currentNetWorth,
  monthlyExpenses,
  monthlySavings,
  safeWithdrawalRatePercent = 4.0,
  expectedReturnRatePercent = 7.0,
  inflationRatePercent = 3.0,
}: {
  currentAge: number
  targetRetirementAge: number
  currentNetWorth: number
  monthlyExpenses: number
  monthlySavings: number
  safeWithdrawalRatePercent?: number
  expectedReturnRatePercent?: number
  inflationRatePercent?: number
}): FireMilestones {
  const annualExpenses = monthlyExpenses * 12
  const annualSavings = monthlySavings * 12
  const swr = safeWithdrawalRatePercent / 100

  // Real return rate (after inflation)
  const realRate = (expectedReturnRatePercent - inflationRatePercent) / 100

  // FIRE numbers
  const traditionalFireNumber = Math.round(annualExpenses / swr)
  const leanFireNumber = Math.round((annualExpenses * 0.75) / swr)
  const fatFireNumber = Math.round((annualExpenses * 1.50) / swr)

  // Coast FIRE: amount needed today so that without any further savings,
  // it compounds at realRate until targetRetirementAge and reaches traditionalFireNumber
  const yearsToRetire = Math.max(1, targetRetirementAge - currentAge)
  const coastFireNumber = Math.round(traditionalFireNumber / Math.pow(1 + Math.max(0.01, realRate), yearsToRetire))

  const isAlreadyFire = currentNetWorth >= traditionalFireNumber

  // Build projection curve from current age up to age 75 (or at least 35 years)
  const maxAge = Math.max(75, currentAge + 35)
  const projectionCurve: FireProjectionPoint[] = []

  let runningPortfolio = Math.max(0, currentNetWorth)
  let yearsToFire = 0
  let achieved = isAlreadyFire
  const currentYear = new Date().getFullYear()

  for (let age = currentAge; age <= maxAge; age++) {
    const yearOffset = age - currentAge
    const year = currentYear + yearOffset

    projectionCurve.push({
      age,
      year,
      portfolioValue: Math.round(runningPortfolio),
      fireTarget: traditionalFireNumber,
      isRetired: achieved,
    })

    if (!achieved) {
      if (runningPortfolio >= traditionalFireNumber) {
        achieved = true
        yearsToFire = yearOffset
      } else {
        // Compound growth + annual savings contribution
        runningPortfolio = runningPortfolio * (1 + realRate) + annualSavings
      }
    } else {
      // In retirement: portfolio grows by real rate minus annual expenses
      runningPortfolio = Math.max(0, runningPortfolio * (1 + realRate) - annualExpenses)
    }
  }

  if (!achieved) {
    yearsToFire = maxAge - currentAge + 5 // Pushed beyond window
  }

  return {
    leanFireNumber,
    traditionalFireNumber,
    fatFireNumber,
    coastFireNumber,
    annualExpenses: Math.round(annualExpenses),
    annualSavings: Math.round(annualSavings),
    yearsToFire,
    projectedRetirementAge: Math.min(maxAge, currentAge + yearsToFire),
    isAlreadyFire,
    projectionCurve,
  }
}
