import { NextFunction, Request, Response } from 'express'
import jwt from 'jsonwebtoken'
import { config } from '../config'
import { prisma } from '../lib/prisma'

export interface AuthedUser {
  id: string
  role: string
  branchId: string | null
  branchName: string | null
  username: string
  fullName: string
  email: string
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthedUser
    }
  }
}

export function signToken(userId: string, tokenVersion: number): string {
  return jwt.sign({ sub: userId, tv: tokenVersion }, config.jwtSecret, {
    expiresIn: `${config.tokenTtlHours}h`,
    algorithm: 'HS256',
  })
}

export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  try {
    const header = req.headers.authorization
    if (!header?.startsWith('Bearer ')) return res.status(401).json({ error: 'Not signed in.' })
    const payload = jwt.verify(header.slice(7), config.jwtSecret, { algorithms: ['HS256'] }) as { sub?: string; tv?: number }
    if (!payload.sub) return res.status(401).json({ error: 'Invalid session.' })

    const user = await prisma.user.findUnique({ where: { id: payload.sub }, include: { branch: true } })
    if (!user || !user.isActive) return res.status(401).json({ error: 'Account is disabled.' })
    // Tokens issued before the last password change are no longer valid.
    if (payload.tv !== user.tokenVersion) {
      return res.status(401).json({ error: 'Session expired. Please sign in again.' })
    }

    req.user = {
      id: user.id,
      role: user.role,
      branchId: user.branchId,
      branchName: user.branch?.name ?? null,
      username: user.username,
      fullName: user.fullName,
      email: user.email,
    }
    next()
  } catch {
    return res.status(401).json({ error: 'Session expired. Please sign in again.' })
  }
}

export function requireAdmin(req: Request, res: Response, next: NextFunction) {
  if (req.user?.role !== 'ADMIN') return res.status(403).json({ error: 'Main Office access only.' })
  next()
}

export function requireBranch(req: Request, res: Response, next: NextFunction) {
  if (req.user?.role !== 'BRANCH' || !req.user.branchId) {
    return res.status(403).json({ error: 'Branch access only.' })
  }
  next()
}
