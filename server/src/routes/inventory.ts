import { Router } from 'express'
import { z } from 'zod'
import { prisma } from '../lib/prisma'
import { ah, ApiError } from '../lib/errors'
import { requireAuth, AuthedUser } from '../middleware/auth'
import { audit } from '../lib/audit'
import { notifyAdmins, notifyBranch } from '../lib/notify'
import { r2 } from '../lib/calc'

/**
 * Kitchen stock (ingredients, and equipment & tools) for Food & Beverage branches.
 * Branch users manage their own branch's stock; admins can see and manage every food branch.
 */
const router = Router()
router.use(requireAuth)

const isLow = (i: { quantity: number; lowStockAt: number }) => i.quantity <= i.lowStockAt
const fmtQty = (n: number, unit: string) => `${r2(n)} ${unit}`

export const STOCK_CATEGORIES = ['INGREDIENT', 'EQUIPMENT'] as const

const bodySchema = z.object({
  category: z.enum(STOCK_CATEGORIES).default('INGREDIENT'),
  name: z.string().trim().min(1, 'Name is required').max(80),
  unit: z.string().trim().min(1, 'Unit is required').max(20),
  quantity: z.coerce.number().min(0, 'Quantity cannot be negative').max(1_000_000),
  lowStockAt: z.coerce.number().min(0, 'Low-stock level cannot be negative').max(1_000_000),
})

async function foodBranch(branchId: string) {
  const branch = await prisma.branch.findUnique({ where: { id: branchId } })
  if (!branch) throw new ApiError(404, 'Branch not found.')
  if (branch.businessType !== 'FOOD') throw new ApiError(400, 'Kitchen stock is only available for Food & Beverage branches.')
  return branch
}

/** The branch a request acts on: a branch user's own branch, or the one an admin names. */
async function branchFor(user: AuthedUser, requested?: unknown) {
  if (user.role === 'BRANCH') {
    if (!user.branchId) throw new ApiError(403, 'Branch access only.')
    return foodBranch(user.branchId)
  }
  if (typeof requested !== 'string' || !requested) throw new ApiError(400, 'Choose a branch first.')
  return foodBranch(requested)
}

async function ownedIngredient(user: AuthedUser, id: string) {
  const item = await prisma.ingredient.findUnique({ where: { id }, include: { branch: true } })
  if (!item || (user.role === 'BRANCH' && item.branchId !== user.branchId)) throw new ApiError(404, 'Stock item not found.')
  return item
}

type Item = { id: string; name: string; unit: string; quantity: number; lowStockAt: number; branchId: string }

/** Raise a notification when an ingredient crosses from OK to low / out of stock. */
async function notifyIfNowLow(wasLow: boolean, item: Item, branchName: string) {
  if (wasLow || !isLow(item)) return
  const out = item.quantity <= 0
  const title = out ? 'Out of stock' : 'Low stock'
  const detail = out
    ? `${item.name} is out of stock.`
    : `${item.name} is running low: ${fmtQty(item.quantity, item.unit)} left (alert level ${fmtQty(item.lowStockAt, item.unit)}).`
  await notifyBranch(item.branchId, { type: 'LOW_STOCK', title, message: detail, link: '/kitchen-stock' })
  await notifyAdmins(
    { type: 'LOW_STOCK', title: `${title} — ${branchName}`, message: `${branchName}: ${detail}`, link: `/kitchen-stock?branchId=${item.branchId}` },
    item.branchId,
  )
}

const shape = <T extends Item>(i: T) => ({ ...i, isLow: isLow(i), isOut: i.quantity <= 0 })

// ---------- list (one branch) ----------
router.get(
  '/',
  ah(async (req, res) => {
    const branch = await branchFor(req.user!, req.query.branchId)
    const rows = await prisma.ingredient.findMany({ where: { branchId: branch.id }, orderBy: [{ category: 'desc' }, { name: 'asc' }] })
    const items = rows.map(shape)
    res.json({ branch: { id: branch.id, code: branch.code, name: branch.name }, items, lowCount: items.filter((i) => i.isLow).length })
  }),
)

