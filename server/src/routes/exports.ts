import { Router, Response } from 'express'
import ExcelJS from 'exceljs'
import PDFDocument from 'pdfkit'
import { prisma } from '../lib/prisma'
import { ah, ApiError } from '../lib/errors'
import { requireAuth, AuthedUser } from '../middleware/auth'
import { audit } from '../lib/audit'
import { r2 } from '../lib/calc'
import { toDbDate, fromDbDate, monthRange, isValidDateStr, todayStr } from '../lib/dates'

const router = Router()
router.use(requireAuth)

type Query = Record<string, string | undefined>

const money = (n: number | null | undefined) =>
  n == null ? '' : n.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

function buildWhere(user: AuthedUser, q: Query) {
  const where: Record<string, unknown> = {}
  if (user.role === 'BRANCH') where.branchId = user.branchId
  else if (q.branchId) where.branchId = q.branchId
  where.status = q.status ? q.status : { not: 'REJECTED' }
  let label = 'All dates'
  if (q.month && /^\d{4}-\d{2}$/.test(q.month)) {
    const [s, e] = monthRange(q.month)
    where.reportDate = { gte: s, lt: e }
    label = `Month of ${q.month}`
  } else {
    const range: Record<string, Date> = {}
    if (q.from && isValidDateStr(q.from)) range.gte = toDbDate(q.from)
    if (q.to && isValidDateStr(q.to)) range.lte = toDbDate(q.to)
    if (Object.keys(range).length) {
      where.reportDate = range
      label = `${q.from ?? '…'} to ${q.to ?? todayStr()}`
    }
  }
  return { where, label }
}

interface Col {
  header: string
  key: string
  width: number // Excel width
  pdf: number // PDF pt width (0 = omit from PDF)
  align?: 'left' | 'right'
  money?: boolean
}

async function sendXlsx(res: Response, filename: string, title: string, cols: Col[], rows: Record<string, unknown>[]) {
  const wb = new ExcelJS.Workbook()
  const ws = wb.addWorksheet('Report')
  ws.columns = cols.map((c) => ({ header: c.header, key: c.key, width: c.width }))
  rows.forEach((r) => ws.addRow(r))
  const head = ws.getRow(1)
  head.font = { bold: true, color: { argb: 'FFFFFFFF' } }
  head.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0D3B2E' } }
  cols.forEach((c) => {
    if (c.money) ws.getColumn(c.key).numFmt = '#,##0.00'
  })
  if (rows.length) ws.getRow(rows.length + 1).font = { bold: true }
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
  res.setHeader('Content-Disposition', `attachment; filename="${filename}.xlsx"`)
  await wb.xlsx.write(res)
  res.end()
}

function sendPdf(res: Response, filename: string, title: string, subtitle: string, cols: Col[], rows: Record<string, unknown>[]) {
  const pdfCols = cols.filter((c) => c.pdf > 0)
  const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 36 })
  res.setHeader('Content-Type', 'application/pdf')
  res.setHeader('Content-Disposition', `attachment; filename="${filename}.pdf"`)
  doc.pipe(res)

  doc.font('Helvetica-Bold').fontSize(16).fillColor('#0d3b2e').text(title)
  doc.font('Helvetica').fontSize(9).fillColor('#555555').text(`${subtitle} — amounts in PHP — generated ${todayStr()}`)
  doc.moveDown(0.8)

  const startX = doc.page.margins.left
  const totalW = pdfCols.reduce((s, c) => s + c.pdf, 0)
  const rowH = 17
  let y = doc.y

  const drawHeader = () => {
    doc.rect(startX, y, totalW, rowH).fill('#0d3b2e')
    doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(7.5)
    let x = startX
    for (const c of pdfCols) {
      doc.text(c.header, x + 4, y + 5, { width: c.pdf - 8, align: c.align ?? 'left', lineBreak: false })
      x += c.pdf
    }
    y += rowH
    doc.fillColor('#1a1a1a').font('Helvetica').fontSize(7.5)
  }
  drawHeader()

  rows.forEach((row, idx) => {
    if (y + rowH > doc.page.height - doc.page.margins.bottom) {
      doc.addPage()
      y = doc.page.margins.top
      drawHeader()
    }
    const isTotals = idx === rows.length - 1 && String(row[pdfCols[0].key] ?? '').startsWith('TOTAL')
    if (isTotals) doc.font('Helvetica-Bold')
    let x = startX
    for (const c of pdfCols) {
      const raw = row[c.key]
      const text = c.money && typeof raw === 'number' ? money(raw) : raw == null ? '' : String(raw)
      doc.text(text, x + 4, y + 5, { width: c.pdf - 8, align: c.align ?? 'left', lineBreak: false })
      x += c.pdf
    }
    doc
      .moveTo(startX, y + rowH)
      .lineTo(startX + totalW, y + rowH)
      .strokeColor('#dcd6c8')
      .lineWidth(0.5)
      .stroke()
    if (isTotals) doc.font('Helvetica')
    y += rowH
  })
  doc.end()
}

