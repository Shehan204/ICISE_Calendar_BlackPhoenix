// ICISE Calendar 2027 server
//
// Two listeners, both bound to 127.0.0.1 (never reachable from the LAN):
//   PUBLIC  (default 8080)  -> read-only calendar. Point the Cloudflare tunnel HERE.
//   ADMIN   (default 8081)  -> same calendar + editing. Only usable on this computer:
//                              open http://localhost:8081/ByBlackPhoenix/ in a browser here.
// Do NOT add the admin port to the tunnel. As a second safeguard, the admin listener
// refuses any request carrying Cloudflare / proxy headers.

import http from 'node:http'
import fs from 'node:fs'
import fsp from 'node:fs/promises'
import path from 'node:path'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { execFile } from 'node:child_process'
import { sanitizeData } from './validate.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const DIST = path.join(ROOT, 'dist')
const DATA_DIR = path.join(__dirname, 'data')
const DATA_FILE = path.join(DATA_DIR, 'calendar.json')
const ADMIN_FILE = path.join(__dirname, 'admin.json')
const SEED = path.join(ROOT, 'src', 'data', 'calendarData.json')
// The file the public (Vercel) site reads. Written only when the admin clicks Publish.
const PUBLISH_FILE = path.join(ROOT, 'public', 'data', 'calendar.json')
const PUBLISH_REL = 'public/data/calendar.json'

const BASE = '/ByBlackPhoenix'
const PUBLIC_PORT = Number(process.env.PORT || 8080)
const ADMIN_PORT = Number(process.env.ADMIN_PORT || 8081)
const HOST = '127.0.0.1'
const SESSION_HOURS = 8
const COOKIE = 'icise_admin'

// ---------- data ----------
async function seedData() {
  const seed = JSON.parse(await fsp.readFile(SEED, 'utf8'))
  return sanitizeData({ events: seed.holidays.map((h) => ({ ...h, category: 'holiday' })), notes: {} })
}

let data
async function loadData() {
  await fsp.mkdir(DATA_DIR, { recursive: true })
  try {
    data = sanitizeData(JSON.parse(await fsp.readFile(DATA_FILE, 'utf8')))
  } catch (err) {
    if (fs.existsSync(DATA_FILE)) {
      const bad = `${DATA_FILE}.corrupt-${Date.now()}`
      await fsp.copyFile(DATA_FILE, bad)
      console.warn(`! calendar.json unreadable (${err.message}); kept a copy at ${bad} and reseeded.`)
    }
    data = await seedData()
    await saveData(data)
  }
}

let writing = Promise.resolve()
function saveData(next) {
  // serialise writes; write to temp file then rename (no half-written files)
  writing = writing.then(async () => {
    if (fs.existsSync(DATA_FILE)) await fsp.copyFile(DATA_FILE, `${DATA_FILE}.bak`)
    const tmp = `${DATA_FILE}.tmp`
    await fsp.writeFile(tmp, JSON.stringify({ version: 1, savedAt: new Date().toISOString(), ...next }, null, 2))
    await fsp.rename(tmp, DATA_FILE)
  })
  return writing
}

// ---------- publishing (public/data/calendar.json -> git commit -> git push -> Vercel rebuild) ----------
const dataKey = (d) => JSON.stringify({ events: d.events, notes: d.notes })
const readPublished = () => {
  try {
    const j = JSON.parse(fs.readFileSync(PUBLISH_FILE, 'utf8'))
    return { key: dataKey(sanitizeData(j)), at: j.publishedAt || null }
  } catch {
    return { key: null, at: null }
  }
}
const publishStatus = () => {
  const p = readPublished()
  return { unpublished: p.key !== dataKey(data), publishedAt: p.at }
}

const git = (args) =>
  new Promise((resolve) =>
    execFile(
      'git', args,
      { cwd: ROOT, timeout: 90_000, windowsHide: true, env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } },
      (err, stdout, stderr) => resolve({ ok: !err, missing: err?.code === 'ENOENT', out: `${stdout}${stderr}`.trim() }),
    ),
  )
const lastLines = (s, n = 3) => s.split(/\r?\n/).filter(Boolean).slice(-n).join(' | ')

