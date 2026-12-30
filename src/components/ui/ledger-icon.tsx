import { DynamicIcon } from './dynamic-icon'
const names: Record<string, string> = {
  Food: 'Utensils',
  Transport: 'Car',
  Shopping: 'ShoppingBag',
  Groceries: 'ShoppingCart',
  Bills: 'ReceiptText',
  Grooming: 'Scissors',
  Fuel: 'Fuel',
  Housing: 'House',
  Travel: 'Plane',
  Gifts: 'Gift',
  Entertainment: 'Gamepad2',
  Education: 'GraduationCap',
  Fitness: 'Dumbbell',
  Salary: 'BriefcaseBusiness',
  Health: 'HeartPulse',
  Rent: 'KeyRound',
  Subscriptions: 'Repeat',
  Utilities: 'Zap',
  Family: 'Users',
  Outing: 'Sun',
  Investment: 'ChartNoAxesCombined',
  Stay: 'BedDouble',
  Services: 'Wrench',
  Purchases: 'Package',
  Refund: 'Undo2',
  Savings: 'PiggyBank',
  Fee: 'BadgePercent',
  Trade: 'TrendingUp',
  Interest: 'Percent',
  Cashbacks: 'Coins',
}
export function LedgerIcon({
  name,
  color,
  kind,
  icon,
  size = 16,
  className = '',
}: {
  name: string
  color: string
  kind?: string
  icon?: string
  size?: number
  className?: string
}) {
  const account = kind === 'credit' ? 'CreditCard' : kind === 'cash' ? 'Banknote' : 'Landmark'
  const resolved =
    icon && icon !== 'Tag'
      ? icon
      : kind
        ? account
        : names[name] || icon || 'Tag'
  return (
    <DynamicIcon
      aria-hidden="true"
      name={resolved}
      size={size}
      className={`shrink-0 ${className}`.trim()}
      style={{ color: 'color-mix(in srgb, ' + color + ' 65%, currentColor)' }}
    />
  )
}
