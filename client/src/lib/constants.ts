import type { BusinessType, Category } from './types'

export interface CategoryMeta {
  key: Category
  label: string
  hint: string
  nameLabel?: string // first-column header, defaults to "Service"
  txnLabel: string
  amountLabel: string
  feeLabel: string | null
  services: string[]
  allowCustom: boolean
}

export const CATEGORY_META: CategoryMeta[] = [
  {
    key: 'TICKETING',
    label: 'Encoders',
    hint: 'Heads catered and ticket sales per encoder',
    nameLabel: 'Encoder',
    txnLabel: 'Heads',
    amountLabel: 'Total Sales',
    feeLabel: null,
    services: [],
    allowCustom: true,
  },
  {
    key: 'NBI',
    label: 'NBI Clearance',
    hint: 'Primary service — applicants, processing fees and service fees',
    txnLabel: 'Applicants',
    amountLabel: 'Processing Fees',
    feeLabel: 'Service Fees',
    services: ['NBI Clearance'],
    allowCustom: false,
  },
  {
    key: 'BILLS',
    label: 'Bills Payment',
    hint: 'Amounts collected for billers plus your service fees',
    txnLabel: 'Transactions',
    amountLabel: 'Collections',
    feeLabel: 'Service Fees',
    services: ['Electric Bills', 'Water Bills', 'Internet Bills', 'Government Payments', 'Other Bills'],
    allowCustom: false,
  },
  {
    key: 'PRINTING',
    label: 'Printing & Photocopy',
    hint: 'Prints, copies, scans, lamination, ID pictures',
    txnLabel: 'Transactions',
    amountLabel: 'Total Sales',
    feeLabel: null,
    services: ['B&W Prints', 'Colored Prints', 'Photocopy', 'Scanning', 'Lamination', 'ID Picture', 'Other Printing'],
    allowCustom: false,
  },
  {
    key: 'DRIVING',
    label: 'Driving School',
    hint: 'Course enrollments — students and fees collected',
    nameLabel: 'Course',
    txnLabel: 'Students',
    amountLabel: 'Course Fees',
    feeLabel: null,
    services: [
      'Theoretical Driving Course (TDC)',
      'Practical Driving Course — Motorcycle',
      'Practical Driving Course — Car',
      'Refresher Course',
      'Other Driving Service',
    ],
    allowCustom: false,
  },
  {
    key: 'SALON',
    label: 'Hair & Nail Salon',
    hint: 'Salon services rendered — clients and sales',
    txnLabel: 'Clients',
    amountLabel: 'Total Sales',
    feeLabel: null,
    services: [
      'Haircut',
      'Hair Color',
      'Hair Treatment',
      'Rebond / Perm',
      'Manicure',
      'Pedicure',
      'Nail Art / Gel',
      'Foot Spa',
      'Other Salon Service',
    ],
    allowCustom: false,
  },
  {
    key: 'FOOD',
    label: 'Food & Beverage',
    hint: 'Food and drink sales per menu group — orders and sales',
    nameLabel: 'Menu group',
    txnLabel: 'Orders',
    amountLabel: 'Total Sales',
    feeLabel: null,
    services: ['Meals', 'Snacks & Sides', 'Coffee & Hot Drinks', 'Cold Drinks', 'Desserts & Pastries', 'Takeout & Delivery'],
    allowCustom: true,
  },
  {
    key: 'OTHER',
    label: 'Other Income',
    hint: 'Custom services — passport assistance, PSA, insurance, loading…',
    txnLabel: 'Transactions',
    amountLabel: 'Total Sales',
    feeLabel: 'Service Fees',
    services: ['Passport Assistance', 'PSA Assistance', 'Insurance', 'E-Loading'],
    allowCustom: true,
  },
]

export const CATEGORY_LABELS: Record<string, string> = Object.fromEntries(
  CATEGORY_META.map((c) => [c.key, c.label]),
)

// ----- branch business types -----

export const BUSINESS_TYPES: { value: BusinessType; label: string }[] = [
  { value: 'TICKETING', label: 'Ticketing & Payments' },
  { value: 'DRIVING_SCHOOL', label: 'Driving School' },
  { value: 'SALON', label: 'Hair & Nail Salon' },
  { value: 'FOOD', label: 'Food & Beverage' },
]

export const BUSINESS_TYPE_LABELS: Record<string, string> = Object.fromEntries(
  BUSINESS_TYPES.map((t) => [t.value, t.label]),
)

/** Which report categories each business type submits. */
export const BUSINESS_CATEGORIES: Record<BusinessType, Category[]> = {
  TICKETING: ['TICKETING', 'NBI', 'BILLS', 'PRINTING', 'OTHER'],
  DRIVING_SCHOOL: ['DRIVING', 'OTHER'],
  SALON: ['SALON', 'OTHER'],
  FOOD: ['FOOD', 'OTHER'],
}

export const categoriesFor = (businessType?: string | null): CategoryMeta[] => {
  const keys = BUSINESS_CATEGORIES[(businessType ?? 'TICKETING') as BusinessType] ?? BUSINESS_CATEGORIES.TICKETING
  return CATEGORY_META.filter((m) => keys.includes(m.key))
}

export const STOCK_UNITS = ['kg', 'g', 'L', 'mL', 'pcs', 'packs', 'bottles', 'cans', 'trays', 'sacks']

/** Fired after any stock change so the top-bar low-stock alert refreshes immediately. */
export const STOCK_CHANGED_EVENT = 'bms:stock-changed'

export const EXPENSE_CATEGORIES = ['Supplies', 'Transportation', 'Repairs', 'Internet', 'Miscellaneous']

export const BANKS = ['BDO', 'BPI', 'Metrobank', 'Landbank', 'PNB', 'Security Bank', 'UnionBank', 'RCBC']

export const CHART_COLORS = ['#1f4e37', '#e8a33d', '#b3543f', '#579672', '#a96814']
