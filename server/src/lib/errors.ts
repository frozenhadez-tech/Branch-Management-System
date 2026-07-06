import { NextFunction, Request, Response } from 'express'
import { ZodError } from 'zod'

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

/** Wrap async route handlers so rejections reach the error middleware. */
export const ah =
  (fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>) =>
  (req: Request, res: Response, next: NextFunction) => {
    fn(req, res, next).catch(next)
  }

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof ZodError) {
    const issue = err.issues[0]
    const where = issue.path.length ? ` (${issue.path.join('.')})` : ''
    return res.status(400).json({ error: `${issue.message}${where}` })
  }
  if (err instanceof ApiError) {
    return res.status(err.status).json({ error: err.message })
  }
  const anyErr = err as { code?: string; message?: string }
  if (anyErr?.code === 'LIMIT_FILE_SIZE') {
    return res.status(400).json({ error: 'File is too large (max 10 MB).' })
  }
  console.error(err)
  return res.status(500).json({ error: 'Something went wrong. Please try again.' })
}