async function send(res: Response, format: string, filename: string, title: string, subtitle: string, cols: Col[], rows: Record<string, unknown>[]) {
  if (format === 'pdf') return sendPdf(res, filename, title, subtitle, cols, rows)
  return sendXlsx(res, filename, title, cols, rows)
}

// ---------- sales reports export (detailed or grouped) ----------
router.get(
  '/reports',
  ah(async (req, res) => {
    const q = req.query as Query
    const format = q.format === 'pdf' ? 'pdf' : 'xlsx'
    const groupBy = ['day', 'month', 'branch'].includes(q.groupBy ?? '') ? q.groupBy! : 'none'
    const { where, label } = buildWhere(req.user!, q)

    const reports = await prisma.dailyReport.findMany({
      where,
      include: { branch: { select: { code: true, name: true } } },
      orderBy: [{ reportDate: 'asc' }],
    })

    if (groupBy === 'none') {
      const cols: Col[] = [
        { header: 'Date', key: 'date', width: 12, pdf: 58 },
        { header: 'Branch', key: 'branch', width: 22, pdf: 100 },
        { header: 'Staff', key: 'staff', width: 18, pdf: 0 },
        { header: 'Status', key: 'status', width: 11, pdf: 52 },
        { header: 'Gross Sales', key: 'gross', width: 13, pdf: 62, align: 'right', money: true },
        { header: 'Service Fees', key: 'fees', width: 13, pdf: 58, align: 'right', money: true },
        { header: 'Collections', key: 'collections', width: 13, pdf: 62, align: 'right', money: true },
        { header: 'Txns', key: 'txns', width: 8, pdf: 36, align: 'right' },
        { header: 'Expenses', key: 'expenses', width: 11, pdf: 54, align: 'right', money: true },
        { header: 'Cash to Deposit', key: 'cashToDeposit', width: 15, pdf: 68, align: 'right', money: true },
        { header: 'Deposit', key: 'deposit', width: 12, pdf: 62, align: 'right', money: true },
        { header: 'Difference', key: 'diff', width: 11, pdf: 52, align: 'right', money: true },
        { header: 'Bank', key: 'bank', width: 12, pdf: 56 },
        { header: 'Reference No.', key: 'ref', width: 16, pdf: 0 },
      ]
      const rows = reports.map((r) => ({
        date: fromDbDate(r.reportDate),
        branch: `${r.branch.code} ${r.branch.name}`,
        staff: r.staffName,
        status: r.status,
        gross: r.grossSales,
        fees: r.totalServiceFees,
        collections: r.totalCollections,
        txns: r.totalTransactions,
        expenses: r.totalExpenses,
        cashToDeposit: r.cashToDeposit,
        deposit: r.depositAmount,
        diff: r.depositAmount == null ? null : r.depositDifference,
        bank: r.bankName ?? '',
        ref: r.depositReference ?? '',
      }))
      rows.push({
        date: 'TOTALS',
        branch: '',
        staff: '',
        status: '',
        gross: r2(reports.reduce((s, r) => s + r.grossSales, 0)),
        fees: r2(reports.reduce((s, r) => s + r.totalServiceFees, 0)),
        collections: r2(reports.reduce((s, r) => s + r.totalCollections, 0)),
        txns: reports.reduce((s, r) => s + r.totalTransactions, 0),
        expenses: r2(reports.reduce((s, r) => s + r.totalExpenses, 0)),
        cashToDeposit: r2(reports.reduce((s, r) => s + r.cashToDeposit, 0)),
        deposit: r2(reports.reduce((s, r) => s + (r.depositAmount ?? 0), 0)),
        diff: r2(reports.reduce((s, r) => s + (r.depositAmount == null ? 0 : r.depositDifference), 0)),
        bank: '',
        ref: '',
      } as (typeof rows)[number])
      await audit(req.user!, 'EXPORT', `Exported detailed sales report (${format}, ${label})`)
      return send(res, format, 'sales-report', 'Daily Sales Report', label, cols, rows)
    }

    // grouped exports
    const keyOf = (r: (typeof reports)[number]) =>
      groupBy === 'day' ? fromDbDate(r.reportDate) : groupBy === 'month' ? fromDbDate(r.reportDate).slice(0, 7) : `${r.branch.code} ${r.branch.name}`

    const map = new Map<string, { key: string; gross: number; fees: number; collections: number; txns: number; expenses: number; deposits: number; count: number }>()
    for (const r of reports) {
      const k = keyOf(r)
      const g = map.get(k) ?? { key: k, gross: 0, fees: 0, collections: 0, txns: 0, expenses: 0, deposits: 0, count: 0 }
      g.gross = r2(g.gross + r.grossSales)
      g.fees = r2(g.fees + r.totalServiceFees)
      g.collections = r2(g.collections + r.totalCollections)
      g.txns += r.totalTransactions
      g.expenses = r2(g.expenses + r.totalExpenses)
      g.deposits = r2(g.deposits + (r.depositAmount ?? 0))
      g.count += 1
      map.set(k, g)
    }
    const groupLabel = groupBy === 'day' ? 'Date' : groupBy === 'month' ? 'Month' : 'Branch'
    const cols: Col[] = [
      { header: groupLabel, key: 'key', width: 24, pdf: 150 },
      { header: 'Reports', key: 'count', width: 10, pdf: 50, align: 'right' },
      { header: 'Gross Sales', key: 'gross', width: 14, pdf: 90, align: 'right', money: true },
      { header: 'Service Fees', key: 'fees', width: 14, pdf: 80, align: 'right', money: true },
      { header: 'Collections', key: 'collections', width: 14, pdf: 90, align: 'right', money: true },
      { header: 'Transactions', key: 'txns', width: 13, pdf: 70, align: 'right' },
      { header: 'Expenses', key: 'expenses', width: 12, pdf: 70, align: 'right', money: true },
      { header: 'Deposits', key: 'deposits', width: 14, pdf: 90, align: 'right', money: true },
    ]
    const rows: Record<string, unknown>[] = [...map.values()].sort((a, b) => a.key.localeCompare(b.key))
    rows.push({
      key: 'TOTALS',
      count: reports.length,
      gross: r2(reports.reduce((s, r) => s + r.grossSales, 0)),
      fees: r2(reports.reduce((s, r) => s + r.totalServiceFees, 0)),
      collections: r2(reports.reduce((s, r) => s + r.totalCollections, 0)),
      txns: reports.reduce((s, r) => s + r.totalTransactions, 0),
      expenses: r2(reports.reduce((s, r) => s + r.totalExpenses, 0)),
      deposits: r2(reports.reduce((s, r) => s + (r.depositAmount ?? 0), 0)),
    })
    await audit(req.user!, 'EXPORT', `Exported sales summary by ${groupBy} (${format}, ${label})`)
    return send(res, format, `sales-by-${groupBy}`, `Sales Summary by ${groupLabel}`, label, cols, rows)
  }),
)

