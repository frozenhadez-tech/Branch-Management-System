export const CATEGORIES = ['TICKETING', 'BILLS', 'NBI', 'PRINTING', 'DRIVING', 'SALON', 'FOOD', 'OTHER'] as const
export type Category = (typeof CATEGORIES)[number]

/** Branch business types — each one reports a different set of categories. */
export const BUSINESS_TYPES = ['TICKETING', 'DRIVING_SCHOOL', 'SALON', 'FOOD'] as const
export type BusinessType = (typeof BUSINESS_TYPES)[number]

/** Categories where `amount` is business income (sales). */
export const INCOME_CATEGORIES: Category[] = ['TICKETING', 'PRINTING', 'DRIVING', 'SALON', 'FOOD', 'OTHER']
/** Categories where `amount` is pass-through money collected for a third party. */
export const COLLECTION_CATEGORIES: Category[] = ['BILLS', 'NBI']

export interface ItemInput {
  category: string
  service: string
  transactions: number
  amount: number
  serviceFee: number
}

export interface ExpenseInput {
  category: string
  description: string
  amount: number
}

export const r2 = (n: number) => Math.round(n * 100) / 100

/**
 * Money model:
 *  - grossSales      = sales amounts (ticketing/printing/other) + all service fees  → business income
 *  - totalCollections = bills payments + NBI processing fees                        → pass-through
 *  - cashOnHand      = everything physically collected today
 *  - cashToDeposit   = cashOnHand - expenses paid from the drawer
 */
export function computeTotals(items: ItemInput[], expenses: ExpenseInput[]) {
  let incomeSales = 0
  let collections = 0
  let serviceFees = 0
  let transactions = 0

  for (const it of items) {
    if (INCOME_CATEGORIES.includes(it.category as Category)) incomeSales += it.amount
    else collections += it.amount
    serviceFees += it.serviceFee
    transactions += it.transactions
  }

  const totalExpenses = expenses.reduce((s, e) => s + e.amount, 0)
  const grossSales = incomeSales + serviceFees
  const cashOnHand = incomeSales + collections + serviceFees
  const cashToDeposit = cashOnHand - totalExpenses

  return {
    grossSales: r2(grossSales),
    totalServiceFees: r2(serviceFees),
    totalCollections: r2(collections),
    totalTransactions: transactions,
    cashOnHand: r2(cashOnHand),
    totalExpenses: r2(totalExpenses),
    cashToDeposit: r2(cashToDeposit),
  }
}
