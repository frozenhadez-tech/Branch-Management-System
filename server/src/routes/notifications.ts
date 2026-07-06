import { Router } from 'express'
import { z } from 'zod'
import { prisma } from '../lib/prisma'
import { ah, ApiError } from '../lib/errors'
import { requireAuth, requireAdmin } from '../middleware/auth'
import { notifyBranch } from '../lib/notify'
import { audit } from '../lib/audit'
import { todayStr } from '../lib/dates'

const router = Router()
router.use(requireAuth)

function scopeFor(user: { role: string; branchId: string | null }) {
  return user.role === 'ADMIN'
    ? { audience: 'ADMIN' }
    : { audience: 'BRANCH', branchId: user.branchId! }
}

router.get(
  '/',
  ah(async (req, res) => {
    const where = scopeFor(req.user!)
    const [rows, unread] = await Promise.all([
      prisma.notification.findMany({ where, orderBy: { createdAt: 'desc' }, take: 30 }),
      prisma.notification.count({ where: { ...where, isRead: false } }),
    ])
    res.json({ rows, unread })
  }),
)

router.post(
  '/:id/read',
  ah(async (req, res) => {
    const n = await prisma.notification.findUnique({ where: { id: req.params.id } })
    if (!n) throw new ApiError(404, 'Notification not found.')
    const scope = scopeFor(req.user!)
    if (n.audience !== scope.audience || (scope.audience === 'BRANCH' && n.branchId !== req.user!.branchId)) {
      throw new ApiError(403, 'Not your notification.')
    }
    await prisma.notification.update({ where: { id: n.id }, data: { isRead: true } })
    res.json({ ok: true })
  }),
)

router.post(
  '/read-all',
  ah(async (req, res) => {
    await prisma.notification.updateMany({ where: { ...scopeFor(req.user!), isRead: false }, data: { isRead: true } })
    res.json({ ok: true })
  }),
)

// Main Office nudges a branch that hasn't submitted yet.
router.post(
  '/remind',
  requireAdmin,
  ah(async (req, res) => {
    const { branchId } = z.object({ branchId: z.string().min(1) }).parse(req.body)
    const branch = await prisma.branch.findUnique({ where: { id: branchId } })
    if (!branch) throw new ApiError(404, 'Branch not found.')
    await notifyBranch(branchId, {
      type: 'REPORT_REMINDER',
      title: 'Daily report reminder',
      message: `Reminder from the Main Office: please submit your daily sales report for ${todayStr()} before closing.`,
      link: '/daily-report',
    })
    await audit(req.user!, 'REMINDER_SENT', `Sent report reminder to ${branch.name}`, { id: branch.id, name: branch.name })
    res.json({ ok: true })
  }),
)

export default router
