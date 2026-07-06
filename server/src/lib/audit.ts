import { prisma } from './prisma'
import { AuthedUser } from '../middleware/auth'

export async function audit(
  user: AuthedUser | null,
  action: string,
  details?: string,
  branchOverride?: { id: string | null; name: string | null },
) {
  try {
    await prisma.auditLog.create({
      data: {
        userId: user?.id ?? null,
        branchId: branchOverride ? branchOverride.id : user?.branchId ?? null,
        branchName: branchOverride ? branchOverride.name : user?.branchName ?? null,
        action,
        details: details ?? null,
      },
    })
  } catch (err) {
    console.error('audit log failed', err)
  }
}
