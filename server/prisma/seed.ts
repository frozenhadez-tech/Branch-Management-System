/**
 * Demo seed: 1 admin + 4 branches with users, ~2 weeks of daily reports,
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

function makeItems(scale: number, businessType: string): ItemInput[] {
  const items: ItemInput[] = []
  const add = (category: string, service: string, transactions: number, amount: number, serviceFee = 0) => {
    if (transactions > 0) items.push({ category, service, transactions, amount: r2(amount), serviceFee: r2(serviceFee) })
  }

  if (businessType === 'DRIVING_SCHOOL') {
    const tdc = rand(0, Math.round(5 * scale))
    add('DRIVING', 'Theoretical Driving Course (TDC)', tdc, tdc * rand(1500, 2000))
    const pdcMc = rand(0, Math.round(3 * scale))
    add('DRIVING', 'Practical Driving Course — Motorcycle', pdcMc, pdcMc * rand(2500, 3500))
    const pdcCar = rand(0, Math.round(3 * scale))
    add('DRIVING', 'Practical Driving Course — Car', pdcCar, pdcCar * rand(4500, 6500))
    if (chance(0.25)) {
      const refresher = rand(1, 2)
      add('DRIVING', 'Refresher Course', refresher, refresher * rand(1800, 2500))
    }
    if (chance(0.3)) {
      const load = rand(2, 8)
      add('OTHER', 'E-Loading', load, load * rand(30, 110), load * 3)
    }
    return items
  }

  if (businessType === 'FOOD') {
    const meals = rand(15, Math.round(45 * scale))
    add('FOOD', 'Meals', meals, meals * rand(120, 220))
    const snacks = rand(8, Math.round(30 * scale))
    add('FOOD', 'Snacks & Sides', snacks, snacks * rand(50, 110))
    const coffee = rand(10, Math.round(40 * scale))
    add('FOOD', 'Coffee & Hot Drinks', coffee, coffee * rand(80, 150))
    const cold = rand(10, Math.round(35 * scale))
    add('FOOD', 'Cold Drinks', cold, cold * rand(60, 140))
    const dessert = rand(3, Math.round(15 * scale))
    add('FOOD', 'Desserts & Pastries', dessert, dessert * rand(70, 160))
    if (chance(0.6)) {
      const out = rand(2, Math.round(10 * scale))
      add('FOOD', 'Takeout & Delivery', out, out * rand(180, 350))
    }
    if (chance(0.15)) {
      add('OTHER', 'Catering / Bulk Order', 1, rand(1500, 4500))
    }
    return items
  }

  if (businessType === 'SALON') {
    const cuts = rand(3, Math.round(12 * scale))
    add('SALON', 'Haircut', cuts, cuts * rand(120, 250))
    const color = rand(0, Math.round(4 * scale))
    add('SALON', 'Hair Color', color, color * rand(700, 1500))
    const treat = rand(0, Math.round(3 * scale))
    add('SALON', 'Hair Treatment', treat, treat * rand(400, 900))
    const mani = rand(1, Math.round(7 * scale))
    add('SALON', 'Manicure', mani, mani * rand(120, 200))
    const pedi = rand(1, Math.round(6 * scale))
    add('SALON', 'Pedicure', pedi, pedi * rand(150, 250))
    if (chance(0.4)) {
      const spa = rand(1, 4)
      add('SALON', 'Foot Spa', spa, spa * rand(250, 450))
    }
    if (chance(0.2)) {
      const retail = rand(1, 3)
      add('OTHER', 'Hair Care Products', retail, retail * rand(150, 500))
    }
    return items
  }

  // Default: ticketing & payments branch
  // Encoders — heads catered and ticket sales per encoder (stored under the TICKETING category)
  for (const encoder of ['Riza S.', 'Ken D.', 'Liza M.']) {
    const heads = rand(0, Math.round(4 * scale))
    add('TICKETING', encoder, heads, heads * rand(700, 3200))
  }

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

// First Time Job Seekers (RA 11261) — free NBI clearance, recorded per applicant
/** Starter kitchen stock for food branches — a few items start low to demo the alert. */
const DEMO_INGREDIENTS = [
  { name: 'Rice', unit: 'kg', quantity: 42, lowStockAt: 10 },
  { name: 'Chicken', unit: 'kg', quantity: 6, lowStockAt: 8 },
  { name: 'Pork', unit: 'kg', quantity: 14, lowStockAt: 6 },
  { name: 'Cooking Oil', unit: 'L', quantity: 3, lowStockAt: 5 },
  { name: 'Eggs', unit: 'trays', quantity: 7, lowStockAt: 3 },
  { name: 'Coffee Beans', unit: 'kg', quantity: 4.5, lowStockAt: 2 },
  { name: 'Fresh Milk', unit: 'L', quantity: 0, lowStockAt: 4 },
  { name: 'Sugar', unit: 'kg', quantity: 9, lowStockAt: 3 },
  { name: 'Flour', unit: 'kg', quantity: 12, lowStockAt: 5 },
  { name: 'Onions', unit: 'kg', quantity: 5, lowStockAt: 2 },
  { name: 'Garlic', unit: 'kg', quantity: 2.5, lowStockAt: 1 },
  { name: 'Takeout Boxes', unit: 'packs', quantity: 8, lowStockAt: 4 },
]

