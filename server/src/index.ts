import express from 'express'
import cors from 'cors'
import helmet from 'helmet'
import fs from 'fs'
import { config } from './config'
import { errorHandler } from './lib/errors'
import authRoutes from './routes/auth'
import branchRoutes from './routes/branches'
import userRoutes from './routes/users'
import reportRoutes from './routes/reports'
import dashboardRoutes from './routes/dashboard'
import notificationRoutes from './routes/notifications'
import auditRoutes from './routes/audit'
import exportRoutes from './routes/exports'
import inventoryRoutes from './routes/inventory'

const app = express()
// Behind a reverse proxy in production, so rate limits see the real client IP.
if (config.isProd) app.set('trust proxy', 1)
app.disable('x-powered-by')
app.use(helmet())
app.use(cors({ origin: config.corsOrigins }))
app.use(express.json({ limit: '2mb' }))

// Deposit slips are NOT served statically: they go through the authenticated
// GET /api/reports/:id/slip route so only the owning branch and admins can read them.
fs.mkdirSync(config.uploadDir, { recursive: true })

app.get('/api/health', (_req, res) => res.json({ ok: true }))
app.use('/api/auth', authRoutes)
app.use('/api/branches', branchRoutes)
app.use('/api/users', userRoutes)
app.use('/api/reports', reportRoutes)
app.use('/api/dashboard', dashboardRoutes)
app.use('/api/notifications', notificationRoutes)
app.use('/api/audit', auditRoutes)
app.use('/api/exports', exportRoutes)
app.use('/api/inventory', inventoryRoutes)

app.use(errorHandler)

app.listen(config.port, () => {
  console.log(`✔ BMS API running at http://localhost:${config.port}`)
})
