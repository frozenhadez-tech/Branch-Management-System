import 'dotenv/config'
import path from 'path'

const isProd = process.env.NODE_ENV === 'production'

const WEAK_SECRETS = new Set(['change-me', 'dev-secret-change-me', 'secret', 'changeme'])

function loadJwtSecret(): string {
  const secret = process.env.JWT_SECRET?.trim() ?? ''
  const weak = secret.length < 32 || WEAK_SECRETS.has(secret)
  if (isProd && weak) {
    throw new Error(
      'JWT_SECRET must be set to a random string of at least 32 characters in production. ' +
        'Generate one with: node -e "console.log(require(\'crypto\').randomBytes(48).toString(\'hex\'))"',
    )
  }
  if (!secret) {
    throw new Error('JWT_SECRET is not set. Run "npm run setup" (it creates server/.env) or copy server/.env.example to server/.env.')
  }
  if (weak) console.warn('⚠ JWT_SECRET is weak. Fine for local development, but set a long random value before deploying.')
  return secret
}

export const config = {
  isProd,
  port: Number(process.env.PORT || 4000),
  jwtSecret: loadJwtSecret(),
  tokenTtlHours: 12,
  /** Browser origins allowed to call the API (comma-separated in CORS_ORIGIN). */
  corsOrigins: (process.env.CORS_ORIGIN || 'http://localhost:5173')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  uploadDir: path.resolve(__dirname, '..', 'uploads'),
  maxUploadBytes: 10 * 1024 * 1024, // 10 MB deposit slips
}
