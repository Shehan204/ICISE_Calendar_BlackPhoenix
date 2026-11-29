import { useState } from 'react'
import Modal from './Modal'
import { CATEGORIES, HOLIDAY_TYPES, YEAR } from '../lib/constants'

const empty = (date) => ({
  title: '', category: 'conference', types: ['public'], date, endDate: '',
  time: '', endTime: '', location: '', description: '',
})

export default function EventForm({ initial, defaultDate, onSave, onDelete, onClose }) {
  const [f, setF] = useState(() => ({ ...empty(defaultDate || `${YEAR}-01-01`), ...initial }))
  const [errors, setErrors] = useState({})
  const [confirmDel, setConfirmDel] = useState(false)
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }))
  const toggleType = (t) =>
    setF((s) => ({ ...s, types: s.types?.includes(t) ? s.types.filter((x) => x !== t) : [...(s.types || []), t] }))

  const submit = (e) => {
    e.preventDefault()
    const err = {}
    if (!f.title.trim()) err.title = 'Title is required.'
    if (!f.date) err.date = 'Pick a date.'
    if (f.endDate && f.endDate < f.date) err.endDate = 'End date must be on or after the start date.'
    if (f.category === 'holiday' && !f.types?.length) err.types = 'Choose at least one holiday type.'
    if (f.time && f.endTime && f.endTime < f.time) err.endTime = 'End time is before start time.'
    setErrors(err)
    if (Object.keys(err).length) return
    const clean = { ...f, title: f.title.trim() }
    if (clean.category !== 'holiday') delete clean.types
    if (!clean.endDate || clean.endDate === clean.date) delete clean.endDate
    for (const k of ['time', 'endTime', 'location', 'description']) if (!clean[k]) delete clean[k]
    onSave(clean)
  }

  return (
    <Modal title={initial?.id ? 'Edit entry' : 'Add to calendar'} onClose={onClose}>
      <form className="form" onSubmit={submit} noValidate>
        <label>
          Title
          <input value={f.title} onChange={set('title')} placeholder="e.g. ICISE 2027 paper submission deadline" maxLength={120} />
          {errors.title && <em>{errors.title}</em>}
        </label>

        <label>
          Type
          <select value={f.category} onChange={set('category')}>
            {Object.entries(CATEGORIES).map(([k, v]) => (
              <option key={k} value={k}>{v.label}</option>
            ))}
          </select>
        </label>

        {f.category === 'holiday' && (
          <fieldset className="checks">
            <legend>Holiday type</legend>
            {Object.entries(HOLIDAY_TYPES).map(([k, v]) => (
              <label key={k} className="check">
                <input type="checkbox" checked={f.types?.includes(k) || false} onChange={() => toggleType(k)} />
                <i style={{ background: v.color }} /> {v.label}
              </label>
            ))}
            {errors.types && <em>{errors.types}</em>}
          </fieldset>
        )}

        <div className="row">
          <label>
            Start date
            <input type="date" value={f.date} min={`${YEAR}-01-01`} max={`${YEAR}-12-31`} onChange={set('date')} />
            {errors.date && <em>{errors.date}</em>}
          </label>
          <label>
            <span>End date <small>(optional)</small></span>
            <input type="date" value={f.endDate || ''} min={f.date} max={`${YEAR}-12-31`} onChange={set('endDate')} />
            {errors.endDate && <em>{errors.endDate}</em>}
          </label>
        </div>

        {f.category !== 'holiday' && (
          <div className="row">
            <label>
              <span>Start time <small>(optional)</small></span>
              <input type="time" value={f.time || ''} onChange={set('time')} />
            </label>
            <label>
              End time
              <input type="time" value={f.endTime || ''} onChange={set('endTime')} disabled={!f.time} />
              {errors.endTime && <em>{errors.endTime}</em>}
            </label>
          </div>
        )}

        <label>
          <span>Location <small>(optional)</small></span>
          <input value={f.location || ''} onChange={set('location')} placeholder="e.g. Main Auditorium, SUSL" />
        </label>

        <label>
          <span>Description <small>(optional)</small></span>
          <textarea rows={3} value={f.description || ''} onChange={set('description')} />
        </label>

        <div className="form-actions">
          {initial?.id && onDelete && (
            confirmDel ? (
              <span className="confirm">
                Delete permanently?
                <button type="button" className="btn danger" onClick={() => onDelete(initial.id)}>Yes, delete</button>
                <button type="button" className="btn ghost" onClick={() => setConfirmDel(false)}>No</button>
              </span>
            ) : (
              <button type="button" className="btn danger-ghost" onClick={() => setConfirmDel(true)}>Delete</button>
            )
          )}
          <span className="spacer" />
          <button type="button" className="btn ghost" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn primary">Save</button>
        </div>
      </form>
    </Modal>
  )
}