let publishing = false
async function publish() {
  if (publishing) return { status: 409, body: { error: 'A publish is already running.' } }
  publishing = true
  try {
    await fsp.mkdir(path.dirname(PUBLISH_FILE), { recursive: true })
    // only rewrite the file when the data really changed (the timestamp alone must not create a commit)
    let stamp = readPublished().at
    if (publishStatus().unpublished) {
      stamp = new Date().toISOString()
      await fsp.writeFile(PUBLISH_FILE, JSON.stringify({ version: 1, publishedAt: stamp, ...data }, null, 2) + '\n')
    }

    const repo = await git(['rev-parse', '--is-inside-work-tree'])
    if (repo.missing) return { status: 500, body: { error: 'Git is not installed or not on PATH. The file was saved; commit it manually.' } }
    if (!repo.ok) return { status: 409, body: { error: 'Saved the file, but this folder is not a git repository yet (see README: "First-time setup").' } }

    const add = await git(['add', '--', PUBLISH_REL])
    if (!add.ok) return { status: 500, body: { error: `git add failed: ${lastLines(add.out)}` } }
    const unchanged = (await git(['diff', '--cached', '--quiet', '--', PUBLISH_REL])).ok
    let committed = false
    if (!unchanged) {
      const msg = `Update calendar data (${(stamp || new Date().toISOString()).slice(0, 16).replace('T', ' ')} UTC)`
      const c = await git(['commit', '-m', msg, '--', PUBLISH_REL])
      if (!c.ok) return { status: 500, body: { error: `git commit failed: ${lastLines(c.out)}` } }
      committed = true
    }
    const push = await git(['push'])
    if (!push.ok) {
      return { status: 502, body: { error: `Committed locally but git push failed: ${lastLines(push.out)}. Fix the remote/sign-in and click Publish again.` } }
    }
    return { status: 200, body: { ok: true, committed, publishedAt: stamp } }
  } finally {
    publishing = false
  }
}

// ---------- admin auth ----------
const readAdmin = () => {
  try {
    return JSON.parse(fs.readFileSync(ADMIN_FILE, 'utf8'))
  } catch {
    return null
  }
}
const checkPassword = (pw) => {
  const a = readAdmin()
  if (!a || typeof pw !== 'string') return false
  const hash = crypto.scryptSync(pw, Buffer.from(a.salt, 'hex'), 64)
  return crypto.timingSafeEqual(hash, Buffer.from(a.hash, 'hex'))
}

const sessions = new Map() // token -> expiry
const newSession = () => {
  const t = crypto.randomBytes(32).toString('hex')
  sessions.set(t, Date.now() + SESSION_HOURS * 3600e3)
  return t
}
const cookieToken = (req) => {
  const m = (req.headers.cookie || '').match(new RegExp(`(?:^|; )${COOKIE}=([a-f0-9]{64})`))
  return m?.[1]
}
const isLoggedIn = (req) => {
  const t = cookieToken(req)
  const exp = t && sessions.get(t)
  if (!exp) return false
  if (exp < Date.now()) {
    sessions.delete(t)
    return false
  }
  return true
}

const attempts = [] // timestamps of failed logins
const tooManyAttempts = () => {
  const cutoff = Date.now() - 10 * 60e3
  while (attempts.length && attempts[0] < cutoff) attempts.shift()
  return attempts.length >= 5
}

// ---------- helpers ----------
const SEC_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'same-origin',
  'X-Frame-Options': 'DENY',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Content-Security-Policy':
    "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
}
const send = (res, status, body, headers = {}) => {
  const isObj = typeof body === 'object' && !Buffer.isBuffer(body)
  res.writeHead(status, {
    ...SEC_HEADERS,
    ...(isObj ? { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } : {}),
    ...headers,
  })
  res.end(isObj ? JSON.stringify(body) : body)
}
const readBody = (req, limit = 2_000_000) =>
  new Promise((resolve, reject) => {
    let size = 0
    const chunks = []
    req.on('data', (c) => {
      size += c.length
      if (size > limit) {
        reject(Object.assign(new Error('Body too large'), { status: 413 }))
        req.destroy()
      } else chunks.push(c)
    })
    req.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'))
      } catch {
        reject(Object.assign(new Error('Invalid JSON'), { status: 400 }))
      }
    })
    req.on('error', reject)
  })

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json', '.woff2': 'font/woff2',
}
async function serveStatic(res, rel) {
  const file = path.resolve(DIST, '.' + (rel === '/' || rel === '' ? '/index.html' : rel))
  if (!file.startsWith(DIST + path.sep)) return send(res, 403, { error: 'Forbidden' })
  try {
    const st = await fsp.stat(file)
    if (!st.isFile()) throw new Error()
    const isAsset = rel.startsWith('/assets/')
    send(res, 200, await fsp.readFile(file), {
      'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream',
      'Cache-Control': isAsset ? 'public, max-age=31536000, immutable' : 'no-cache',
    })
  } catch {
    // hash routing: anything unknown falls back to the app shell
    if (path.extname(rel)) return send(res, 404, 'Not found', { 'Content-Type': 'text/plain' })
    send(res, 200, await fsp.readFile(path.join(DIST, 'index.html')), {
      'Content-Type': TYPES['.html'], 'Cache-Control': 'no-cache',
    })
  }
}

// Requests that came through Cloudflare or any proxy must never reach admin.
const PROXY_HEADERS = ['cf-connecting-ip', 'cf-ray', 'cf-visitor', 'cf-ipcountry', 'cdn-loop', 'x-forwarded-for', 'x-forwarded-host', 'x-real-ip', 'forwarded']
const LOOPBACK = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1'])
const adminRequestAllowed = (req) => {
  if (!LOOPBACK.has(req.socket.remoteAddress)) return false
  if (PROXY_HEADERS.some((h) => h in req.headers)) return false
  const okHosts = [`localhost:${ADMIN_PORT}`, `127.0.0.1:${ADMIN_PORT}`]
  if (!okHosts.includes(req.headers.host)) return false // blocks DNS-rebinding
  const origin = req.headers.origin
  if (origin && !okHosts.map((h) => `http://${h}`).includes(origin)) return false // blocks cross-site requests
  return true
}

