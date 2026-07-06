import type { Category } from './types'

export interface CategoryMeta {
  key: Category
  label: string
  hint: string
  txnLabel: string
  amountLabel: string
  feeLabel: string | null
  services: string[]
  allowCustom: boolean
}

export const CATEGORY_META: CategoryMeta[] = [
  {
    key: 'TICKETING',
    label: 'Ticketing',
    hint: 'Airline, ferry and bus ticket sales',
    txnLabel: 'Transactions',
    amountLabel: 'Total Sales',
    feeLabel: null,
    services: ['Airline Tickets', 'Ferry Tickets', 'Bus Tickets', 'Other Ticketing'],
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

export const EXPENSE_CATEGORIES = ['Supplies', 'Transportation', 'Repairs', 'Internet', 'Miscellaneous']

export const BANKS = ['BDO', 'BPI', 'Metrobank', 'Landbank', 'PNB', 'Security Bank', 'UnionBank', 'RCBC']

export const CHART_COLORS = ['#1f4e37', '#e8a33d', '#b3543f', '#579672', '#a96814']
