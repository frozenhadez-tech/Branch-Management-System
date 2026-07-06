import { prisma } from './prisma'

interface NotifyArgs {
  type: string
  title: string
  message: string
  link?: string
}

/** Notification for all Main Office users. */
export async function notifyAdmins(args: NotifyArgs, branchId?: string) {
  await prisma.notification.create({
    data: { audience: 'ADMIN', branchId: branchId ?? null, ...args },
  })
}

/** Notification for a specific branch's users. */
export async function notifyBranch(branchId: string, args: NotifyArgs) {
  await prisma.notification.create({
    data: { audience: 'BRANCH', branchId, ...args },
  })
}