// ---------- request handler ----------
const makeHandler = (isAdminPort) => async (req, res) => {
  try {
    const url = new URL(req.url, 'http://x')
    let p = decodeURIComponent(url.pathname)

    if (isAdminPort && !adminRequestAllowed(req)) {
      return send(res, 403, 'Admin is only available directly on the host computer.', { 'Content-Type': 'text/plain' })
    }

    if (p === '/' || p === '' || p.toLowerCase() === BASE.toLowerCase()) {
      return send(res, 302, '', { Location: `${BASE}/` })
    }
    if (!p.startsWith(BASE + '/')) return send(res, 404, 'Not found', { 'Content-Type': 'text/plain' })
    p = p.slice(BASE.length)

    if (p.startsWith('/api/')) {
      const route = `${req.method} ${p}`

      if (route === 'GET /api/data') return send(res, 200, data)
      if (route === 'GET /api/config') {
        return send(res, 200, {
          adminAvailable: isAdminPort,
          adminConfigured: isAdminPort ? !!readAdmin() : undefined,
          loggedIn: isAdminPort ? isLoggedIn(req) : false,
          publish: isAdminPort && isLoggedIn(req) ? publishStatus() : undefined,
        })
      }

      if (!isAdminPort) return send(res, 403, { error: 'Read-only.' })
      if (req.headers['x-requested-with'] !== 'icise') return send(res, 403, { error: 'Bad request origin.' })

      if (route === 'POST /api/login') {
        if (!readAdmin()) return send(res, 503, { error: 'Admin password not set. On this computer run: npm run set-password' })
        if (tooManyAttempts()) return send(res, 429, { error: 'Too many attempts. Wait 10 minutes.' })
        const { password } = await readBody(req, 10_000)
        if (!checkPassword(password)) {
          attempts.push(Date.now())
          return send(res, 401, { error: 'Incorrect password.' })
        }
        const t = newSession()
        return send(res, 200, { ok: true }, {
          'Set-Cookie': `${COOKIE}=${t}; Path=${BASE}; HttpOnly; SameSite=Strict; Max-Age=${SESSION_HOURS * 3600}`,
        })
      }
      if (route === 'POST /api/logout') {
        sessions.delete(cookieToken(req))
        return send(res, 200, { ok: true }, { 'Set-Cookie': `${COOKIE}=; Path=${BASE}; HttpOnly; SameSite=Strict; Max-Age=0` })
      }
      if (route === 'PUT /api/data') {
        if (!isLoggedIn(req)) return send(res, 401, { error: 'Sign in again.' })
        const next = sanitizeData(await readBody(req))
        await saveData(next)
        data = next
        return send(res, 200, data)
      }
      if (route === 'POST /api/publish') {
        if (!isLoggedIn(req)) return send(res, 401, { error: 'Sign in again.' })
        const r = await publish()
        return send(res, r.status, r.body)
      }
      if (route === 'POST /api/reset') {
        if (!isLoggedIn(req)) return send(res, 401, { error: 'Sign in again.' })
        data = await seedData()
        await saveData(data)
        return send(res, 200, data)
      }
      return send(res, 404, { error: 'Unknown endpoint' })
    }

    if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'Method not allowed', { 'Content-Type': 'text/plain' })
    return serveStatic(res, p)
  } catch (err) {
    const status = err.status || (err.message?.startsWith('Expected') || err.message?.startsWith('Too many') ? 400 : 500)
    if (status === 500) console.error(err)
    if (!res.headersSent) send(res, status, { error: status === 500 ? 'Server error' : err.message })
  }
}

// ---------- start ----------
if (!fs.existsSync(path.join(DIST, 'index.html'))) {
  console.error('dist/ not found. Run "npm run build" first.')
  process.exit(1)
}
await loadData()

const listen = (port, admin) =>
  new Promise((resolve, reject) => {
    const s = http.createServer(makeHandler(admin))
    s.on('error', reject)
    s.listen(port, HOST, resolve)
  })

try {
  await listen(PUBLIC_PORT, false)
  await listen(ADMIN_PORT, true)
} catch (err) {
  console.error(`Could not start: ${err.message} (is the calendar already running?)`)
  process.exit(1)
}

console.log(`
  ICISE Calendar 2027 — ByBlackPhoenix
  Public (tunnel this):  http://localhost:${PUBLIC_PORT}${BASE}/
  Admin (this PC only):  http://localhost:${ADMIN_PORT}${BASE}/
  ${readAdmin() ? '' : '! Admin password not set yet — run: npm run set-password\n'}  Data file: ${DATA_FILE}
`)