// ---------- per-category export (NBI / Bills / Encoders / Printing / Driving / Salon / Food / Other) ----------
const CATEGORY_EXPORT: Record<string, { nice: string; slug: string; service: string; txns: string; amount: string }> = {
  TICKETING: { nice: 'Encoders', slug: 'encoders', service: 'Encoder', txns: 'Heads Catered', amount: 'Sales' },
  BILLS: { nice: 'Bills Payment', slug: 'bills', service: 'Service', txns: 'Transactions', amount: 'Collections' },
  NBI: { nice: 'NBI Clearance', slug: 'nbi', service: 'Service', txns: 'Applicants', amount: 'Processing Fees' },
  PRINTING: { nice: 'Printing', slug: 'printing', service: 'Service', txns: 'Transactions', amount: 'Sales' },
  DRIVING: { nice: 'Driving School', slug: 'driving-school', service: 'Course', txns: 'Students', amount: 'Course Fees' },
  SALON: { nice: 'Salon', slug: 'salon', service: 'Service', txns: 'Clients', amount: 'Sales' },
  FOOD: { nice: 'Food & Beverage', slug: 'food-beverage', service: 'Menu Group', txns: 'Orders', amount: 'Sales' },
  OTHER: { nice: 'Other Income', slug: 'other-income', service: 'Service', txns: 'Transactions', amount: 'Sales' },
}

router.get(
  '/category',
  ah(async (req, res) => {
    const q = req.query as Query
    const format = q.format === 'pdf' ? 'pdf' : 'xlsx'
    const category = q.category ?? ''
    const catMeta = CATEGORY_EXPORT[category]
    if (!catMeta) {
      throw new ApiError(400, 'Invalid category.')
    }
    const { where, label } = buildWhere(req.user!, q)

    const items = await prisma.reportItem.findMany({
      where: { category, report: where as never },
      include: { report: { select: { reportDate: true, branch: { select: { code: true, name: true } } } } },
      orderBy: [{ report: { reportDate: 'asc' } }],
    })

    const cols: Col[] = [
      { header: 'Date', key: 'date', width: 12, pdf: 70 },
      { header: 'Branch', key: 'branch', width: 24, pdf: 160 },
      { header: catMeta.service, key: 'service', width: 24, pdf: 170 },
      { header: catMeta.txns, key: 'txns', width: 13, pdf: 80, align: 'right' },
      { header: catMeta.amount, key: 'amount', width: 15, pdf: 100, align: 'right', money: true },
      { header: 'Service Fees', key: 'fee', width: 14, pdf: 90, align: 'right', money: true },
    ]
    const rows: Record<string, unknown>[] = items.map((it) => ({
      date: fromDbDate(it.report.reportDate),
      branch: `${it.report.branch.code} ${it.report.branch.name}`,
      service: it.service,
      txns: it.transactions,
      amount: it.amount,
      fee: it.serviceFee,
    }))
    rows.push({
      date: 'TOTALS',
      branch: '',
      service: '',
      txns: items.reduce((s, i) => s + i.transactions, 0),
      amount: r2(items.reduce((s, i) => s + i.amount, 0)),
      fee: r2(items.reduce((s, i) => s + i.serviceFee, 0)),
    })
    await audit(req.user!, 'EXPORT', `Exported ${category} report (${format}, ${label})`)
    return send(res, format, `${catMeta.slug}-report`, `${catMeta.nice} Report`, label, cols, rows)
  }),
)

export default router