const DEMO_EQUIPMENT = [
  { name: 'Gas Stove', unit: 'pcs', quantity: 1, lowStockAt: 0 },
  { name: 'Chest Freezer', unit: 'pcs', quantity: 1, lowStockAt: 0 },
  { name: 'Frying Pan', unit: 'pcs', quantity: 4, lowStockAt: 0 },
  { name: 'Chopping Board', unit: 'pcs', quantity: 2, lowStockAt: 0 },
  { name: 'Digital Scale', unit: 'pcs', quantity: 1, lowStockAt: 0 },
]

function makeFtjs(businessType: string): { fullName: string; contactNumber: string; address: string }[] {
  if (businessType !== 'TICKETING' || !chance(0.5)) return []
  const names = ['Mark Anthony Reyes', 'Jenny Lopez', 'Carlo Mendoza', 'Grace Villanueva', 'Paolo Garcia', 'Kim Bautista']
  const brgys = ['Brgy. Poblacion', 'Brgy. San Isidro', 'Brgy. Ilaya', 'Brgy. Bagumbayan', 'Brgy. Riverside']
  return Array.from({ length: rand(1, 3) }, () => ({
    fullName: pick(names),
    contactNumber: `09${rand(15, 99)} ${rand(100, 999)} ${rand(1000, 9999)}`,
    address: pick(brgys),
  }))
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
  await prisma.ingredient.deleteMany()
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
    { code: 'BR01', name: 'Centro Branch', businessType: 'TICKETING', address: 'Rizal St., Poblacion', phone: '0917 111 1111', user: { username: 'maria', fullName: 'Maria Santos', email: 'centro@bms.local' }, scale: 1.3 },
    { code: 'BR02', name: 'Bagumbayan Driving School', businessType: 'DRIVING_SCHOOL', address: 'National Hwy., Bagumbayan', phone: '0917 222 2222', user: { username: 'jose', fullName: 'Jose Ramirez', email: 'bagumbayan@bms.local' }, scale: 1.0 },
    { code: 'BR03', name: 'Riverside Salon', businessType: 'SALON', address: 'Riverside Rd., Brgy. Ilaya', phone: '0917 333 3333', user: { username: 'ana', fullName: 'Ana Dela Cruz', email: 'riverside@bms.local' }, scale: 0.8 },
    { code: 'BR04', name: 'Plaza Food Hub', businessType: 'FOOD', address: 'Plaza Complex, Poblacion', phone: '0917 444 4444', user: { username: 'ben', fullName: 'Ben Villanueva', email: 'plaza@bms.local' }, scale: 1.0 },
  ]

  const today = dayjs().format(DATE_FMT)

  for (const def of branchDefs) {
    const branch = await prisma.branch.create({
      data: { code: def.code, name: def.name, businessType: def.businessType, address: def.address, phone: def.phone },
    })
    if (def.businessType === 'FOOD') {
      for (const ing of DEMO_INGREDIENTS) {
        await prisma.ingredient.create({ data: { ...ing, branchId: branch.id, updatedByName: def.user.fullName } })
      }
      for (const eq of DEMO_EQUIPMENT) {
        await prisma.ingredient.create({ data: { ...eq, category: 'EQUIPMENT', branchId: branch.id, updatedByName: def.user.fullName } })
      }
    }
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

      const items = makeItems(def.scale, def.businessType)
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
          ftjsApplicants: { create: makeFtjs(def.businessType) },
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
  console.log('  Centro (Ticketing & Payments) : maria / branch123')
  console.log('  Bagumbayan (Driving School)   : jose  / branch123')
  console.log('  Riverside (Hair & Nail Salon) : ana   / branch123  (no report today — demo)')
  console.log('  Plaza Food Hub (Food & Beverage) : ben / branch123')
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
