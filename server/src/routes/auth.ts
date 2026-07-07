import { Router } from 'express'
import bcrypt from 'bcryptjs'
import crypto from 'crypto'
import { z } from 'zod'
import { prisma } from '../lib/prisma'
import { ah, ApiError } from '../lib/errors'
import { requireAuth, signToken } from '../middleware/auth'
import { audit } from '../lib/audit'

const router = Router()

type UserWithBranch = NonNullable<Awaited<ReturnType<typeof findUserById>>>
function findUserById(id: string) {
  return prisma.user.findUnique({ where: { id }, include: { branch: true } })
}

const safeUser = (u: UserWithBranch) => ({
  id: u.id,
  username: u.username,
  email: u.email,
  fullName: u.fullName,
  role: u.role,
  branchId: u.branchId,
  branchName: u.branch?.name ?? null,
  branchCode: u.branch?.code ?? null,
  branchType: u.branch?.businessType ?? null,
})

const authedFromDb = (u: UserWithBranch) => ({
  id: u.id,
  role: u.role,
  branchId: u.branchId,
  branchName: u.branch?.name ?? null,
  username: u.username,
  fullName: u.fullName,
  email: u.email,
})

router.post(
  '/login',
  ah(async (req, res) => {
    const { identifier, password } = z
      .object({ identifier: z.string().trim().min(1), password: z.string().min(1) })
      .parse(req.body)

    const user = await prisma.user.findFirst({
      where: { OR: [{ username: identifier }, { email: identifier.toLowerCase() }] },
      include: { branch: true },
    })
    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
      throw new ApiError(401, 'Incorrect username or password.')
    }
    if (!user.isActive) throw new ApiError(403, 'This account has been deactivated. Contact the Main Office.')

    const token = signToken(user.id)
    await audit(authedFromDb(user), 'LOGIN', `${user.fullName} signed in`)
    res.json({ token, user: safeUser(user) })
  }),
)

router.get(
  '/me',
  requireAuth,
  ah(async (req, res) => {
    const user = await findUserById(req.user!.id)
    if (!user) throw new ApiError(401, 'Account not found.')
    res.json({ user: safeUser(user) })
  }),
)

router.post(
  '/logout',
  requireAuth,
  ah(async (req, res) => {
    await audit(req.user!, 'LOGOUT', `${req.user!.fullName} signed out`)
    res.json({ ok: true })
  }),
)

router.post(
  '/change-password',
  requireAuth,
  ah(async (req, res) => {
    const { currentPassword, newPassword } = z
      .object({
        currentPassword: z.string().min(1),
        newPassword: z.string().min(8, 'New password must be at least 8 characters'),
      })
      .parse(req.body)

    const user = await prisma.user.findUnique({ where: { id: req.user!.id } })
    if (!user || !(await bcrypt.compare(currentPassword, user.passwordHash))) {
      throw new ApiError(400, 'Current password is incorrect.')
    }
    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: await bcrypt.hash(newPassword, 10) },
    })
    await audit(req.user!, 'PASSWORD_CHANGE', 'Changed own password')
    res.json({ ok: true })
  }),
)

// No SMTP server in local development: the reset link is returned in the
// response (and logged) so it can be handed to the user directly.
router.post(
  '/forgot-password',
  ah(async (req, res) => {
    const { email } = z.object({ email: z.string().trim().email() }).parse(req.body)
    const user = await prisma.user.findUnique({ where: { email: email.toLowerCase() } })
    if (!user) {
      return res.json({ message: 'If that email exists, a reset link has been generated.' })
    }
    const token = crypto.randomBytes(24).toString('hex')
    await prisma.user.update({
      where: { id: user.id },
      data: { resetToken: token, resetTokenExpiry: new Date(Date.now() + 60 * 60 * 1000) },
    })
    const resetPath = `/reset-password?token=${token}`
    console.log(`[password-reset] ${user.username}: ${resetPath}`)
    res.json({
      message: 'Reset link generated. It is valid for 1 hour.',
      devResetUrl: resetPath,
    })
  }),
)

router.post(
  '/reset-password',
  ah(async (req, res) => {
    const { token, password } = z
      .object({ token: z.string().min(10), password: z.string().min(8, 'Password must be at least 8 characters') })
      .parse(req.body)

    const user = await prisma.user.findFirst({
      where: { resetToken: token, resetTokenExpiry: { gt: new Date() } },
      include: { branch: true },
    })
    if (!user) throw new ApiError(400, 'This reset link is invalid or has expired.')

    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: await bcrypt.hash(password, 10), resetToken: null, resetTokenExpiry: null },
    })
    await audit(authedFromDb(user), 'PASSWORD_RESET', 'Password reset via reset link')
    res.json({ ok: true })
  }),
)

export default router
