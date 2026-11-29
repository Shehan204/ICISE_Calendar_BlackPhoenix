import { CATEGORIES, HOLIDAY_TYPES } from './constants'
import { nextDay } from './dates'

const download = (filename, content, type) => {
  const url = URL.createObjectURL(new Blob([content], { type }))
  const a = Object.assign(document.createElement('a'), { href: url, download: filename })
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export const exportJSON = (state) =>
  download(
    'icise-calendar-2027.json',
    JSON.stringify({ version: 1, events: state.events, notes: state.notes }, null, 2),
    'application/json',
  )

const esc = (s = '') => String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n')
const compact = (d) => d.replace(/-/g, '')
const stamp = () => new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '')

export const exportICS = (events) => {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//ICISE//Research Calendar 2027//EN', 'CALSCALE:GREGORIAN']
  for (const ev of events) {
    const end = ev.endDate && ev.endDate > ev.date ? ev.endDate : ev.date
    const cat = ev.category === 'holiday'
      ? (ev.types || []).map((t) => HOLIDAY_TYPES[t]?.label).filter(Boolean).join(',')
      : CATEGORIES[ev.category]?.label
    lines.push('BEGIN:VEVENT', `UID:${ev.id}@icise-calendar`, `DTSTAMP:${stamp()}`)
    if (ev.time && !ev.endDate) {
      const t = ev.time.replace(':', '') + '00'
      const te = (ev.endTime || ev.time).replace(':', '') + '00'
      lines.push(`DTSTART:${compact(ev.date)}T${t}`, `DTEND:${compact(ev.date)}T${te}`)
    } else {
      lines.push(`DTSTART;VALUE=DATE:${compact(ev.date)}`, `DTEND;VALUE=DATE:${compact(nextDay(end))}`)
    }
    lines.push(`SUMMARY:${esc(ev.title)}`)
    if (cat) lines.push(`CATEGORIES:${esc(cat)}`)
    if (ev.location) lines.push(`LOCATION:${esc(ev.location)}`)
    if (ev.description) lines.push(`DESCRIPTION:${esc(ev.description)}`)
    lines.push('END:VEVENT')
  }
  lines.push('END:VCALENDAR')
  download('icise-calendar-2027.ics', lines.join('\r\n'), 'text/calendar')
}
