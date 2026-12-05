/**
 * Helper: adds the Plaza Food Hub demo branch and
 * its user to an existing database without wiping anything. Safe to re-run.
 */
import { PrismaClient } from '@prisma/client'
import bcrypt from 'bcryptjs'

const prisma = new PrismaClient()

async function main() {
  const branch = await prisma.branch.upsert({
    where: { code: 'BR04' },
    update: {},
    create: { code: 'BR04', name: 'Plaza Food Hub', businessType: 'FOOD', address: 'Plaza Complex, Poblacion', phone: '0917 444 4444' },
  })
  const existing = await prisma.user.findFirst({ where: { OR: [{ username: 'ben' }, { email: 'plaza@bms.local' }] } })
  if (!existing) {
    await prisma.user.create({
      data: { username: 'ben', email: 'plaza@bms.local', fullName: 'Ben Villanueva', role: 'BRANCH', branchId: branch.id, passwordHash: bcrypt.hashSync('branch123', 10) },
    })
    console.log('Added Plaza Food Hub (Food & Beverage): ben / branch123')
  } else {
    console.log('Plaza Food Hub demo user already exists.')
  }

  // Starter kitchen stock (only if this branch has none yet). A few start low to show the alert.
  if ((await prisma.ingredient.count({ where: { branchId: branch.id } })) === 0) {
    const stock = [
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
    for (const ing of stock) await prisma.ingredient.create({ data: { ...ing, branchId: branch.id, updatedByName: 'Ben Villanueva' } })
    console.log(`Added ${stock.length} starter ingredients to Plaza Food Hub (3 are low).`)
  }
}

main().finally(() => prisma.$disconnect())
