import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { addNote, deleteNote, listNotes, updateNote } from '../api'
import { askConfirm } from './ConfirmHost'
import PageHeader from './PageHeader'
import { printNotes } from '../printer'
import { fmtClock, fmtDMY } from '../txn'
import { IconPlus, IconPrint } from './Icons'
import { applyMultiply, findMultiply } from '../noteMath'

// Memory: the shop's notes. "+ Add" (top) opens a popup to write a note and
// Save; each note shows when it was last updated and has Edit (same popup),
// Print (that note on the receipt printer) and Delete (with a warning).
export default function Memory({ onBack, onItems, onLiveBhav, onSettings }) {
  const [notes, setNotes] = useState(null)
  const [editing, setEditing] = useState(null) // null | { id?, text } — the popup
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [printState, setPrintState] = useState(null) // { id, state: 'finding'|'printing'|'done'|error text }

  const load = () =>
    listNotes()
      .then(setNotes)
      .catch((e) => setError(e.message))
  useEffect(() => {
    load()
  }, [])

  const open = (note) => {
    setError('')
    setEditing(note ? { id: note.id, text: note.text } : { text: '' })
  }

  const save = async () => {
    if (!editing.text.trim()) return setError('Write something first.')
    setError('')
    setSaving(true)
    try {
      if (editing.id) await updateNote(editing.id, editing.text)
      else await addNote(editing.text)
      setEditing(null)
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

  const print = async (note) => {
    setPrintState({ id: note.id, state: 'printing' })
    try {
      await printNotes([note], (state) => setPrintState({ id: note.id, state }))
      setPrintState({ id: note.id, state: 'done' })
      setTimeout(() => setPrintState((s) => (s?.state === 'done' ? null : s)), 3000)
    } catch (e) {
      setPrintState({ id: note.id, state: e.message || 'Could not print' })
    }
  }
  const busy = printState && (printState.state === 'finding' || printState.state === 'printing')
  const ps = printState?.state

  return (
    <div className="page">
      <PageHeader title="Memory" onBack={onBack}>
        <button type="button" className="btn btn-dark btn-pill" onClick={() => open(null)}>
          <IconPlus size={16} /> Add
        </button>
      </PageHeader>

      <div className="page-body">
        {(onItems || onLiveBhav || onSettings) && (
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
            {onSettings && (
              <button type="button" className="chip-btn" onClick={onSettings}>
                Settings
              </button>
            )}
          </div>
        )}
        {ps && (
          <p className={`status-line ${['finding', 'printing', 'done'].includes(ps) ? '' : 'status-bad'}`}>
            {ps === 'finding' ? 'Finding printer…' : ps === 'printing' ? 'Printing…' : ps === 'done' ? 'Printed.' : ps}
          </p>
        )}
        {error && !editing && <p className="form-error">{error}</p>}

        {notes === null ? (
          <p className="empty">Loading…</p>
        ) : notes.length === 0 ? (
          <p className="empty">No notes yet. Tap + Add to write one.</p>
        ) : (
          notes.map((n) => (
            <article className="card memo-card" key={n.id}>
              <div className="memo-date">
                {fmtDMY(n.updatedAt)} · {fmtClock(n.updatedAt)}
              </div>
              <div className="memo-text">{n.text}</div>
              <div className="memo-actions">
                <button type="button" className="btn btn-ghost memo-act" onClick={() => open(n)}>
                  Edit
                </button>
                <button type="button" className="btn btn-ghost memo-act" onClick={() => print(n)} disabled={busy}>
                  <IconPrint size={15} /> {busy && printState.id === n.id ? '…' : 'Print'}
                </button>
                <button type="button" className="btn btn-danger-soft memo-act" onClick={() => remove(n)}>
                  Delete
                </button>
              </div>
            </article>
          ))
        )}
      </div>

      {editing && (
        <div className="confirm-backdrop" onClick={() => !saving && setEditing(null)}>
          <div className="confirm-card memo-popup" role="dialog" aria-label={editing.id ? 'Edit note' : 'New note'} onClick={(e) => e.stopPropagation()}>
            <div className="confirm-title">{editing.id ? 'Edit note' : 'New note'}</div>
            <label htmlFor="memo-text" className="sr-only">
              Note
            </label>
            <NoteBox value={editing.text} onChange={(text) => setEditing((x) => ({ ...x, text }))} />
            {error && <p className="form-error">{error}</p>}
            <div className="confirm-actions">
              <button type="button" className="btn-ghost" onClick={() => setEditing(null)} disabled={saving}>
                Cancel
              </button>
              <button type="button" className="btn-primary" onClick={save} disabled={saving}>
                {saving ? 'Saving…' : 'Save'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

// The note textarea. When the caret is on a "<number>*<number>" (without "="
// yet) the expression is highlighted and a "Multiply" tooltip appears above
// it; clicking it writes "12,000 * 3 = 36,000" and moves to a new line.
// The highlight is drawn by a mirror div behind the (transparent) textarea.
function NoteBox({ value, onChange }) {
  const boxRef = useRef(null)
  const mirrorRef = useRef(null)
  const markRef = useRef(null)
  const [caret, setCaret] = useState(null)
  const [tip, setTip] = useState(null) // { top, left }
  const hit = findMultiply(value, caret)

  const track = (e) => setCaret(e.target.selectionEnd === e.target.selectionStart ? e.target.selectionStart : null)

  useLayoutEffect(() => {
    const box = boxRef.current
    const mirror = mirrorRef.current
    if (mirror && box) mirror.scrollTop = box.scrollTop
    if (!hit || !markRef.current || !box) return setTip(null)
    const m = markRef.current
    const top = m.offsetTop - box.scrollTop
    const left = Math.min(Math.max(m.offsetLeft + m.offsetWidth / 2, 50), box.clientWidth - 50)
    setTip(top < -10 || top > box.clientHeight ? null : { top, left })
  }, [value, caret, hit?.start, hit?.end])

  const multiply = () => {
    const next = applyMultiply(value, hit)
    onChange(next.text)
    setCaret(next.caret)
    requestAnimationFrame(() => {
      const box = boxRef.current
      if (!box) return
      box.focus()
      box.setSelectionRange(next.caret, next.caret)
    })
  }

  return (
    <div className="memo-field">
      <div ref={mirrorRef} className="memo-box memo-mirror" aria-hidden="true">
        {hit ? (
          <>
            {value.slice(0, hit.start)}
            <mark ref={markRef}>{value.slice(hit.start, hit.end)}</mark>
            {value.slice(hit.end)}
          </>
        ) : (
          value
        )}
        {'\n'}
      </div>
      <textarea
        ref={boxRef}
        id="memo-text"
        className="memo-box memo-input"
        placeholder="Write a note… (Hindi works too)"
        value={value}
        rows={6}
        autoFocus
        onChange={(e) => {
          onChange(e.target.value)
          track(e)
        }}
        onSelect={track}
        onKeyUp={track}
        onClick={track}
        onScroll={(e) => {
          if (mirrorRef.current) mirrorRef.current.scrollTop = e.target.scrollTop
          track(e)
        }}
      />
      {hit && tip && (
        <button
          type="button"
          className="memo-tip"
          style={{ top: tip.top, left: tip.left }}
          onMouseDown={(e) => e.preventDefault()}
          onClick={multiply}
          title={hit.label}
        >
          Multiply <span className="memo-tip-sum">= {hit.label.split(' = ')[1]}</span>
        </button>
      )}
    </div>
  )
}
