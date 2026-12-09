import { useEffect, useState } from 'react'
import { leave, useChanged, useLeaveGuard } from '../leaveGuard'
import PageHeader from './PageHeader'
import AddItemSearch from './AddItemSearch'
import { addStockAdjustment, getStockMap } from '../api'
import { IconClose } from './Icons'
import { stockGrams } from './Stock'

const REASONS = {
  in: ['Opening stock', 'Counted more', 'Returned', 'Other'],
  out: ['Damaged', 'Melted', 'Counted less', 'Sample / gift', 'Other'],
}

// Manual stock change for one item: add (opening stock, recount...) or remove
// (damaged, melted...), always with a reason. `name` preselects the item.
export default function StockAdjust({ name: initialName, onBack, onDone }) {
  const [name, setName] = useState(initialName || '')
  const [direction, setDirection] = useState('in')
  const [wt, setWt] = useState('')
  const [reason, setReason] = useState('Opening stock')
  const [note, setNote] = useState('')
  const [stockMap, setStockMap] = useState({})
  const [saving, setSaving] = useState(false)
  // Unsaved changes: back asks before leaving (leaveGuard.js).
  useLeaveGuard(useChanged(true, { name: initialName ? null : name, direction, wt, reason, note }))
  const [error, setError] = useState('')

  useEffect(() => {
    getStockMap().then(setStockMap).catch(() => {})
  }, [])

  const now = stockMap[name.trim().toLowerCase()] || 0
  const change = (direction === 'out' ? -1 : 1) * (Number(wt) || 0)

  const pickDirection = (d) => {
    setDirection(d)
    setReason(REASONS[d][0])
  }

  const save = async () => {
    setSaving(true)
    setError('')
    try {
      await addStockAdjustment({ name, direction, wt, reason, note })
      onDone(name.trim())
    } catch (e) {
      setSaving(false)
      setError(e.message)
    }
  }

  return (
    <div className="page">
      <PageHeader title="Adjust stock" onBack={() => leave(onBack)} />
      <div className="page-body formpage">
        <section className="card sale-card-section stock-adjust-item">
          <span className="card-label">Item</span>
          {name ? (
            <div className="stock-picked">
              <b>{name}</b>
              {!initialName && (
                <button type="button" className="icon-btn icon-btn-plain" aria-label="Change item" onClick={() => setName('')}>
                  <IconClose size={18} />
                </button>
              )}
            </div>
          ) : (
            <AddItemSearch onAdd={(item) => setName(item.name)} />
          )}
          {name && <span className="muted">In stock now {stockGrams(now)}</span>}
        </section>

        <section className="card sale-card-section">
          <div className="segmented" role="group" aria-label="Add or remove">
            {[
              ['in', 'Add to stock'],
              ['out', 'Remove from stock'],
            ].map(([d, label]) => (
              <button type="button" key={d} className={direction === d ? 'seg-on' : ''} aria-pressed={direction === d} onClick={() => pickDirection(d)}>
                {label}
              </button>
            ))}
          </div>
          <label className="form-field">
            <span>Net weight g</span>
            <input type="number" inputMode="decimal" autoComplete="off" value={wt} onChange={(e) => setWt(e.target.value)} placeholder="0" />
          </label>
          <div className="form-field">
            <span>Reason</span>
            <div className="chip-row">
              {REASONS[direction].map((r) => (
                <button type="button" key={r} className={`chip-btn ${reason === r ? 'chip-on' : ''}`} aria-pressed={reason === r} onClick={() => setReason(r)}>
                  {r}
                </button>
              ))}
            </div>
          </div>
          <label className="form-field">
            <span>Note</span>
            <input autoComplete="off" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional, e.g. sent for melting" />
          </label>
          {name && (
            <div className="stock-after">
              <span>Stock after</span>
              <b>{stockGrams(now + change)}</b>
            </div>
          )}
          {error && <p className="form-error">{error}</p>}
        </section>
      </div>
      <div className="form-footer">
        <button type="button" className="btn btn-dark btn-lg btn-grow" onClick={save} disabled={saving}>
          {saving ? 'Saving…' : 'Save adjustment'}
        </button>
      </div>
    </div>
  )
}
