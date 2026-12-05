import { Router } from 'express'
import { z } from 'zod'
import path from 'path'
import fs from 'fs'
import crypto from 'crypto'
import multer from 'multer'
import { prisma } from '../lib/prisma'
import { config } from '../config'
import { ah, ApiError } from '../lib/errors'
import { requireAuth, requireAdmin, requireBranch } from '../middleware/auth'
import { audit } from '../lib/audit'
import { notifyAdmins, notifyBranch } from '../lib/notify'
import { computeTotals, r2 } from '../lib/calc'
import { todayStr, toDbDate, fromDbDate, monthRange, isValidDateStr } from '../lib/dates'

const router = Router()
router.use(requireAuth)

const peso = (n: number) => `₱${n.toLocaleString('en-PH', { minimumFractionDigits: 2 })}`

const itemSchema = z.object({
  category: z.enum(['TICKETING', 'BILLS', 'NBI', 'PRINTING', 'DRIVING', 'SALON', 'OTHER']),
  service: z.string().trim().min(1, 'Service name is required'),
  transactions: z.coerce.number().int().min(0),
  amount: z.coerce.number().min(0),
  serviceFee: z.coerce.number().min(0).default(0),
})

const expenseSchema = z.object({
  category: z.string().trim().min(1),
  description: z.string().trim().min(1, 'Expense description is required'),
  amount: z.coerce.number().min(0),
})

const depositSchema = z.object({
  amount: z.coerce.number().min(0),
  bankName: z.string().trim().min(1, 'Bank name is required'),
  depositDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid deposit date'),
  depositTime: z.string().trim().optional().nullable(),
  referenceNumber: z.string().trim().optional().nullable(),
})

// First Time Job Seekers (RA 11261) — free NBI clearance, recorded for compliance
const ftjsSchema = z.object({
  fullName: z.string().trim().min(1, 'Applicant name is required').max(120),
  contactNumber: z.string().trim().max(30).optional().nullable(),
  address: z.string().trim().max(250).optional().nullable(),
})

const reportBodySchema = z.object({
  reportDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  staffName: z.string().trim().min(1, 'Staff name is required'),
  remarks: z.string().trim().max(2000).optional().nullable(),
  items: z.array(itemSchema),
  expenses: z.array(expenseSchema).default([]),
  ftjs: z.array(ftjsSchema).default([]),
  deposit: depositSchema.optional().nullable(),
  discrepancyReason: z.string().trim().max(500).optional().nullable(),
})

function prepare(body: z.infer<typeof reportBodySchema>) {
  const items = body.items.filter((i) => i.transactions > 0 || i.amount > 0 || i.serviceFee > 0)
  const totals = computeTotals(items, body.expenses)
  const difference = body.deposit ? r2(body.deposit.amount - totals.cashToDeposit) : 0
  if (body.deposit && Math.abs(difference) >= 0.01 && !body.discrepancyReason?.trim()) {
    throw new ApiError(
      400,
      `Deposit (${peso(body.deposit.amount)}) does not match cash to deposit (${peso(totals.cashToDeposit)}). Please explain the difference before submitting.`,
    )
  }
  return { items, totals, difference }
}

const reportInclude = {
  branch: { select: { id: true, code: true, name: true } },
  submittedBy: { select: { id: true, fullName: true } },
  reviewedBy: { select: { id: true, fullName: true } },
  items: true,
  expenses: true,
  ftjsApplicants: true,
} as const

