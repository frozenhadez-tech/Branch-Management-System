import 'dotenv/config'
import path from 'path'

export const config = {
  port: Number(process.env.PORT || 4000),
  jwtSecret: process.env.JWT_SECRET || 'dev-secret-change-me',
  tokenTtlHours: 12,
  uploadDir: path.resolve(__dirname, '..', 'uploads'),
  maxUploadBytes: 10 * 1024 * 1024, // 10 MB deposit slips
}
