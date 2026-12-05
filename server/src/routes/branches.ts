import { Router } from 'express'
import { z } from 'zod'
import { prisma } from '../lib/prisma'
import { ah, ApiError } from '../lib/errors'
import { requireAuth, requireAdmin } from '../middleware/auth'
import { audit } from '../lib/audit'
import { BUSINESS_TYPES } from '../lib/calc'

const router = Router()
router.use(requireAuth)

const branchSchema = z.object({
  code: z.string().trim().min(2).max(10),
  name: z.string().trim().min(2),
  businessType: z.enum(BUSINESS_TYPES).default('TICKETING'),
  address: z.string().trim().optional().nullable(),
  phone: z.string().trim().optional().nullable(),
})

router.get(
  '/',
  ah(async (req, res) => {
    const where = req.user!.role === 'BRANCH' ? { id: req.user!.branchId! } : {}
    const branches = await prisma.branch.findMany({
      where,
      include: { _count: { select: { users: true, reports: true } } },
      orderBy: { code: 'asc' },
    })
    res.json(branches)
  }),
)

router.post(
  '/',
  requireAdmin,
  ah(async (req, res) => {
    const body = branchSchema.parse(req.body)
    const dupe = await prisma.branch.findUnique({ where: { code: body.code } })
    if (dupe) throw new ApiError(409, `Branch code "${body.code}" is already in use.`)
    const branch = await prisma.branch.create({ data: body })
    await audit(req.user!, 'BRANCH_CREATE', `Created branch ${branch.code} — ${branch.name}`)
    res.status(201).json(branch)
  }),
)

router.put(
  '/:id',
  requireAdmin,
  ah(async (req, res) => {
    const body = branchSchema.partial().extend({ isActive: z.boolean().optional() }).parse(req.body)
    const existing = await prisma.branch.findUnique({ where: { id: req.params.id } })
    if (!existing) throw new ApiError(404, 'Branch not found.')
    if (body.code && body.code !== existing.code) {
      const dupe = await prisma.branch.findUnique({ where: { code: body.code } })
      if (dupe) throw new ApiError(409, `Branch code "${body.code}" is already in use.`)
    }
    const branch = await prisma.branch.update({ where: { id: existing.id }, data: body })
    await audit(req.user!, 'BRANCH_UPDATE', `Updated branch ${branch.code} — ${branch.name}`)
    res.json(branch)
  }),
)

export default router