// ---------- list ----------
router.get(
  '/',
  ah(async (req, res) => {
    const q = req.query as Record<string, string | undefined>
    const page = Math.max(1, Number(q.page) || 1)
    const pageSize = Math.min(100, Math.max(1, Number(q.pageSize) || 20))

    const where: Record<string, unknown> = {}
    if (req.user!.role === 'BRANCH') where.branchId = req.user!.branchId
    else if (q.branchId) where.branchId = q.branchId
    if (q.status) where.status = q.status
    if (q.month && /^\d{4}-\d{2}$/.test(q.month)) {
      const [s, e] = monthRange(q.month)
      where.reportDate = { gte: s, lt: e }
    } else {
      const range: Record<string, Date> = {}
      if (q.from && isValidDateStr(q.from)) range.gte = toDbDate(q.from)
      if (q.to && isValidDateStr(q.to)) range.lte = toDbDate(q.to)
      if (Object.keys(range).length) where.reportDate = range
    }
    if (q.deposit === 'with') where.depositAmount = { not: null }
    if (q.deposit === 'without') where.depositAmount = null
    if (q.deposit === 'mismatch') where.depositDifference = { not: 0 }

    const [total, rows] = await Promise.all([
      prisma.dailyReport.count({ where }),
      prisma.dailyReport.findMany({
        where,
        include: {
          branch: { select: { id: true, code: true, name: true } },
          submittedBy: { select: { fullName: true } },
        },
        orderBy: [{ reportDate: 'desc' }, { submittedAt: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ])
    res.json({ rows, total, page, pageSize })
  }),
)

// ---------- branch: today's report ----------
router.get(
  '/today',
  requireBranch,
  ah(async (req, res) => {
    const report = await prisma.dailyReport.findUnique({
      where: {
        branchId_reportDate: { branchId: req.user!.branchId!, reportDate: toDbDate(todayStr()) },
      },
      include: reportInclude,
    })
    res.json({ report, date: todayStr() })
  }),
)

// ---------- admin: branches with no report for a date ----------
router.get(
  '/missing',
  requireAdmin,
  ah(async (req, res) => {
    const dateStr = typeof req.query.date === 'string' && isValidDateStr(req.query.date) ? req.query.date : todayStr()
    const branches = await prisma.branch.findMany({ where: { isActive: true }, orderBy: { code: 'asc' } })
    const reports = await prisma.dailyReport.findMany({
      where: { reportDate: toDbDate(dateStr) },
      select: { branchId: true },
    })
    const submitted = new Set(reports.map((r) => r.branchId))
    res.json({
      date: dateStr,
      missing: branches.filter((b) => !submitted.has(b.id)).map((b) => ({ id: b.id, code: b.code, name: b.name })),
    })
  }),
)

// ---------- monthly summary (per-day rows + totals) ----------
router.get(
  '/monthly-summary',
  ah(async (req, res) => {
    const month = typeof req.query.month === 'string' && /^\d{4}-\d{2}$/.test(req.query.month)
      ? req.query.month
      : todayStr().slice(0, 7)
    const branchId =
      req.user!.role === 'BRANCH' ? req.user!.branchId! : (req.query.branchId as string | undefined)

    const [start, end] = monthRange(month)
    const reports = await prisma.dailyReport.findMany({
      where: { reportDate: { gte: start, lt: end }, ...(branchId ? { branchId } : {}) },
      include: { branch: { select: { code: true, name: true } } },
      orderBy: { reportDate: 'asc' },
    })

    const byDay = new Map<string, { date: string; grossSales: number; totalServiceFees: number; totalCollections: number; totalTransactions: number; deposits: number; reports: number }>()
    for (const r of reports) {
      if (r.status === 'REJECTED') continue
      const key = fromDbDate(r.reportDate)
      const row = byDay.get(key) ?? { date: key, grossSales: 0, totalServiceFees: 0, totalCollections: 0, totalTransactions: 0, deposits: 0, reports: 0 }
      row.grossSales = r2(row.grossSales + r.grossSales)
      row.totalServiceFees = r2(row.totalServiceFees + r.totalServiceFees)
      row.totalCollections = r2(row.totalCollections + r.totalCollections)
      row.totalTransactions += r.totalTransactions
      row.deposits = r2(row.deposits + (r.depositAmount ?? 0))
      row.reports += 1
      byDay.set(key, row)
    }
    const days = [...byDay.values()]
    const totals = days.reduce(
      (t, d) => ({
        grossSales: r2(t.grossSales + d.grossSales),
        totalServiceFees: r2(t.totalServiceFees + d.totalServiceFees),
        totalCollections: r2(t.totalCollections + d.totalCollections),
        totalTransactions: t.totalTransactions + d.totalTransactions,
        deposits: r2(t.deposits + d.deposits),
        reports: t.reports + d.reports,
      }),
      { grossSales: 0, totalServiceFees: 0, totalCollections: 0, totalTransactions: 0, deposits: 0, reports: 0 },
    )
    res.json({ month, days, totals })
  }),
)

// ---------- single report ----------
router.get(
  '/:id',
  ah(async (req, res) => {
    const report = await prisma.dailyReport.findUnique({ where: { id: req.params.id }, include: reportInclude })
    if (!report) throw new ApiError(404, 'Report not found.')
    if (req.user!.role === 'BRANCH' && report.branchId !== req.user!.branchId) {
      throw new ApiError(403, 'You can only view your own branch reports.')
    }
    res.json(report)
  }),
)

// ---------- submit ----------
router.post(
  '/',
  requireBranch,
  ah(async (req, res) => {
    const body = reportBodySchema.parse(req.body)
    const dateStr = body.reportDate ?? todayStr()
    if (!isValidDateStr(dateStr)) throw new ApiError(400, 'Invalid report date.')
    if (dateStr > todayStr()) throw new ApiError(400, 'Cannot submit a report for a future date.')

    const branchId = req.user!.branchId!
    const existing = await prisma.dailyReport.findUnique({
      where: { branchId_reportDate: { branchId, reportDate: toDbDate(dateStr) } },
    })
    if (existing) throw new ApiError(409, `A report for ${dateStr} already exists. Open it to edit instead.`)

    const { items, totals, difference } = prepare(body)

    const report = await prisma.dailyReport.create({
      data: {
        branchId,
        reportDate: toDbDate(dateStr),
        staffName: body.staffName,
        remarks: body.remarks || null,
        submittedById: req.user!.id,
        ...totals,
        depositAmount: body.deposit?.amount ?? null,
        bankName: body.deposit?.bankName ?? null,
        depositDate: body.deposit ? toDbDate(body.deposit.depositDate) : null,
        depositTime: body.deposit?.depositTime || null,
        depositReference: body.deposit?.referenceNumber || null,
        depositDifference: difference,
        discrepancyReason: body.discrepancyReason?.trim() || null,
        items: { create: items },
        expenses: { create: body.expenses },
        ftjsApplicants: { create: body.ftjs },
      },
      include: reportInclude,
    })

    await notifyAdmins(
      {
        type: 'REPORT_SUBMITTED',
        title: 'Daily report submitted',
        message: `${report.branch.name} submitted its report for ${dateStr} — gross sales ${peso(totals.grossSales)}.`,
        link: `/reports/${report.id}`,
      },
      branchId,
    )
    if (body.deposit && Math.abs(difference) >= 0.01) {
      await notifyAdmins(
        {
          type: 'DEPOSIT_MISMATCH',
          title: difference < 0 ? 'Cash shortage reported' : 'Cash overage reported',
          message: `${report.branch.name} (${dateStr}): deposit ${peso(body.deposit.amount)} vs cash to deposit ${peso(totals.cashToDeposit)} — difference ${peso(difference)}. Reason: ${body.discrepancyReason}`,
          link: `/reports/${report.id}`,
        },
        branchId,
      )
    }
    await audit(req.user!, 'REPORT_SUBMIT', `Submitted report for ${dateStr} (gross ${peso(totals.grossSales)})`)
    res.status(201).json(report)
  }),
)

// ---------- edit (until approved) ----------
router.put(
  '/:id',
  requireBranch,
  ah(async (req, res) => {
    const existing = await prisma.dailyReport.findUnique({
      where: { id: req.params.id },
      include: { branch: true },
    })
    if (!existing || existing.branchId !== req.user!.branchId) throw new ApiError(404, 'Report not found.')
    if (existing.status === 'APPROVED') {
      throw new ApiError(400, 'This report has been approved and can no longer be edited.')
    }

    const body = reportBodySchema.parse(req.body)
    const { items, totals, difference } = prepare(body)
    const dateStr = fromDbDate(existing.reportDate)
    const wasRejected = existing.status === 'REJECTED'

    const [, , , report] = await prisma.$transaction([
      prisma.reportItem.deleteMany({ where: { reportId: existing.id } }),
      prisma.expense.deleteMany({ where: { reportId: existing.id } }),
      prisma.ftjsApplicant.deleteMany({ where: { reportId: existing.id } }),
      prisma.dailyReport.update({
        where: { id: existing.id },
        data: {
          staffName: body.staffName,
          remarks: body.remarks || null,
          status: 'PENDING',
          reviewedById: null,
          reviewedAt: null,
          rejectionReason: null,
          ...totals,
          depositAmount: body.deposit?.amount ?? null,
          bankName: body.deposit?.bankName ?? null,
          depositDate: body.deposit ? toDbDate(body.deposit.depositDate) : null,
          depositTime: body.deposit?.depositTime || null,
          depositReference: body.deposit?.referenceNumber || null,
          depositDifference: difference,
          discrepancyReason: body.discrepancyReason?.trim() || null,
          items: { create: items },
          expenses: { create: body.expenses },
          ftjsApplicants: { create: body.ftjs },
        },
        include: reportInclude,
      }),
    ])

    await notifyAdmins(
      {
        type: 'REPORT_EDITED',
        title: wasRejected ? 'Rejected report resubmitted' : 'Report edited after submission',
        message: `${existing.branch.name} ${wasRejected ? 'resubmitted' : 'edited'} its report for ${dateStr} — gross sales ${peso(totals.grossSales)}.`,
        link: `/reports/${report.id}`,
      },
      existing.branchId,
    )
    if (body.deposit && Math.abs(difference) >= 0.01) {
      await notifyAdmins(
        {
          type: 'DEPOSIT_MISMATCH',
          title: difference < 0 ? 'Cash shortage reported' : 'Cash overage reported',
          message: `${existing.branch.name} (${dateStr}): deposit ${peso(body.deposit.amount)} vs cash to deposit ${peso(totals.cashToDeposit)} — difference ${peso(difference)}. Reason: ${body.discrepancyReason}`,
          link: `/reports/${report.id}`,
        },
        existing.branchId,
      )
    }
    await audit(req.user!, 'REPORT_EDIT', `Edited report for ${dateStr}`)
    res.json(report)
  }),
)

// ---------- deposit slip upload ----------
// The stored extension is derived from the validated file type, never from the
// uploaded filename, and the file's first bytes are checked after upload. This
// stops e.g. an .html file being uploaded with a fake "image/jpeg" label.
const SLIP_TYPES: Record<string, { ext: string; magic: number[] }> = {
  'image/jpeg': { ext: '.jpg', magic: [0xff, 0xd8, 0xff] },
  'image/png': { ext: '.png', magic: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] },
  'application/pdf': { ext: '.pdf', magic: [0x25, 0x50, 0x44, 0x46, 0x2d] }, // %PDF-
}
const EXT_CONTENT_TYPE: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.pdf': 'application/pdf',
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, config.uploadDir),
  filename: (_req, file, cb) => {
    const ext = SLIP_TYPES[file.mimetype]?.ext ?? '.bin'
    cb(null, `slip-${Date.now()}-${crypto.randomBytes(16).toString('hex')}${ext}`)
  },
})
const upload = multer({
  storage,
  limits: { fileSize: config.maxUploadBytes, files: 1 },
  fileFilter: (_req, file, cb) => {
    if (SLIP_TYPES[file.mimetype]) cb(null, true)
    else cb(new ApiError(400, 'Only JPG, PNG, or PDF files are accepted.'))
  },
})

