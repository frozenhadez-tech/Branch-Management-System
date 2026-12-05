import rateLimit from 'express-rate-limit'

const limiter = (windowMinutes: number, max: number, message: string) =>
  rateLimit({
    windowMs: windowMinutes * 60 * 1000,
    limit: max,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: message },
  })

/** Sign-in attempts per IP. Successful logins are not counted. */
export const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  message: { error: 'Too many sign-in attempts. Please wait 15 minutes and try again.' },
})

/** Password reset requests / attempts per IP. */
export const resetLimiter = limiter(60, 5, 'Too many password reset requests. Please try again in an hour.')
