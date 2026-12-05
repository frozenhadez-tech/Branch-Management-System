// Creates server/.env from server/.env.example with a freshly generated JWT secret.
// Never overwrites an existing .env.
const fs = require('fs')
const path = require('path')
const crypto = require('crypto')

const dir = path.join(__dirname, '..', 'server')
const target = path.join(dir, '.env')

if (fs.existsSync(target)) {
  console.log('server/.env already exists - leaving it unchanged.')
} else {
  const secret = crypto.randomBytes(48).toString('hex')
  const example = fs.readFileSync(path.join(dir, '.env.example'), 'utf8')
  fs.writeFileSync(target, example.replace(/^JWT_SECRET=.*$/m, `JWT_SECRET="${secret}"`))
  console.log('Created server/.env with a random JWT_SECRET.')
}