async function hasMagicBytes(filePath: string, magic: number[]): Promise<boolean> {
  const fh = await fs.promises.open(filePath, 'r')
  try {
    const buf = Buffer.alloc(magic.length)
    const { bytesRead } = await fh.read(buf, 0, magic.length, 0)
    return bytesRead === magic.length && magic.every((b, i) => buf[i] === b)
  } finally {
    await fh.close()
  }
}

const removeFile = (filePath: string) => fs.promises.unlink(filePath).catch(() => {})

router.post(
  '/:id/slip',
  requireBranch,
  upload.single('file'),
  ah(async (req, res) => {
    // multer has already written the file, so every failure path must delete it.
    try {
      const report = await prisma.dailyReport.findUnique({
        where: { id: req.params.id },
        include: { branch: true },
      })
      if (!report || report.branchId !== req.user!.branchId) throw new ApiError(404, 'Report not found.')
      if (report.status === 'APPROVED') throw new ApiError(400, 'This report is already approved.')
      if (!req.file) throw new ApiError(400, 'No file was uploaded.')

      const type = SLIP_TYPES[req.file.mimetype]
      if (!type || !(await hasMagicBytes(req.file.path, type.magic))) {
        throw new ApiError(400, 'That file is not a valid JPG, PNG, or PDF.')
      }

      const updated = await prisma.dailyReport.update({
        where: { id: report.id },
        data: {
          depositSlipPath: `/uploads/${req.file.filename}`,
          depositSlipName: req.file.originalname.slice(0, 200),
          depositUploadedAt: new Date(),
        },
        include: reportInclude,
      })

      if (report.depositSlipPath) {
        await removeFile(path.join(config.uploadDir, path.basename(report.depositSlipPath)))
      }

      await notifyAdmins(
        {
          type: 'SLIP_UPLOADED',
          title: 'Deposit slip uploaded',
          message: `${report.branch.name} uploaded a deposit slip for ${fromDbDate(report.reportDate)}.`,
          link: `/reports/${report.id}`,
        },
        report.branchId,
      )
      await audit(req.user!, 'DEPOSIT_UPLOAD', `Uploaded deposit slip for ${fromDbDate(report.reportDate)}`)
      res.json(updated)
    } catch (err) {
      if (req.file && !res.headersSent) await removeFile(req.file.path)
      throw err
    }
  }),
)

