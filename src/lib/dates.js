import { YEAR } from './constants'

export const pad = (n) => String(n).padStart(2, '0')
export const iso = (m, d, y = YEAR) => `${y}-${pad(m)}-${pad(d)}`
export const daysInMonth = (m, y = YEAR) => new Date(y, m, 0).getDate()
export const firstDow = (m, y = YEAR) => new Date(y, m - 1, 1).getDay()
export const dowOf = (isoDate) => {
  const [y, m, d] = isoDate.split('-').map(Number)
  return new Date(y, m - 1, d).getDay()
}

const addDays = (isoDate, n) => {
  const [y, m, d] = isoDate.split('-').map(Number)
  const dt = new Date(y, m - 1, d + n)
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`
}
export const nextDay = (isoDate) => addDays(isoDate, 1)

/** Map of 'YYYY-MM-DD' -> events[] with multi-day events expanded (capped at 366 days). */
export const indexByDate = (events) => {
  const map = {}
  for (const ev of events) {
    const end = ev.endDate && ev.endDate > ev.date ? ev.endDate : ev.date
    let cur = ev.date
    for (let i = 0; i < 366 && cur <= end; i++, cur = addDays(cur, 1)) {
      ;(map[cur] ||= []).push(ev)
    }
  }
  for (const k in map) map[k].sort(sortEvents)
  return map
}

const sortEvents = (a, b) =>
  (a.category === 'holiday' ? 0 : 1) - (b.category === 'holiday' ? 0 : 1) ||
  (a.time || '').localeCompare(b.time || '') ||
  a.title.localeCompare(b.title)

export const prettyDate = (isoDate) => {
  const [y, m, d] = isoDate.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString(undefined, {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  })
}
