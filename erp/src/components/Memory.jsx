import { useEffect, useState } from 'react'
import { addNote, deleteNote, listNotes } from '../api'
import { askConfirm } from './ConfirmHost'
import PageHeader from './PageHeader'
import { printNotes } from '../printer'
import { fmtClock, fmtDMY } from '../txn'

const PrintIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M6 9V3h12v6" />
    <rect x="3" y="9" width="18" height="9" rx="2" />
    <path d="M7 14h10v7H7z" />
  </svg>
)

// Memory: the shop's notes. Write in the box and Add; each note can be deleted
// (with a warning); Print sends all notes to the receipt printer.
export default function Memory({ onBack }) {
  const [notes, setNotes] = useState(null)
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [printState, setPrintState] = useState('') // '' | 'finding' | 'printing' | 'done' | error text

  const load = () =>
    listNotes()
      .then(setNotes)
      .catch((e) => setError(e.message))
  useEffect(() => {
    load()
  }, [])

  const add = async () => {
    if (!text.trim()) return setError('Write something first.')
    setError('')
    setSaving(true)
    try {
      await addNote(text)
      setText('')
      await load()
    } catch (e) {
      setError(e.message)
    } finally {
      setSaving(false)
    }
  }

  const remove = async (note) => {
    const ok = await askConfirm({
      title: 'Delete note?',
      message: `${note.text.length > 120 ? `${note.text.slice(0, 120)}…` : note.text}\n\nWarning: it will be removed from Memory. This cannot be undone.`,
    })
    if (!ok) return
    try {
      await deleteNote(note.id)
      await load()
    } catch (e) {
      setError(e.message)
    }
  }

  const print = async () => {
    setPrintState('printing')
    try {
      await printNotes(notes, setPrintState)
      setPrintState('done')
      setTimeout(() => setPrintState((s) => (s === 'done' ? '' : s)), 3000)
    } catch (e) {
      setPrintState(e.message || 'Could not print')
    }
  }
  const printing = printState === 'finding' || printState === 'printing'

  return (
    <div className="salelist">
      <div className="est-toolbar">
        <PageHeader title="Memory" onBack={onBack} />
        <button
          type="button"
          className="btn-primary est-btn"
          onClick={print}
          disabled={printing || !notes?.length}
          title="Print all notes on the shop's receipt printer"
        >
          <PrintIcon /> {printState === 'finding' ? 'Finding printer…' : printState === 'printing' ? 'Printing…' : printState === 'done' ? 'Printed' : 'Print'}
        </button>
      </div>
      {printState && !['finding', 'printing', 'done'].includes(printState) && <div className="est-print-error">{printState}</div>}

      <div className="formpage">
        <div className="memo-new">
          <textarea
            className="memo-box"
            placeholder="Write a note…"
            value={text}
            rows={3}
            onChange={(e) => setText(e.target.value)}
          />
          <button type="button" className="btn-primary btn-save" onClick={add} disabled={saving}>
            {saving ? 'ADDING…' : 'ADD'}
          </button>
        </div>
        {error && <p className="form-error">{error}</p>}

        {notes === null ? (
          <p className="salelist-empty">Loading…</p>
        ) : notes.length === 0 ? (
          <p className="salelist-empty">No notes yet. Write one above and tap Add.</p>
        ) : (
          notes.map((n) => (
            <div className="memo-card" key={n.id}>
              <div className="memo-date">
                {fmtDMY(n.createdAt)} · {fmtClock(n.createdAt)}
              </div>
              <div className="memo-text">{n.text}</div>
              <div className="memo-actions">
                <button type="button" className="btn-danger memo-delete" onClick={() => remove(n)}>
                  Delete
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  )
}
