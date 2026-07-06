/**
 * Demo seed: 1 admin + 3 branches with users, ~2 weeks of daily reports,
 * deposits (with the occasional explained shortage), and notifications.
 * Run with: npm run seed
 */
import { PrismaClient } from '@prisma/client'
import bcrypt from 'bcryptjs'
import dayjs from 'dayjs'
import { computeTotals, r2, ItemInput, ExpenseInput } from '../src/lib/calc'

const prisma = new PrismaClient()

const DATE_FMT = 'YYYY-MM-DD'
const toDbDate = (s: string) => new Date(`${s}T00:00:00.000Z`)

const rand = (min: number, max: number) => Math.floor(Math.random() * (max - min + 1)) + min
const chance = (p: number) => Math.random() < p
const pick = <T,>(arr: T[]) => arr[rand(0, arr.length - 1)]

const BANKS = ['BDO', 'BPI', 'Landbank', 'Metrobank']

function makeItems(scale: number): ItemInput[] {
  const items: ItemInput[] = []
  const add = (category: string, service: string, transactions: number, amount: number, serviceFee = 0) => {
    if (transactions > 0) items.push({ category, service, transactions, amount: r2(amount), serviceFee: r2(serviceFee) })
  }

  const airline = rand(0, Math.round(2 * scale))
  add('TICKETING', 'Airline Tickets', airline, airline * rand(2800, 5600))
  const ferry = rand(0, Math.round(4 * scale))
  add('TICKETING', 'Ferry Tickets', ferry, ferry * rand(900, 1600))
  const bus = rand(0, Math.round(3 * scale))
  add('TICKETING', 'Bus Tickets', bus, bus * rand(350, 750))

  const electric = rand(2, Math.round(9 * scale))
  add('BILLS', 'Electric Bills', electric, electric * rand(900, 2400), electric * 20)
  const water = rand(1, Math.round(5 * scale))
  add('BILLS', 'Water Bills', water, water * rand(300, 800), water * 20)
  const internet = rand(0, Math.round(4 * scale))
  add('BILLS', 'Internet Bills', internet, internet * rand(1200, 2100), internet * 20)

  const nbi = rand(4, Math.round(14 * scale))
  add('NBI', 'NBI Clearance', nbi, nbi * 155, nbi * 55)

  const copies = rand(8, Math.round(35 * scale))
  add('PRINTING', 'Photocopy', copies, copies * 3)
  const prints = rand(3, Math.round(15 * scale))
  add('PRINTING', 'B&W Prints', prints, prints * 5)
  const ids = rand(0, Math.round(4 * scale))
  add('PRINTING', 'ID Picture', ids, ids * 60)

  if (chance(0.6)) {
    const load = rand(3, 12)
    add('OTHER', 'E-Loading', load, load * rand(30, 110), load * 3)
  }
  if (chance(0.3)) {
    const psa = rand(1, 3)
    add('OTHER', 'PSA Assistance', psa, psa * 210, psa * 40)
  }
  return items
}

function makeExpenses(): ExpenseInput[] {
  const out: ExpenseInput[] = []
  if (chance(0.35)) out.push({ category: 'Supplies', description: 'Bond paper and ink', amount: rand(120, 380) })
  if (chance(0.2)) out.push({ category: 'Transportation', description: 'Tricycle fare to bank', amount: rand(30, 80) })
  if (chance(0.1)) out.push({ category: 'Repairs', description: 'Printer head cleaning', amount: rand(150, 400) })
  return out
}

