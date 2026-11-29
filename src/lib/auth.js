// Admin is enforced by the server: editing only works on the admin port, which listens on
// 127.0.0.1 of the host computer. The Vercel site is static: it has no API and no admin.
// There is deliberately no password change/reset in the web UI (use `npm run set-password` on the host).
import { apiFetch, getMode } from './store'

const H = { 'Content-Type': 'application/json', 'X-Requested-With': 'icise' }

/** Static host (Vercel): no admin at all. Calendar server: fresh status (login, unpublished changes). */
export const getConfig = async () => {
  const mode = await getMode()
  if (!mode.server) return { adminAvailable: false, loggedIn: false, static: true }
  return apiFetch('config').catch(() => ({ adminAvailable: false, loggedIn: false }))
}

export const publish = () => apiFetch('publish', { method: 'POST', headers: H })

export const login = (password) =>
  apiFetch('login', { method: 'POST', headers: H, body: JSON.stringify({ password }) })

export const logout = () => apiFetch('logout', { method: 'POST', headers: H }).catch(() => {})