// ---------- deposit slip download (owning branch + admins only) ----------
router.get(
  '/:id/slip',
  ah(async (req, res) => {
    const report = await prisma.dailyReport.findUnique({
      where: { id: req.params.id },
      select: { branchId: true, depositSlipPath: true },
    })
    if (!report || (req.user!.role === 'BRANCH' && report.branchId !== req.user!.branchId)) {
      throw new ApiError(404, 'Report not found.')
    }
    if (!report.depositSlipPath) throw new ApiError(404, 'No deposit slip has been uploaded.')

    // basename() guards against path traversal if a stored path was ever tampered with.
    const fileName = path.basename(report.depositSlipPath)
    const contentType = EXT_CONTENT_TYPE[path.extname(fileName).toLowerCase()]
    const filePath = path.join(config.uploadDir, fileName)
    if (!contentType || !fs.existsSync(filePath)) throw new ApiError(404, 'Deposit slip file is missing.')

    res.setHeader('Content-Type', contentType)
    res.setHeader('Content-Disposition', 'inline')
    res.setHeader('Cache-Control', 'private, no-store')
    res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox")
    fs.createReadStream(filePath).on('error', () => res.destroy()).pipe(res)
  }),
)

// ---------- approve / reject ----------
router.post(
  '/:id/approve',
  requireAdmin,
  ah(async (req, res) => {
    const report = await prisma.dailyReport.findUnique({ where: { id: req.params.id }, include: { branch: true } })
    if (!report) throw new ApiError(404, 'Report not found.')
    if (report.status !== 'PENDING') throw new ApiError(400, `Only pending reports can be approved (current status: ${report.status}).`)

    const updated = await prisma.dailyReport.update({
      where: { id: report.id },
      data: { status: 'APPROVED', reviewedById: req.user!.id, reviewedAt: new Date(), rejectionReason: null },
      include: reportInclude,
    })
    await notifyBranch(report.branchId, {
      type: 'REPORT_APPROVED',
      title: 'Report approved',
      message: `Your report for ${fromDbDate(report.reportDate)} was approved by the Main Office.`,
      link: `/reports/${report.id}`,
    })
    await audit(req.user!, 'REPORT_APPROVE', `Approved ${report.branch.name} report for ${fromDbDate(report.reportDate)}`, {
      id: report.branchId,
      name: report.branch.name,
    })
    res.json(updated)
  }),
)