// ---------- what is short right now (top-bar alert) ----------
// Branch users: their own branch. Admins: every active food branch.
router.get(
  '/low',
  ah(async (req, res) => {
    const user = req.user!
    if (user.role === 'BRANCH') {
      const branch = user.branchId ? await prisma.branch.findUnique({ where: { id: user.branchId } }) : null
      if (!branch || branch.businessType !== 'FOOD') return res.json({ enabled: false, items: [] })
    }
    const rows = await prisma.ingredient.findMany({
      where: user.role === 'BRANCH' ? { branchId: user.branchId! } : { branch: { businessType: 'FOOD', isActive: true } },
      include: { branch: { select: { id: true, code: true, name: true } } },
      orderBy: [{ quantity: 'asc' }, { name: 'asc' }],
    })
    res.json({ enabled: true, items: rows.filter(isLow).map(shape) })
  }),
)

// ---------- add ----------
router.post(
  '/',
  ah(async (req, res) => {
    const branch = await branchFor(req.user!, req.body?.branchId)
    const body = bodySchema.parse(req.body)
    const dupe = await prisma.ingredient.findFirst({ where: { branchId: branch.id, name: body.name } })
    if (dupe) throw new ApiError(409, `"${body.name}" is already in the stock list.`)

    const item = await prisma.ingredient.create({
      data: { ...body, quantity: r2(body.quantity), lowStockAt: r2(body.lowStockAt), branchId: branch.id, updatedByName: req.user!.fullName },
    })
    await notifyIfNowLow(false, item, branch.name)
    await audit(req.user!, 'STOCK_ADD', `Added ${item.category === 'EQUIPMENT' ? 'equipment' : 'ingredient'} ${item.name} (${fmtQty(item.quantity, item.unit)})`, { id: branch.id, name: branch.name })
    res.status(201).json(shape(item))
  }),
)

// ---------- edit ----------
router.put(
  '/:id',
  ah(async (req, res) => {
    const existing = await ownedIngredient(req.user!, req.params.id)
    const body = bodySchema.partial().parse(req.body)
    if (body.name && body.name !== existing.name) {
      const dupe = await prisma.ingredient.findFirst({ where: { branchId: existing.branchId, name: body.name, id: { not: existing.id } } })
      if (dupe) throw new ApiError(409, `"${body.name}" is already in the stock list.`)
    }
    const item = await prisma.ingredient.update({
      where: { id: existing.id },
      data: {
        ...body,
        ...(body.quantity != null ? { quantity: r2(body.quantity) } : {}),
        ...(body.lowStockAt != null ? { lowStockAt: r2(body.lowStockAt) } : {}),
        updatedByName: req.user!.fullName,
      },
    })
    await notifyIfNowLow(isLow(existing), item, existing.branch.name)
    await audit(
      req.user!,
      'STOCK_UPDATE',
      `Updated ${item.name}: ${fmtQty(existing.quantity, existing.unit)} → ${fmtQty(item.quantity, item.unit)}`,
      { id: existing.branchId, name: existing.branch.name },
    )
    res.json(shape(item))
  }),
)

// ---------- quick use / restock ----------
router.post(
  '/:id/adjust',
  ah(async (req, res) => {
    const { delta } = z
      .object({ delta: z.coerce.number().refine((n) => n !== 0 && Math.abs(n) <= 1_000_000, 'Enter an amount to add or use') })
      .parse(req.body)
    const existing = await ownedIngredient(req.user!, req.params.id)
    const quantity = Math.max(0, r2(existing.quantity + delta))
    const item = await prisma.ingredient.update({
      where: { id: existing.id },
      data: { quantity, updatedByName: req.user!.fullName },
    })
    await notifyIfNowLow(isLow(existing), item, existing.branch.name)
    await audit(
      req.user!,
      delta > 0 ? 'STOCK_RESTOCK' : 'STOCK_USE',
      `${delta > 0 ? 'Restocked' : 'Used'} ${fmtQty(Math.abs(delta), item.unit)} of ${item.name} (now ${fmtQty(item.quantity, item.unit)})`,
      { id: existing.branchId, name: existing.branch.name },
    )
    res.json(shape(item))
  }),
)

// ---------- remove ----------
router.delete(
  '/:id',
  ah(async (req, res) => {
    const existing = await ownedIngredient(req.user!, req.params.id)
    await prisma.ingredient.delete({ where: { id: existing.id } })
    await audit(req.user!, 'STOCK_REMOVE', `Removed ${existing.category === 'EQUIPMENT' ? 'equipment' : 'ingredient'} ${existing.name}`, { id: existing.branchId, name: existing.branch.name })
    res.json({ ok: true })
  }),
)

export default router
