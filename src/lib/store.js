import { useCallback, useEffect, useRef, useState } from 'react'

export const API = `${import.meta.env.BASE_URL}api/`
const STATIC_DATA = `${import.meta.env.BASE_URL}data/calendar.json`
const WRITE_HEADERS = { 'Content-Type': 'application/json', 'X-Requested-With': 'icise' }

const newId = () => crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`

export const apiFetch = async (path, opts = {}) => {
  const res = await fetch(API + path, { credentials: 'same-origin', cache: 'no-store', ...opts })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw Object.assign(new Error(body.error || `Request failed (${res.status})`), { status: res.status })
  return body
}

/**
 * Works out once whether we're talking to the calendar server (your PC / tunnel)
 * or sitting on a static host such as Vercel, where there is no API and the
 * data comes from the published data/calendar.json file.
 */
let modePromise
export const getMode = () =>
  (modePromise ||= fetch(API + 'config', { cache: 'no-store', credentials: 'same-origin' })
    .then((r) =>
      r.ok && (r.headers.get('content-type') || '').includes('application/json')
        ? r.json().then((c) => ({ server: true, ...c }))
        : { server: false },
    )
    .catch(() => ({ server: false })))

const loadData = async () => {
  if ((await getMode()).server) return apiFetch('data')
  const res = await fetch(`${STATIC_DATA}?t=${Date.now()}`, { cache: 'no-store' })
  if (!res.ok) throw new Error('No published data')
  const j = await res.json()
  return { events: j.events || [], notes: j.notes || {} }
}

/** Light client-side check; the server does the real validation. */
export const validateImport = (obj) => {
  if (!obj || !Array.isArray(obj.events)) throw new Error('File has no "events" list.')
  return { events: obj.events, notes: obj.notes && typeof obj.notes === 'object' ? obj.notes : {} }
}

/**
 * Calendar data lives on the server (server/data/calendar.json), so every visitor sees the same thing.
 * Viewers re-fetch every minute and when the tab regains focus. Admin edits are sent to the server;
 * if saving fails the change is rolled back.
 */
export function useCalendarStore({ onError, onAuthLost, onSaved }) {
  const [state, setState] = useState({ events: [], notes: {} })
  const [status, setStatus] = useState('loading') // loading | ready | error
  const ref = useRef(state)
  ref.current = state

  const refresh = useCallback(async () => {
    try {
      const d = await loadData()
      setState(d)
      setStatus('ready')
    } catch {
      setStatus((s) => (s === 'ready' ? s : 'error'))
    }
  }, [])

  useEffect(() => {
    refresh()
    const id = setInterval(refresh, 60_000)
    const onFocus = () => document.visibilityState === 'visible' && refresh()
    document.addEventListener('visibilitychange', onFocus)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', onFocus)
    }
  }, [refresh])

  const commit = useCallback(
    async (next) => {
      const prev = ref.current
      setState(next)
      try {
        const saved = await apiFetch('data', { method: 'PUT', headers: WRITE_HEADERS, body: JSON.stringify(next) })
        setState(saved)
        onSaved?.()
        return true
      } catch (err) {
        setState(prev)
        if (err.status === 401) onAuthLost?.()
        onError?.(`Not saved: ${err.message}`)
        return false
      }
    },
    [onError, onAuthLost, onSaved],
  )

  const s = () => ref.current
  const addEvent = (ev) => commit({ ...s(), events: [...s().events, { ...ev, id: newId() }] })
  const updateEvent = (ev) => commit({ ...s(), events: s().events.map((e) => (e.id === ev.id ? ev : e)) })
  const deleteEvent = (id) => commit({ ...s(), events: s().events.filter((e) => e.id !== id) })
  const setNote = (month, text) => commit({ ...s(), notes: { ...s().notes, [month]: text } })
  const replaceAll = (next) => commit(next)
  const reset = async () => {
    try {
      setState(await apiFetch('reset', { method: 'POST', headers: WRITE_HEADERS }))
      onSaved?.()
      return true
    } catch (err) {
      if (err.status === 401) onAuthLost?.()
      onError?.(err.message)
      return false
    }
  }

  return { ...state, status, refresh, addEvent, updateEvent, deleteEvent, setNote, replaceAll, reset }
}
