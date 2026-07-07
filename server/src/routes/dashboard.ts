import { Router } from 'express'
import dayjs from 'dayjs'
import { prisma } from '../lib/prisma'
import { ah } from '../lib/errors'
import { requireAuth, requireAdmin, requireBranch } from '../middleware/auth'
import { r2 } from '../lib/calc'
import { todayStr, toDbDate, fromDbDate, monthRange, isValidDateStr, DATE_FMT } from '../lib/dates'

const router = Router()
router.use(requireAuth)

router.get(
  '/admin',
  requireAdmin,
  ah(async (req, res) => {
    const dateStr = typeof req.query.date === 'string' && isValidDateStr(req.query.date) ? req.query.date : todayStr()

    const [branches, reports, pendingAll] = await Promise.all([
      prisma.branch.findMany({ where: { isActive: true }, orderBy: { code: 'asc' } }),
      prisma.dailyReport.findMany({ where: { reportDate: toDbDate(dateStr) }, include: { branch: true } }),
      prisma.dailyReport.count({ where: { status: 'PENDING' } }),
    ])

    const byBranch = branches.map((b) => {
      const r = reports.find((x) => x.branchId === b.id)
      return {
        branchId: b.id,
        code: b.code,
        name: b.name,
        reportId: r?.id ?? null,
        status: r ? r.status : 'MISSING',
        grossSales: r?.grossSales ?? 0,
        totalTransactions: r?.totalTransactions ?? 0,
        depositAmount: r?.depositAmount ?? null,
        depositDifference: r?.depositDifference ?? 0,
        hasSlip: Boolean(r?.depositSlipPath),
        staffName: r?.staffName ?? null,
        submittedAt: r?.submittedAt ?? null,
      }
    })

    const counted = reports.filter((r) => r.status !== 'REJECTED')
    const submitted = byBranch.filter((b) => b.reportId && b.status !== 'REJECTED')
    const ranked = [...submitted].sort((a, b) => b.grossSales - a.grossSales)

    res.json({
      date: dateStr,
      totals: {
        grossSales: r2(counted.reduce((s, r) => s + r.grossSales, 0)),
        collections: r2(counted.reduce((s, r) => s + r.totalCollections, 0)),
        deposits: r2(counted.reduce((s, r) => s + (r.depositAmount ?? 0), 0)),
        transactions: counted.reduce((s, r) => s + r.totalTransactions, 0),
        pendingToday: reports.filter((r) => r.status === 'PENDING').length,
        pendingAll,
        missing: byBranch.filter((b) => !b.reportId).length,
        branches: branches.length,
      },
      byBranch,
      topBranch: ranked[0] ?? null,
      bottomBranch: ranked.length > 1 ? ranked[ranked.length - 1] : null,
      missing: byBranch.filter((b) => !b.reportId).map((b) => ({ id: b.branchId, code: b.code, name: b.name })),
    })
  }),
)

