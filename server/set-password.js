// Sets the admin password. Must be run on the host computer (needs file access).
// If a password already exists you must enter it first.
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import readline from 'node:readline'
import { fileURLToPath } from 'node:url'

const ADMIN_FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), 'admin.json')

const ask = (q) =>
  new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true })
    rl._writeToOutput = (s) => rl.output.write(s.startsWith(q) ? s : '*') // hide typing
    rl.question(q, (a) => {
      rl.close()
      process.stdout.write('\n')
      resolve(a)
    })
  })

const existing = fs.existsSync(ADMIN_FILE) ? JSON.parse(fs.readFileSync(ADMIN_FILE, 'utf8')) : null
if (existing) {
  const cur = await ask('Current admin password: ')
  const hash = crypto.scryptSync(cur, Buffer.from(existing.salt, 'hex'), 64)
  if (!crypto.timingSafeEqual(hash, Buffer.from(existing.hash, 'hex'))) {
    console.error('Wrong password. Nothing changed.')
    process.exit(1)
  }
}
const a = await ask('New admin password (min 8 chars): ')
if (a.length < 8) {
  console.error('Too short. Nothing changed.')
  process.exit(1)
}
const b = await ask('Repeat new password: ')
if (a !== b) {
  console.error('Passwords do not match. Nothing changed.')
  process.exit(1)
}
const salt = crypto.randomBytes(16)
fs.writeFileSync(ADMIN_FILE, JSON.stringify({ salt: salt.toString('hex'), hash: crypto.scryptSync(a, salt, 64).toString('hex') }))
console.log('Admin password saved. Restart is not needed.')
