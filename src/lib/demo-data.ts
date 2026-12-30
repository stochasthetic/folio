import type { Category, AccountTypeDefinition, FamilyMember } from './types'

export const DEFAULT_ACCOUNT_TYPES: AccountTypeDefinition[] = [
  { id: 'bank', label: 'Bank / Checking', nature: 'asset', color: '#3B82F6', icon: 'Landmark', isDefault: true },
  { id: 'cash', label: 'Physical Cash', nature: 'asset', color: '#10B981', icon: 'Wallet', isDefault: true },
  { id: 'investment', label: 'Investment / Brokerage', nature: 'asset', color: '#8B5CF6', icon: 'TrendingUp', isDefault: true },
  { id: 'credit', label: 'Credit Card', nature: 'liability', color: '#EF4444', icon: 'CreditCard', isDefault: true },
  { id: 'loan', label: 'Loan / Mortgage', nature: 'liability', color: '#F59E0B', icon: 'Home', isDefault: true },
]

export const INITIAL_CATEGORIES: Category[] = [
  { id: 'cat-transfer', name: 'Transfer', type: 'transfer', color: '#2674BC', icon: 'ArrowRightLeft' },
  // Income
  { id: 'cat-salary', name: 'Salary & Compensation', type: 'income', color: '#10B981', icon: 'Briefcase' },
  { id: 'cat-dividends', name: 'Dividends & Interest', type: 'income', color: '#3B82F6', icon: 'TrendingUp' },
  { id: 'cat-freelance', name: 'Freelance & Consulting', type: 'income', color: '#8B5CF6', icon: 'Code' },

  // Expenses (Hierarchical Categories)
  { id: 'cat-food', name: 'Food & Dining', type: 'expense', color: '#EF4444', icon: 'ShoppingBag' },
  { id: 'cat-groceries', name: 'Food & Groceries', type: 'expense', color: '#EF4444', icon: 'ShoppingBag', parentId: 'cat-food' },
  { id: 'cat-dining', name: 'Dining & Cafes', type: 'expense', color: '#EC4899', icon: 'Coffee', parentId: 'cat-food' },
  { id: 'cat-housing', name: 'Housing & Living', type: 'expense', color: '#F59E0B', icon: 'Home' },
  { id: 'cat-transport', name: 'Transport & Fuel', type: 'expense', color: '#6366F1', icon: 'Car' },
  { id: 'cat-tech', name: 'Tech & Subscriptions', type: 'expense', color: '#14B8A6', icon: 'Laptop' },
  { id: 'cat-health', name: 'Health & Wellness', type: 'expense', color: '#06B6D4', icon: 'Heart' },
  { id: 'cat-leisure', name: 'Travel & Leisure', type: 'expense', color: '#84CC16', icon: 'Compass' },
]
export const INITIAL_FAMILY_MEMBERS: FamilyMember[] = [
  { id: 'mem-self', name: 'Self', relationship: 'self', avatarColor: '#8B5CF6', isDefault: true },
]
