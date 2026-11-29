import { useEffect, useState } from 'react'
import Network from './Network'
import CalendarGrid from './CalendarGrid'
import { CATEGORIES, HOLIDAY_TYPES, MONTHS, YEAR } from '../lib/constants'
import logoIcise from '../assets/logo-icise.svg'
import logoScu from '../assets/logo-scu.svg'

export default function MonthPage({ month, byDate, notes, setNote, isAdmin, onDayClick, go }) {
  const m = MONTHS[month - 1]
  const next = MONTHS[month % 12]
  const [draft, setDraft] = useState(notes[month] || '')
  useEffect(() => setDraft(notes[month] || ''), [month, notes])

  const usedCats = new Set(
    Object.entries(byDate)
      .filter(([d]) => Number(d.slice(5, 7)) === month)
      .flatMap(([, evs]) => evs.filter((e) => e.category !== 'holiday').map((e) => e.category)),
  )

  return (
    <section className="page month" key={month}>
      <aside className="panel">
        <p className="step-label">
          {String(month).padStart(2, '0')} / 12 <span>·</span> {m.step}
        </p>
        <h2 className="month-name">{m.name.toUpperCase()}</h2>
        <p className="panel-sub">ICISE Research Calendar {YEAR}</p>

        <div className="panel-net">
          <Network key={month} data={m} minHalf={14} label={`${m.step}: research network grows to ${m.nodes.length} nodes`} />
        </div>
        <p className="net-hint">Drag the nodes · click to send a pulse</p>

        <div className="tip">
          <h3>{m.tipTitle}</h3>
          <p>{m.tip}</p>
        </div>
        <p className="panel-site">icise.scu.lk</p>
      </aside>

      <div className="sheet">
        <h2 className="sheet-year">{YEAR}</h2>

        <CalendarGrid month={month} byDate={byDate} onDayClick={onDayClick} isAdmin={isAdmin} />

        <div className="legend">
          {Object.entries(HOLIDAY_TYPES).map(([k, v]) => (
            <span key={k}><i style={{ background: v.color }} />{v.label}</span>
          ))}
          {[...usedCats].map((k) => (
            <span key={k}><i className="sq" style={{ background: CATEGORIES[k]?.color }} />{CATEGORIES[k]?.label}</span>
          ))}
        </div>

        <div className="notes">
          <div className="notes-head">
            <span>NOTES</span>
            <button className="next-step" onClick={() => go(month === 12 ? 0 : month + 1)}>
              NEXT STEP: {next.step}
            </button>
          </div>
          {isAdmin ? (
            <textarea
              value={draft}
              placeholder="Add notes for this month (visible to everyone)…"
              onChange={(e) => setDraft(e.target.value)}
              onBlur={() => draft !== (notes[month] || '') && setNote(month, draft)}
              rows={2}
            />
          ) : (
            <div className="notes-lines">{notes[month] || ''}</div>
          )}
        </div>

        <footer className="sheet-foot">
          <div className="timeline" role="tablist" aria-label="Research cycle months">
            {MONTHS.map((mm, i) => (
              <button
                key={mm.step}
                role="tab"
                aria-selected={i + 1 === month}
                className={`tl-dot ${i + 1 < month ? 'past' : ''} ${i + 1 === month ? 'current' : ''}`}
                onClick={() => go(i + 1)}
                title={`${mm.name} · ${mm.step}`}
              />
            ))}
          </div>
          <div className="foot-logos">
            <img src={logoIcise} alt="ICISE" />
            <img src={logoScu} alt="SCU" />
          </div>
          <p className="theme-line">The Convergence Era: AI for Sustainable, Intelligent, and Inclusive Futures</p>
        </footer>
      </div>
    </section>
  )
}
