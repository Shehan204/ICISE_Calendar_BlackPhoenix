import { useState } from 'react'
import Modal from './Modal'
import { login } from '../lib/auth'

export function LoginModal({ onSuccess, onClose }) {
  const [pw, setPw] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    try {
      await login(pw)
      onSuccess()
    } catch (er) {
      setErr(er.message)
      setBusy(false)
    }
  }
  return (
    <Modal title="Admin sign-in" onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <label>
          Password
          <input type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="current-password" />
          {err && <em>{err}</em>}
        </label>
        <div className="form-actions">
          <span className="spacer" />
          <button type="button" className="btn ghost" onClick={onClose}>Cancel</button>
          <button className="btn primary" disabled={busy || !pw}>Sign in</button>
        </div>
      </form>
    </Modal>
  )
}
