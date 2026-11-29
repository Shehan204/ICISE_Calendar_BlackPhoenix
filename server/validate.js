// Shared validation for calendar data coming from the admin UI or an imported file.
const DATE = /^2027-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/
const CATEGORIES = new Set(['holiday', 'conference', 'deadline', 'workshop', 'meeting', 'other'])
const TYPES = new Set(['bank', 'public', 'mercantile'])

const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '')

export function sanitizeData(input) {
  if (!input || typeof input !== 'object' || !Array.isArray(input.events)) {
    throw new Error('Expected { events: [...], notes: {...} }')
  }
  if (input.events.length > 5000) throw new Error('Too many entries (max 5000).')

  const ids = new Set()
  const events = []
  for (const e of input.events) {
    if (!e || typeof e !== 'object') continue
    const title = str(e.title, 200)
    const date = str(e.date, 10)
    if (!title || !DATE.test(date)) continue
    let id = str(e.id, 80) || `${date}-${Math.random().toString(36).slice(2, 10)}`
    while (ids.has(id)) id += 'x'
    ids.add(id)
    const category = CATEGORIES.has(e.category) ? e.category : 'other'
    const out = { id, title, date, category }
    if (category === 'holiday') {
      const types = Array.isArray(e.types) ? [...new Set(e.types.filter((t) => TYPES.has(t)))] : []
      out.types = types.length ? types : ['public']
    }
    const endDate = str(e.endDate, 10)
    if (DATE.test(endDate) && endDate > date) out.endDate = endDate
    const time = str(e.time, 5)
    if (TIME.test(time)) {
      out.time = time
      const endTime = str(e.endTime, 5)
      if (TIME.test(endTime) && endTime >= time) out.endTime = endTime
    }
    const location = str(e.location, 200)
    if (location) out.location = location
    const description = str(e.description, 2000)
    if (description) out.description = description
    if (e.builtin === true) out.builtin = true
    events.push(out)
  }

  const notes = {}
  if (input.notes && typeof input.notes === 'object') {
    for (let m = 1; m <= 12; m++) {
      const v = str(input.notes[m], 5000)
      if (v) notes[m] = v
    }
  }
  return { events, notes }
}
