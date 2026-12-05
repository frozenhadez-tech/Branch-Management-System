export interface User {
  id: string
  username: string
  email: string
  fullName: string
  role: 'ADMIN' | 'BRANCH'
  branchId: string | null
  branchName: string | null
  branchCode?: string | null
  branchType?: BusinessType | null
  isActive?: boolean
  branch?: { id: string; code: string; name: string } | null
  createdAt?: string
}

export type BusinessType = 'TICKETING' | 'DRIVING_SCHOOL' | 'SALON' | 'FOOD'

export interface Branch {
  id: string
  code: string
  name: string
  businessType: BusinessType
  address?: string | null
  phone?: string | null
  isActive: boolean
  createdAt: string
  _count?: { users: number; reports: number }
}

export type ReportStatus = 'PENDING' | 'APPROVED' | 'REJECTED'
export type Category = 'TICKETING' | 'BILLS' | 'NBI' | 'PRINTING' | 'DRIVING' | 'SALON' | 'FOOD' | 'OTHER'

export interface ReportItem {
  id?: string
  category: Category
  service: string
  transactions: number
  amount: number
  serviceFee: number
}

export interface ExpenseRow {
  id?: string
  category: string
  description: string
  amount: number
}

/** First Time Job Seeker (RA 11261) — free NBI clearance, recorded for compliance. */
export interface FtjsApplicant {
  id?: string
  fullName: string
  contactNumber: string | null
  address: string | null
}

export interface Report {
  id: string
  branchId: string
  reportDate: string
  staffName: string
  status: ReportStatus
  remarks: string | null
  submittedAt: string
  updatedAt?: string
  reviewedAt: string | null
  rejectionReason: string | null
  grossSales: number
  totalServiceFees: number
  totalCollections: number
  totalTransactions: number
  cashOnHand: number
  totalExpenses: number
  cashToDeposit: number
  depositAmount: number | null
  bankName: string | null
  depositDate: string | null
  depositTime: string | null
  depositReference: string | null
  depositSlipPath: string | null
  depositSlipName: string | null
  depositUploadedAt: string | null
  depositDifference: number
  discrepancyReason: string | null
  branch?: { id: string; code: string; name: string }
  submittedBy?: { id?: string; fullName: string }
  reviewedBy?: { id?: string; fullName: string } | null
  items?: ReportItem[]
  expenses?: ExpenseRow[]
  ftjsApplicants?: FtjsApplicant[]
}

export interface Noti {
  id: string
  type: string
  title: string
  message: string
  link: string | null
  isRead: boolean
  createdAt: string
}

export interface BranchDayRow {
  branchId: string
  code: string
  name: string
  reportId: string | null
  status: ReportStatus | 'MISSING'
  grossSales: number
  totalTransactions: number
  depositAmount: number | null
  depositDifference: number
  hasSlip: boolean
  staffName: string | null
  submittedAt: string | null
}

export type StockCategory = 'INGREDIENT' | 'EQUIPMENT'

export interface Ingredient {
  id: string
  branchId: string
  category: StockCategory
  name: string
  unit: string
  quantity: number
  lowStockAt: number
  isLow: boolean
  isOut: boolean
  updatedByName?: string | null
  updatedAt: string
  branch?: { id: string; code: string; name: string }
}
