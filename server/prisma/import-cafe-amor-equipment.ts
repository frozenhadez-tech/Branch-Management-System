/**
 * Helper: loads the "Inventory Equipments & Tools
 * CAFÉ-AMOR" sheet (INVENTORY.xlsx, as of 2026-12-02) into the food branch's
 * Kitchen Stock as Equipment & Tools. Only adds items that are not there yet,
 * so re-running never overwrites counts you changed in the app.
 */
import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

const EQUIPMENT = [
  { name: "Pizza Oven", quantity: 1 },
  { name: "4 Burner Gas Stove", quantity: 1 },
  { name: "Double Deep Fryer", quantity: 1 },
  { name: "Dough Mixer", quantity: 1 },
  { name: "Upright Chiller (Fuji)", quantity: 1 },
  { name: "Chest Freezer", quantity: 1 },
  { name: "Gas Tank 11kg", quantity: 2 },
  { name: "Condiments Container", quantity: 5 },
  { name: "Mixing Bowl", quantity: 2 },
  { name: "Pizza Paddle / Peel", quantity: 2 },
  { name: "Pizza Docker", quantity: 12 },
  { name: "Big Knife", quantity: 1 },
  { name: "Small Knife", quantity: 1 },
  { name: "Big Chopping Board", quantity: 1 },
  { name: "Small Chopping Board", quantity: 1 },
  { name: "Grater", quantity: 1 },
  { name: "Big Strainer", quantity: 1 },
  { name: "Small Strainer", quantity: 1 },
  { name: "Can Opener", quantity: 1 },
  { name: "Wooden Ladle", quantity: 6 },
  { name: "Rolling Pin", quantity: 2 },
  { name: "Dough Cutter", quantity: 2 },
  { name: "Wire Whisk", quantity: 2 },
  { name: "Steel Brush", quantity: 2 },
  { name: "Soup Ladle Big", quantity: 2 },
  { name: "Soup Ladle Small", quantity: 2 },
  { name: "Measuring Cup", quantity: 1 },
  { name: "Rubber Spatula", quantity: 1 },
  { name: "Frying Pan 22''", quantity: 3 },
  { name: "Frying Pan 24''", quantity: 3 },
  { name: "NonStick Frying Pan", quantity: 1 },
  { name: "Aluminum Pizza Plate", quantity: 6 },
  { name: "Grilled Pan", quantity: 1 },
  { name: "Tong (Big)", quantity: 2 },
  { name: "Pizza Cutter", quantity: 2 },
  { name: "Rubber Brush", quantity: 1 },
  { name: "Aluminum Tray", quantity: 2 },
  { name: "Sauce Pan w/ Lid", quantity: 3 },
  { name: "Digital Scale", quantity: 2 },
  { name: "Sauce Container w/ Lid", quantity: 10 },
  { name: "Plastic Container", quantity: 1 },
  { name: "Pizza Box", quantity: 25 },
  { name: "Bended Straw", quantity: 0 },
]

async function main() {
  const branch = await prisma.branch.findUnique({ where: { code: 'BR04' } })
  if (!branch) return console.log('Food branch BR04 not found - equipment not imported.')
  let added = 0
  for (const item of EQUIPMENT) {
    const exists = await prisma.ingredient.findFirst({ where: { branchId: branch.id, name: item.name } })
    if (exists) continue
    await prisma.ingredient.create({
      data: { ...item, category: 'EQUIPMENT', unit: 'pcs', lowStockAt: 0, branchId: branch.id, updatedByName: 'Imported from INVENTORY.xlsx' },
    })
    added++
  }
  console.log(added ? `Imported ${added} equipment items into ${branch.name}.` : 'Equipment already imported.')
}

main().finally(() => prisma.$disconnect())