router.get(
  '/admin/charts',
  requireAdmin,
  ah(async (_req, res) => {
    const today = todayStr()
    const start30 = dayjs(today).subtract(29, 'day').format(DATE_FMT)
    const start12 = dayjs(today).startOf('month').subtract(11, 'month').format(DATE_FMT)
    const [monthStart, monthEnd] = monthRange(today.slice(0, 7))

    const [reports12, items] = await Promise.all([
      prisma.dailyReport.findMany({
        where: { reportDate: { gte: toDbDate(start12) }, status: { not: 'REJECTED' } },
        include: { branch: { select: { code: true, name: true } } },
      }),
      prisma.reportItem.findMany({
        where: { report: { reportDate: { gte: monthStart, lt: monthEnd }, status: { not: 'REJECTED' } } },
        select: { category: true, transactions: true, amount: true, serviceFee: true },
      }),
    ])

    // Daily sales for the last 30 days (zero-filled)
    const daily: { date: string; grossSales: number; deposits: number }[] = []
    for (let i = 0; i < 30; i++) {
      const d = dayjs(start30).add(i, 'day').format(DATE_FMT)
      daily.push({ date: d, grossSales: 0, deposits: 0 })
    }
    const dailyMap = new Map(daily.map((d) => [d.date, d]))

    // Monthly sales for the last 12 months (zero-filled)
    const monthly: { month: string; grossSales: number; transactions: number }[] = []
    for (let i = 0; i < 12; i++) {
      monthly.push({ month: dayjs(start12).add(i, 'month').format('YYYY-MM'), grossSales: 0, transactions: 0 })
    }
    const monthlyMap = new Map(monthly.map((m) => [m.month, m]))

    const branchMap = new Map<string, { code: string; name: string; grossSales: number; transactions: number }>()
    const currentMonth = today.slice(0, 7)

    for (const r of reports12) {
      const dStr = fromDbDate(r.reportDate)
      const day = dailyMap.get(dStr)
      if (day) {
        day.grossSales = r2(day.grossSales + r.grossSales)
        day.deposits = r2(day.deposits + (r.depositAmount ?? 0))
      }
      const m = monthlyMap.get(dStr.slice(0, 7))
      if (m) {
        m.grossSales = r2(m.grossSales + r.grossSales)
        m.transactions += r.totalTransactions
      }
      if (dStr.slice(0, 7) === currentMonth) {
        const b = branchMap.get(r.branch.code) ?? { code: r.branch.code, name: r.branch.name, grossSales: 0, transactions: 0 }
        b.grossSales = r2(b.grossSales + r.grossSales)
        b.transactions += r.totalTransactions
        branchMap.set(r.branch.code, b)
      }
    }

    const INCOME = ['TICKETING', 'PRINTING', 'DRIVING', 'SALON', 'OTHER']
    const catMap = new Map<string, { category: string; transactions: number; income: number; volume: number }>()
    for (const it of items) {
      const c = catMap.get(it.category) ?? { category: it.category, transactions: 0, income: 0, volume: 0 }
      c.transactions += it.transactions
      c.income = r2(c.income + it.serviceFee + (INCOME.includes(it.category) ? it.amount : 0))
      c.volume = r2(c.volume + it.amount + it.serviceFee)
      catMap.set(it.category, c)
    }

    res.json({
      daily,
      monthly,
      byBranch: [...branchMap.values()].sort((a, b) => b.grossSales - a.grossSales),
      categories: [...catMap.values()],
      currentMonth,
    })
  }),
)

router.get(
  '/branch',
  requireBranch,
  ah(async (req, res) => {
    const branchId = req.user!.branchId!
    const tStr = todayStr()
    const [mStart, mEnd] = monthRange(tStr.slice(0, 7))

    const [today, monthReports, recent, pendingCount, rejectedCount] = await Promise.all([
      prisma.dailyReport.findUnique({
        where: { branchId_reportDate: { branchId, reportDate: toDbDate(tStr) } },
      }),
      prisma.dailyReport.findMany({
        where: { branchId, reportDate: { gte: mStart, lt: mEnd }, status: { not: 'REJECTED' } },
      }),
      prisma.dailyReport.findMany({ where: { branchId }, orderBy: { reportDate: 'desc' }, take: 7 }),
      prisma.dailyReport.count({ where: { branchId, status: 'PENDING' } }),
      prisma.dailyReport.count({ where: { branchId, status: 'REJECTED' } }),
    ])

    res.json({
      date: tStr,
      today,
      month: {
        grossSales: r2(monthReports.reduce((s, r) => s + r.grossSales, 0)),
        transactions: monthReports.reduce((s, r) => s + r.totalTransactions, 0),
        deposits: r2(monthReports.reduce((s, r) => s + (r.depositAmount ?? 0), 0)),
        serviceFees: r2(monthReports.reduce((s, r) => s + r.totalServiceFees, 0)),
        reports: monthReports.length,
      },
      recent,
      pendingCount,
      rejectedCount,
    })
  }),
)

export default router
