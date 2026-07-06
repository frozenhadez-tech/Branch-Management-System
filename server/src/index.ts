import express from 'express'
import cors from 'cors'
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

const app = express()
app.use(cors())
app.use(express.json({ limit: '2mb' }))

fs.mkdirSync(config.uploadDir, { recursive: true })
app.use('/uploads', express.static(config.uploadDir))

app.get('/api/health', (_req, res) => res.json({ ok: true }))
app.use('/api/auth', authRoutes)
app.use('/api/branches', branchRoutes)
app.use('/api/users', userRoutes)
app.use('/api/reports', reportRoutes)
app.use('/api/dashboard', dashboardRoutes)
app.use('/api/notifications', notificationRoutes)
app.use('/api/audit', auditRoutes)
app.use('/api/exports', exportRoutes)

app.use(errorHandler)

app.listen(config.port, () => {
  console.log(`✔ BMS API running at http://localhost:${config.port}`)
})