async function main() {
  console.log('Clearing existing data…')
  await prisma.auditLog.deleteMany()
  await prisma.notification.deleteMany()
  await prisma.reportItem.deleteMany()
  await prisma.expense.deleteMany()
  await prisma.dailyReport.deleteMany()
  await prisma.user.deleteMany()
  await prisma.branch.deleteMany()

  const hash = (p: string) => bcrypt.hashSync(p, 10)

  const admin = await prisma.user.create({
    data: {
      username: 'admin',
      email: 'admin@bms.local',
      fullName: 'Main Office Administrator',
      role: 'ADMIN',
      passwordHash: hash('admin123'),
    },
  })

  const branchDefs = [
    { code: 'BR01', name: 'Centro Branch', address: 'Rizal St., Poblacion', phone: '0917 111 1111', user: { username: 'maria', fullName: 'Maria Santos', email: 'centro@bms.local' }, scale: 1.3 },
    { code: 'BR02', name: 'Bagumbayan Branch', address: 'National Hwy., Bagumbayan', phone: '0917 222 2222', user: { username: 'jose', fullName: 'Jose Ramirez', email: 'bagumbayan@bms.local' }, scale: 1.0 },
    { code: 'BR03', name: 'Riverside Branch', address: 'Riverside Rd., Brgy. Ilaya', phone: '0917 333 3333', user: { username: 'ana', fullName: 'Ana Dela Cruz', email: 'riverside@bms.local' }, scale: 0.8 },
  ]

  const today = dayjs().format(DATE_FMT)

  for (const def of branchDefs) {
    const branch = await prisma.branch.create({
      data: { code: def.code, name: def.name, address: def.address, phone: def.phone },
    })
    const user = await prisma.user.create({
      data: {
        username: def.user.username,
        email: def.user.email,
        fullName: def.user.fullName,
        role: 'BRANCH',
        branchId: branch.id,
        passwordHash: hash('branch123'),
      },
    })

    for (let back = 14; back >= 0; back--) {
      const d = dayjs(today).subtract(back, 'day')
      if (d.day() === 0) continue // closed on Sundays
      const dateStr = d.format(DATE_FMT)

      // Riverside hasn't submitted today (demo of a "missing" report)
      if (back === 0 && def.code === 'BR03') continue

      const items = makeItems(def.scale)
      const expenses = makeExpenses()
      const totals = computeTotals(items, expenses)

      // ~15% of days have a small explained shortage
      const short = chance(0.15) ? rand(20, 100) : 0
      const depositAmount = r2(totals.cashToDeposit - short)
      const difference = r2(depositAmount - totals.cashToDeposit)

      // one rejected report for the demo (Bagumbayan, 3 days ago)
      const rejected = def.code === 'BR02' && back === 3
      const status = back === 0 ? 'PENDING' : rejected ? 'REJECTED' : back === 1 && def.code === 'BR01' ? 'PENDING' : 'APPROVED'

      const submittedAt = d.hour(17).minute(rand(0, 45)).toDate()
      await prisma.dailyReport.create({
        data: {
          branchId: branch.id,
          reportDate: toDbDate(dateStr),
          staffName: def.user.fullName,
          status,
          remarks: chance(0.2) ? pick(['Internet was slow in the afternoon.', 'Printer needed a new cartridge.', 'Bank was crowded, deposit took longer.', 'Brownout from 1–2 PM.']) : null,
          submittedById: user.id,
          submittedAt,
          updatedAt: submittedAt,
          reviewedById: status === 'APPROVED' || status === 'REJECTED' ? admin.id : null,
          reviewedAt: status === 'APPROVED' || status === 'REJECTED' ? d.hour(19).toDate() : null,
          rejectionReason: rejected ? 'Deposit slip photo is unreadable — please re-upload a clearer copy.' : null,
          ...totals,
          depositAmount,
          bankName: pick(BANKS),
          depositDate: toDbDate(dateStr),
          depositTime: `${rand(15, 17)}:${pick(['00', '15', '30', '45'])}`,
          depositReference: `DEP${d.format('YYMMDD')}${rand(1000, 9999)}`,
          depositDifference: difference,
          discrepancyReason: short ? pick(['Short by coins — counting difference, reported to supervisor.', 'Customer underpayment discovered after closing; to be collected tomorrow.']) : null,
          items: { create: items },
          expenses: { create: expenses },
        },
      })
    }
  }

  const branches = await prisma.branch.findMany({ orderBy: { code: 'asc' } })
  await prisma.notification.createMany({
    data: [
      { audience: 'ADMIN', branchId: branches[0].id, type: 'REPORT_SUBMITTED', title: 'Daily report submitted', message: `${branches[0].name} submitted its report for ${today}.` },
      { audience: 'ADMIN', branchId: branches[1].id, type: 'REPORT_SUBMITTED', title: 'Daily report submitted', message: `${branches[1].name} submitted its report for ${today}.` },
      { audience: 'ADMIN', branchId: branches[2].id, type: 'REPORT_MISSING', title: 'Report not yet submitted', message: `${branches[2].name} has not submitted a report for ${today} yet.` },
      { audience: 'BRANCH', branchId: branches[2].id, type: 'REPORT_REMINDER', title: 'Daily report reminder', message: `Please submit your daily sales report for ${today} before closing.` },
    ],
  })

  console.log('Seed complete.')
  console.log('  Main Office : admin / admin123')
  console.log('  Centro      : maria / branch123')
  console.log('  Bagumbayan  : jose  / branch123')
  console.log('  Riverside   : ana   / branch123  (no report today — demo)')
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
