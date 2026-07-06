import { Router } from 'express'
import { prisma } from '../lib/prisma'
import { ah } from '../lib/errors'
import { requireAuth, requireAdmin } from '../middleware/auth'
import { toDbDate, isValidDateStr } from '../lib/dates'

const router = Router()
router.use(requireAuth, requireAdmin)

router.get(
  '/',
  ah(async (req, res) => {
    const q = req.query as Record<string, string | undefined>
    const page = Math.max(1, Number(q.page) || 1)
    const pageSize = Math.min(100, Math.max(1, Number(q.pageSize) || 30))

    const where: Record<string, unknown> = {}
    if (q.action) where.action = q.action
    if (q.userId) where.userId = q.userId
    const range: Record<string, Date> = {}
    if (q.from && isValidDateStr(q.from)) range.gte = toDbDate(q.from)
    if (q.to && isValidDateStr(q.to)) {
      const end = toDbDate(q.to)
      end.setUTCDate(end.getUTCDate() + 1)
      range.lt = end
    }
    if (Object.keys(range).length) where.createdAt = range

    const [total, rows, actions] = await Promise.all([
      prisma.auditLog.count({ where }),
      prisma.auditLog.findMany({
        where,
        include: { user: { select: { fullName: true, username: true, role: true } } },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.auditLog.findMany({ distinct: ['action'], select: { action: true }, orderBy: { action: 'asc' } }),
    ])
    res.json({ rows, total, page, pageSize, actions: actions.map((a) => a.action) })
  }),
)

export default router