router.post(
  '/:id/reject',
  requireAdmin,
  ah(async (req, res) => {
    const { reason } = z.object({ reason: z.string().trim().min(3, 'A rejection reason is required') }).parse(req.body)
    const report = await prisma.dailyReport.findUnique({ where: { id: req.params.id }, include: { branch: true } })
    if (!report) throw new ApiError(404, 'Report not found.')
    if (report.status !== 'PENDING') throw new ApiError(400, `Only pending reports can be rejected (current status: ${report.status}).`)

    const updated = await prisma.dailyReport.update({
      where: { id: report.id },
      data: { status: 'REJECTED', reviewedById: req.user!.id, reviewedAt: new Date(), rejectionReason: reason },
      include: reportInclude,
    })
    await notifyBranch(report.branchId, {
      type: 'REPORT_REJECTED',
      title: 'Report rejected',
      message: `Your report for ${fromDbDate(report.reportDate)} was rejected: ${reason}. Please correct and resubmit.`,
      link: `/reports/${report.id}`,
    })
    await audit(req.user!, 'REPORT_REJECT', `Rejected ${report.branch.name} report for ${fromDbDate(report.reportDate)}: ${reason}`, {
      id: report.branchId,
      name: report.branch.name,
    })
    res.json(updated)
  }),
)

export default router
