import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Cover from './components/Cover'
import MonthPage from './components/MonthPage'
import Glance from './components/Glance'
import EventForm from './components/EventForm'
import DayPanel from './components/DayPanel'
import { LoginModal } from './components/AdminModals'
import { MONTHS, YEAR } from './lib/constants'
import { indexByDate } from './lib/dates'
import { useCalendarStore, validateImport } from './lib/store'
import { getConfig, logout as apiLogout, publish as apiPublish } from './lib/auth'
import { exportICS, exportJSON } from './lib/exporters'
import logoIcise from './assets/logo-icise.svg'

// pages: 0 = cover, 1..12 = months, 13 = year at a glance
const LAST = 13
const pageFromHash = () => {
  const h = window.location.hash.replace('#', '')
  if (h === 'glance') return LAST
  const i = MONTHS.findIndex((m) => m.name.toLowerCase() === h)
  return i >= 0 ? i + 1 : 0
}
const hashFor = (p) => (p === 0 ? 'cover' : p === LAST ? 'glance' : MONTHS[p - 1].name.toLowerCase())

export default function App() {
  const [toast, setToast] = useState('')
  const [isAdmin, setIsAdmin] = useState(false)
  const [adminAvailable, setAdminAvailable] = useState(false) // true only on the host computer's admin port
  const [pub, setPub] = useState(null) // { unpublished, publishedAt } — admin only
  const [publishing, setPublishing] = useState(false)
  const onAuthLost = useCallback(() => setIsAdmin(false), [])
  const refreshConfig = useCallback(
    () =>
      getConfig().then((c) => {
        setAdminAvailable(!!c.adminAvailable)
        setIsAdmin(!!c.loggedIn)
        setPub(c.publish || null)
      }),
    [],
  )
  const store = useCalendarStore({ onError: setToast, onAuthLost, onSaved: refreshConfig })
  const byDate = useMemo(() => indexByDate(store.events), [store.events])
  const [page, setPage] = useState(pageFromHash)
  const [dir, setDir] = useState(1)
  const [modal, setModal] = useState(null) // {kind, ...}
  const [menuOpen, setMenuOpen] = useState(false)
  const fileRef = useRef(null)

  useEffect(() => {
    refreshConfig()
  }, [refreshConfig])

  const doPublish = async () => {
    setMenuOpen(false)
    setPublishing(true)
    try {
      const r = await apiPublish()
      setToast(r.committed ? 'Published. The Vercel site updates in about a minute.' : 'Already up to date; pushed to GitHub.')
    } catch (err) {
      if (err.status === 401) onAuthLost()
      setToast(err.message)
    } finally {
      setPublishing(false)
      refreshConfig()
    }
  }

  const go = useCallback((p) => {
    setPage((cur) => {
      setDir(p >= cur ? 1 : -1)
      return Math.max(0, Math.min(LAST, p))
    })
  }, [])

  useEffect(() => {
    window.history.replaceState(null, '', `#${hashFor(page)}`)
  }, [page])
  useEffect(() => {
    const onHash = () => setPage(pageFromHash())
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  // Keyboard navigation
  useEffect(() => {
    const onKey = (e) => {
      if (modal || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return
      if (e.key === 'ArrowRight') go(page + 1)
      if (e.key === 'ArrowLeft') go(page - 1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [page, modal, go])

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(''), Math.min(10000, 2600 + toast.length * 35))
    return () => clearTimeout(t)
  }, [toast])

  const close = () => setModal(null)
  const login = () => {
    setIsAdmin(true)
    refreshConfig()
    close()
    setToast('Signed in as admin.')
  }
  const logout = async () => {
    await apiLogout()
    setIsAdmin(false)
    setMenuOpen(false)
    setToast('Signed out.')
  }

  const onImport = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      const next = validateImport(JSON.parse(await file.text()))
      if (await store.replaceAll(next)) setToast(`Imported ${next.events.length} entries.`)
    } catch (err) {
      setToast(`Import failed: ${err.message}`)
    }
  }

  const saveEvent = async (ev) => {
    close()
    if (await (ev.id ? store.updateEvent(ev) : store.addEvent(ev))) setToast(ev.id ? 'Entry updated.' : 'Entry added.')
  }
  const deleteEvent = async (id) => {
    close()
    if (await store.deleteEvent(id)) setToast('Entry deleted.')
  }

  const currentMonth = page >= 1 && page <= 12 ? page : 1
  const defaultDate = `${YEAR}-${String(currentMonth).padStart(2, '0')}-01`

  return (
    <div className={`app ${isAdmin ? 'admin' : ''}`}>
      <header className="topbar">
        <button className="brand" onClick={() => go(0)} aria-label="Go to cover">
          <img src={logoIcise} alt="" />
          <span>Research Calendar {YEAR}</span>
          <span className="credit">ByBlackPhoenix</span>
        </button>

        <nav className="nav" aria-label="Pages">
          <button className="icon-btn" onClick={() => go(page - 1)} disabled={page === 0} aria-label="Previous page">‹</button>
          <select value={page} onChange={(e) => go(Number(e.target.value))} aria-label="Jump to page">
            <option value={0}>Cover</option>
            {MONTHS.map((m) => (
              <option key={m.month} value={m.month}>{m.name} · {m.step}</option>
            ))}
            <option value={LAST}>Year at a glance</option>
          </select>
          <button className="icon-btn" onClick={() => go(page + 1)} disabled={page === LAST} aria-label="Next page">›</button>
          <button className={`tab ${page === LAST ? 'on' : ''}`} onClick={() => go(LAST)}>At a glance</button>
        </nav>

        <div className="actions">
          {isAdmin && (
            <button className="btn primary" onClick={() => setModal({ kind: 'form', date: defaultDate })}>
              + Add event / holiday
            </button>
          )}
          {adminAvailable && <div className="menu-wrap">
            <button className={`btn ${isAdmin ? 'admin-on' : 'ghost'}`} onClick={() => (isAdmin ? setMenuOpen((o) => !o) : setModal({ kind: 'login' }))}>
              {isAdmin ? 'Admin ▾' : 'Admin'}
            </button>
            {menuOpen && isAdmin && (
              <div className="menu" onMouseLeave={() => setMenuOpen(false)}>
                <button onClick={doPublish} disabled={publishing}>Publish to live site (Vercel)</button>
                <button onClick={() => { setMenuOpen(false); exportJSON(store) }}>Export data (.json)</button>
                <button onClick={() => { setMenuOpen(false); fileRef.current?.click() }}>Import data (.json)</button>
                <button onClick={() => { setMenuOpen(false); exportICS(store.events) }}>Export to calendar app (.ics)</button>
                <button onClick={() => { setMenuOpen(false); setModal({ kind: 'reset' }) }} className="danger-text">Restore printed calendar (deletes entries)</button>
                <button onClick={logout}>Sign out</button>
              </div>
            )}
          </div>}
          {!isAdmin && (
            <button className="btn ghost" onClick={() => exportICS(store.events)} title="Download all dates for Google/Outlook/Apple Calendar">
              ⤓ .ics
            </button>
          )}
          <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={onImport} />
        </div>
      </header>

      {isAdmin && (
        <div className={`admin-strip ${pub?.unpublished ? 'pending' : ''}`}>
          <span>
            Admin (this computer only): click any date to add, edit or delete.{' '}
            {pub?.unpublished
              ? <strong>Unpublished changes: the live site doesn't show them yet.</strong>
              : <>Live site is up to date{pub?.publishedAt ? ` (published ${new Date(pub.publishedAt).toLocaleString()})` : ''}.</>}
          </span>
          {pub?.unpublished && (
            <button className="btn primary tiny" onClick={doPublish} disabled={publishing}>
              {publishing ? 'Publishing…' : 'Publish'}
            </button>
          )}
        </div>
      )}
      {store.status === 'error' && <div className="admin-strip error-strip">Couldn't load the calendar data. Retrying every minute.</div>}

      <main className="stage">
        <div className={`page-anim ${dir > 0 ? 'fwd' : 'back'}`} key={page}>
          {page === 0 && <Cover go={go} />}
          {page >= 1 && page <= 12 && (
            <MonthPage
              month={page}
              byDate={byDate}
              notes={store.notes}
              setNote={store.setNote}
              isAdmin={isAdmin}
              go={go}
              onDayClick={(date) => setModal({ kind: 'day', date })}
            />
          )}
          {page === LAST && <Glance byDate={byDate} go={go} />}
        </div>
      </main>

      {modal?.kind === 'login' && <LoginModal onSuccess={login} onClose={close} />}
      {modal?.kind === 'day' && (
        <DayPanel
          date={modal.date}
          items={byDate[modal.date] || []}
          isAdmin={isAdmin}
          onClose={close}
          onAdd={() => setModal({ kind: 'form', date: modal.date })}
          onEdit={(ev) => setModal({ kind: 'form', event: ev })}
        />
      )}
      {modal?.kind === 'form' && (
        <EventForm
          initial={modal.event}
          defaultDate={modal.date}
          onSave={saveEvent}
          onDelete={deleteEvent}
          onClose={close}
        />
      )}
      {modal?.kind === 'reset' && (
        <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && close()}>
          <div className="modal" role="alertdialog" aria-label="Reset calendar">
            <header className="modal-head"><h3>Restore printed calendar?</h3></header>
            <p>This deletes every added event and note and restores the 25 holidays from the printed calendar. Export a backup first if you might need them. This cannot be undone.</p>
            <div className="form-actions">
              <span className="spacer" />
              <button className="btn ghost" onClick={close}>Cancel</button>
              <button className="btn danger" onClick={async () => { close(); if (await store.reset()) setToast('Calendar restored.') }}>Restore</button>
            </div>
          </div>
        </div>
      )}

      <footer className="site-credit">ICISE Research Calendar {YEAR} · web edition <strong>ByBlackPhoenix</strong></footer>

      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  )
}
