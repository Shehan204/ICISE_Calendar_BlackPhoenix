import Network from './Network'
import { HOLIDAY_TYPES, MONTHS, YEAR, colorOf } from '../lib/constants'
import { daysInMonth, firstDow, iso } from '../lib/dates'

export default function Glance({ byDate, go }) {
  return (
    <section className="page glance">
      <aside className="panel">
        <p className="step-label">ICISE {YEAR}</p>
        <h2 className="month-name">STAY CONNECTED</h2>
        <p className="panel-sub">ICISE Research Calendar {YEAR}</p>
        <div className="panel-net big">
          <Network data={MONTHS[11]} minHalf={14} />
        </div>
        <p className="net-hint">Drag the nodes · click to send a pulse</p>
        <div className="tip">
          <h3>The Convergence Era</h3>
          <p>AI for Sustainable, Intelligent, and Inclusive Futures. Calls for papers, dates and updates: icise.scu.lk</p>
        </div>
        <p className="panel-site">icise.scu.lk</p>
      </aside>

      <div className="sheet">
        <h2 className="sheet-year">{YEAR} AT A GLANCE</h2>
        <div className="mini-wrap">
          {MONTHS.map((m) => {
            const lead = firstDow(m.month)
            const total = daysInMonth(m.month)
            return (
              <button key={m.month} className="mini" onClick={() => go(m.month)} aria-label={`Open ${m.name}`}>
                <h4>{m.name}</h4>
                <div className="mini-grid">
                  {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => (
                    <span key={i} className="mini-dow">{d}</span>
                  ))}
                  {Array.from({ length: lead }, (_, i) => <span key={`e${i}`} />)}
                  {Array.from({ length: total }, (_, i) => {
                    const day = i + 1
                    const items = byDate[iso(m.month, day)] || []
                    const pub = items.some((e) => e.category === 'holiday' && e.types?.includes('public'))
                    const ev = items.find((e) => e.category !== 'holiday')
                    const dow = (lead + i) % 7
                    return (
                      <span
                        key={day}
                        className={`mini-day ${pub ? 'pub' : dow === 0 || dow === 6 ? 'we' : ''}`}
                        title={items.map((e) => e.title).join(', ') || undefined}
                      >
                        {day}
                        {ev && <i style={{ background: colorOf(ev) }} />}
                      </span>
                    )
                  })}
                </div>
              </button>
            )
          })}
        </div>
        <div className="legend">
          {Object.entries(HOLIDAY_TYPES).map(([k, v]) => (
            <span key={k}><i style={{ background: v.color }} />{v.label}</span>
          ))}
          <span><i className="sq" style={{ background: '#F7931E' }} />Events (dot under date)</span>
        </div>
      </div>
    </section>
  )
}
