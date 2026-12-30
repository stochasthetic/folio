import type { Category } from '../types'

interface KeywordRule {
  pattern: RegExp
  categoryId: string
}

const DEFAULT_RULES: KeywordRule[] = [
  // Groceries & Food
  {
    pattern: /whole\s*fds|trader\s*joe|safeway|kroger|aldi|costco|publix|market|grocery|supermarket|wegmans/i,
    categoryId: 'cat-groceries',
  },
  // Dining & Cafes
  {
    pattern: /starbucks|chipotle|doordash|uber\s*eats|grubhub|sweetgreen|mcdonald|dunkin|cafe|coffee|restaurant|bistro|bakery|sushi|pizza|diner/i,
    categoryId: 'cat-dining',
  },
  // Transport & Auto
  {
    pattern: /uber(?!.*eats)|lyft|mta|metro|transit|chevron|shell|exxon|mobil|bp|citgo|parking|speedway|gas/i,
    categoryId: 'cat-transport',
  },
  // Tech & Subscriptions
  {
    pattern: /github|aws|amazon\s*web|cloudflare|digitalocean|apple\.com|itunes|netflix|spotify|openai|chatgpt|google\s*(storage|cloud)|vercel|hulu/i,
    categoryId: 'cat-tech',
  },
  // Housing & Utilities
  {
    pattern: /rent|leasing|mortgage|electric|water|utility|coned|pge|broadband|comcast|verizon|at&t|internet/i,
    categoryId: 'cat-housing',
  },
  // Health & Wellness
  {
    pattern: /cvs|walgreens|pharmacy|clinic|hospital|dental|doctor|gym|fitness|equinox|planet\s*fit/i,
    categoryId: 'cat-health',
  },
  // Travel & Leisure
  {
    pattern: /airbnb|hotel|delta|united\s*air|american\s*air|marriott|hilton|booking\.com|expedia|amc|cinema/i,
    categoryId: 'cat-leisure',
  },
  // Income
  {
    pattern: /payroll|direct\s*dep|salary|employer|gusto|adp|paychex/i,
    categoryId: 'cat-salary',
  },
  {
    pattern: /interest\s*payment|dividend|yield/i,
    categoryId: 'cat-dividends',
  },
]

/**
 * Predicts the most appropriate category for a transaction description
 */
export function predictCategory(
  description: string,
  categories: Category[],
  fallbackType: 'expense' | 'income' = 'expense'
): string {
  if (!description) {
    const firstOfFallback = categories.find((c) => c.type === fallbackType)
    return firstOfFallback?.id || categories[0]?.id || ''
  }

  const desc = description.trim()

  for (const rule of DEFAULT_RULES) {
    if (rule.pattern.test(desc)) {
      const match = categories.find((c) => c.id === rule.categoryId)
      if (match) return match.id
    }
  }

  // Fallback to first category of the expected type
  const fallback = categories.find((c) => c.type === fallbackType)
  return fallback?.id || categories[0]?.id || ''
}
