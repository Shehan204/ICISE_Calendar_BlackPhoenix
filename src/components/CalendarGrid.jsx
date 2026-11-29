import { DOW, HOLIDAY_TYPES, colorOf } from '../lib/constants'
import { daysInMonth, firstDow, iso } from '../lib/dates'

export default function CalendarGrid({ month, byDate, onDayClick, isAdmin }) {
  const total = daysInMonth(month)
  const lead = firstDow(month)
  const cells = [...Array(lead).fill(null), ...Array.from({ length: total }, (_, i) => i + 1)]
  while (cells.length % 7) cells.push(null)

  return (
    <div className="grid" role="grid" aria-label="Month calendar">
      {DOW.map((d, i) => (
        <div key={d} className={`dow ${i === 0 || i === 6 ? 'weekend' : ''}`} role="columnheader">
          {d}
        </div>
      ))}
      {cells.map((day, i) => {
        if (!day) return <div key={`e${i}`} className="cell empty" />
        const date = iso(month, day)
        const items = byDate[date] || []
        const holidays = items.filter((e) => e.category === 'holiday')
        const events = items.filter((e) => e.category !== 'holiday')
        const hidden = Math.max(0, events.length - 2) + Math.max(0, holidays.length - 1)
        const types = [...new Set(holidays.flatMap((h) => h.types || []))]
        const dow = i % 7
        const cls = [
          'cell',
          dow === 0 || dow === 6 ? 'weekend' : '',
          types.includes('public') ? 'public' : '',
          items.length ? 'has-items' : '',
        ].join(' ')
        const label = `${date}${items.length ? ': ' + items.map((e) => e.title).join(', ') : ''}`
        return (
          <button
            key={date}
            className={cls}
            onClick={() => onDayClick(date)}
            aria-label={label}
            style={{ animationDelay: `${i * 12}ms` }}
          >
            <span className="num">{day}</span>
            {types.length > 0 && (
              <span className="dots">
                {['bank', 'public', 'mercantile'].filter((t) => types.includes(t)).map((t) => (
                  <i key={t} style={{ background: HOLIDAY_TYPES[t].color }} title={HOLIDAY_TYPES[t].label} />
                ))}
              </span>
            )}
            {holidays.slice(0, 1).map((h) => (
              <span key={h.id} className="hol-label">{h.title}</span>
            ))}
            {events.slice(0, 2).map((e) => (
              <span key={e.id} className="chip" title={e.title} style={{ "--c": colorOf(e) }}>
                {e.time && <b>{e.time} </b>}
                {e.title}
              </span>
            ))}
            {hidden > 0 && <span className="more">+{hidden} more</span>}
            {isAdmin && <span className="add-hint" aria-hidden="true">+</span>}
          </button>
        )
      })}
    </div>
  )
}
