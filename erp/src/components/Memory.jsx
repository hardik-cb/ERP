import { useEffect, useState } from 'react'
import { addNote, deleteNote, listNotes } from '../api'
import { askConfirm } from './ConfirmHost'
import PageHeader from './PageHeader'
import { printNotes } from '../printer'
import { fmtClock, fmtDMY } from '../txn'
import { IconPrint } from './Icons'

// Memory: the shop's notes. Write in the box and Add; each note can be deleted
// (with a warning); Print sends all notes to the receipt printer.
export default function Memory({ onBack, onItems, onLiveBhav }) {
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
    <div className="page">
      <PageHeader title="Memory" onBack={onBack}>
        <button
          type="button"
          className="icon-btn"
          onClick={print}
          disabled={printing || !notes?.length}
          aria-label="Print all notes"
          title={printState === 'finding' ? 'Finding printer…' : printState === 'printing' ? 'Printing…' : 'Print all notes on the receipt printer'}
        >
          <IconPrint size={19} />
        </button>
      </PageHeader>

      <div className="page-body">
        {(onItems || onLiveBhav) && (
          <div className="chip-row">
            <button type="button" className="chip-btn chip-on" aria-pressed="true">
              Notes
            </button>
            {onItems && (
              <button type="button" className="chip-btn" onClick={onItems}>
                Items
              </button>
            )}
            {onLiveBhav && (
              <button type="button" className="chip-btn" onClick={onLiveBhav}>
                Live bhav
              </button>
            )}
          </div>
        )}
        {printState && (
          <p className={`status-line ${['finding', 'printing', 'done'].includes(printState) ? '' : 'status-bad'}`}>
            {printState === 'finding' ? 'Finding printer…' : printState === 'printing' ? 'Printing…' : printState === 'done' ? 'Printed.' : printState}
          </p>
        )}

        <div className="card memo-new">
          <label htmlFor="memo-text" className="sr-only">
            New note
          </label>
          <textarea id="memo-text" className="memo-box" placeholder="Write a note… (Hindi works too)" value={text} rows={3} onChange={(e) => setText(e.target.value)} />
          <div className="memo-new-actions">
            <button type="button" className="btn btn-dark" onClick={add} disabled={saving}>
              {saving ? 'Adding…' : 'Add note'}
            </button>
          </div>
        </div>
        {error && <p className="form-error">{error}</p>}

        {notes === null ? (
          <p className="empty">Loading…</p>
        ) : notes.length === 0 ? (
          <p className="empty">No notes yet. Write one above and tap Add note.</p>
        ) : (
          notes.map((n) => (
            <article className="card memo-card" key={n.id}>
              <div className="memo-date">
                {fmtDMY(n.createdAt)} · {fmtClock(n.createdAt)}
              </div>
              <div className="memo-text">{n.text}</div>
              <div className="memo-actions">
                <button type="button" className="link-btn link-danger" onClick={() => remove(n)}>
                  Delete
                </button>
              </div>
            </article>
          ))
        )}
      </div>
    </div>
  )
}
