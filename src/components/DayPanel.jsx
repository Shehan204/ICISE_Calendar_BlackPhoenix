import Modal from './Modal'
import { CATEGORIES, HOLIDAY_TYPES, colorOf } from '../lib/constants'
import { prettyDate } from '../lib/dates'

export default function DayPanel({ date, items, isAdmin, onAdd, onEdit, onClose }) {
  return (
    <Modal title={prettyDate(date)} onClose={onClose} side>
      <div className="day-list">
        {items.length === 0 && <p className="muted">Nothing scheduled.</p>}
        {items.map((e) => (
          <article key={e.id} className="day-item" style={{ '--c': colorOf(e) }}>
            <div className="day-item-head">
              <span className="tag">
                {e.category === 'holiday'
                  ? (e.types || []).map((t) => HOLIDAY_TYPES[t]?.label).join(' · ')
                  : CATEGORIES[e.category]?.label}
              </span>
              {isAdmin && (
                <button className="btn tiny ghost" onClick={() => onEdit(e)}>Edit</button>
              )}
            </div>
            <h4>{e.title}</h4>
            {(e.time || e.endDate) && (
              <p className="meta">
                {e.time && <>🕑 {e.time}{e.endTime ? `–${e.endTime}` : ''} </>}
                {e.endDate && <>📅 until {prettyDate(e.endDate)}</>}
              </p>
            )}
            {e.location && <p className="meta">📍 {e.location}</p>}
            {e.description && <p className="desc">{e.description}</p>}
          </article>
        ))}
      </div>
      {isAdmin && (
        <div className="form-actions">
          <span className="spacer" />
          <button className="btn primary" onClick={onAdd}>+ Add on this day</button>
        </div>
      )}
    </Modal>
  )
}
