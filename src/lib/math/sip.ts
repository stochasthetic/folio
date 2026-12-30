export interface SipYearlyPoint {
  year: number
  investedCapital: number
  estimatedReturns: number
  totalValue: number
  inflationAdjustedValue: number
}

export interface SipCalculationResult {
  totalInvested: number
  estimatedReturns: number
  maturityValue: number
  inflationAdjustedValue: number
  wealthGainMultiplier: number
  yearlyBreakdown: SipYearlyPoint[]
}

export function calculateSip({
  monthlyInvestment,
  annualReturnRate,
  tenureYears,
  annualStepUpPercent = 0,
  initialLumpsum = 0,
  annualInflationRate = 0,
}: {
  monthlyInvestment: number
  annualReturnRate: number
  tenureYears: number
  annualStepUpPercent?: number
  initialLumpsum?: number
  annualInflationRate?: number
}): SipCalculationResult {
  const monthlyRate = annualReturnRate / (12 * 100)
  const yearlyBreakdown: SipYearlyPoint[] = []

  let currentMonthly = monthlyInvestment
  let totalInvested = initialLumpsum
  let runningPortfolio = initialLumpsum

  for (let year = 1; year <= tenureYears; year++) {
    // 12 months in this year
    for (let m = 1; m <= 12; m++) {
      totalInvested += currentMonthly
      runningPortfolio = (runningPortfolio + currentMonthly) * (1 + monthlyRate)
    }

    // Inflation discount factor for real purchasing power
    const inflationFactor = Math.pow(1 + annualInflationRate / 100, year)
    const realValue = runningPortfolio / inflationFactor

    yearlyBreakdown.push({
      year,
      investedCapital: Math.round(totalInvested),
      estimatedReturns: Math.round(Math.max(0, runningPortfolio - totalInvested)),
      totalValue: Math.round(runningPortfolio),
      inflationAdjustedValue: Math.round(realValue),
    })

    // Apply annual step-up for the next year
    if (annualStepUpPercent > 0) {
      currentMonthly = currentMonthly * (1 + annualStepUpPercent / 100)
    }
  }

  const finalPoint = yearlyBreakdown[yearlyBreakdown.length - 1] || {
    investedCapital: totalInvested,
    estimatedReturns: 0,
    totalValue: totalInvested,
    inflationAdjustedValue: totalInvested,
  }

  const multiplier = totalInvested > 0 ? Math.round((finalPoint.totalValue / totalInvested) * 10) / 10 : 1

  return {
    totalInvested: Math.round(totalInvested),
    estimatedReturns: finalPoint.estimatedReturns,
    maturityValue: finalPoint.totalValue,
    inflationAdjustedValue: finalPoint.inflationAdjustedValue,
    wealthGainMultiplier: multiplier,
    yearlyBreakdown,
  }
}
