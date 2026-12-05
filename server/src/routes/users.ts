import { Router } from 'express'
import bcrypt from 'bcryptjs'
import { z } from 'zod'
import { prisma } from '../lib/prisma'
import { ah, ApiError } from '../lib/errors'
import { requireAuth, requireAdmin } from '../middleware/auth'
import { audit } from '../lib/audit'

const router = Router()
router.use(requireAuth, requireAdmin)

const strip = (u: { passwordHash?: string; resetToken?: string | null } & Record<string, unknown>) => {
  const { passwordHash, resetToken, resetTokenExpiry, tokenVersion, ...rest } = u as Record<string, unknown>
  return rest
}

const createSchema = z.object({
  username: z.string().trim().min(3, 'Username must be at least 3 characters'),
  email: z.string().trim().email().transform((s) => s.toLowerCase()),
  fullName: z.string().trim().min(1),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  role: z.enum(['ADMIN', 'BRANCH']),
  branchId: z.string().optional().nullable(),
})

router.get(
  '/',
  ah(async (_req, res) => {
    const users = await prisma.user.findMany({
      include: { branch: { select: { id: true, code: true, name: true } } },
      orderBy: [{ role: 'asc' }, { createdAt: 'asc' }],
    })
    res.json(users.map(strip))
  }),
)

router.post(
  '/',
  ah(async (req, res) => {
    const body = createSchema.parse(req.body)
    if (body.role === 'BRANCH' && !body.branchId) {
      throw new ApiError(400, 'Branch users must be assigned to a branch.')
    }
    const dupe = await prisma.user.findFirst({
      where: { OR: [{ username: body.username }, { email: body.email }] },
    })
    if (dupe) throw new ApiError(409, 'Username or email is already in use.')

    const user = await prisma.user.create({
      data: {
        username: body.username,
        email: body.email,
        fullName: body.fullName,
        role: body.role,
        branchId: body.role === 'BRANCH' ? body.branchId : null,
        passwordHash: await bcrypt.hash(body.password, 10),
      },
      include: { branch: { select: { id: true, code: true, name: true } } },
    })
    await audit(req.user!, 'USER_CREATE', `Created ${body.role} user ${body.username}`)
    res.status(201).json(strip(user))
  }),
)

router.put(
  '/:id',
  ah(async (req, res) => {
    const body = createSchema.omit({ password: true }).partial().extend({ isActive: z.boolean().optional() }).parse(req.body)
    const existing = await prisma.user.findUnique({ where: { id: req.params.id } })
    if (!existing) throw new ApiError(404, 'User not found.')
    if (existing.id === req.user!.id && body.isActive === false) {
      throw new ApiError(400, 'You cannot deactivate your own account.')
    }
    if ((body.username && body.username !== existing.username) || (body.email && body.email !== existing.email)) {
      const dupe = await prisma.user.findFirst({
        where: {
          id: { not: existing.id },
          OR: [
            ...(body.username ? [{ username: body.username }] : []),
            ...(body.email ? [{ email: body.email }] : []),
          ],
        },
      })
      if (dupe) throw new ApiError(409, 'Username or email is already in use.')
    }
    const role = body.role ?? existing.role
    const branchId = role === 'BRANCH' ? body.branchId ?? existing.branchId : null
    if (role === 'BRANCH' && !branchId) throw new ApiError(400, 'Branch users must be assigned to a branch.')

    const user = await prisma.user.update({
      where: { id: existing.id },
      data: { ...body, role, branchId },
      include: { branch: { select: { id: true, code: true, name: true } } },
    })
    await audit(req.user!, 'USER_UPDATE', `Updated user ${user.username}`)
    res.json(strip(user))
  }),
)

router.post(
  '/:id/password',
  ah(async (req, res) => {
    const { password } = z.object({ password: z.string().min(8, 'Password must be at least 8 characters') }).parse(req.body)
    const existing = await prisma.user.findUnique({ where: { id: req.params.id } })
    if (!existing) throw new ApiError(404, 'User not found.')
    await prisma.user.update({
      where: { id: existing.id },
      data: {
        passwordHash: await bcrypt.hash(password, 10),
        resetToken: null,
        resetTokenExpiry: null,
        tokenVersion: { increment: 1 },
      },
    })
    await audit(req.user!, 'USER_PASSWORD_RESET', `Reset password for ${existing.username}`)
    res.json({ ok: true })
  }),
)

export default router
