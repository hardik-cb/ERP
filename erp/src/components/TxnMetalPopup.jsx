import { useState } from 'react'
import { metalRowNetWeight, transactionEffect } from '../calc'
import { LIVE_METAL_RATE } from '../data'
import { createId } from '../id'

const round = (n) => Math.round(Number(n) || 0)
const round4 = (n) => Math.round((Number(n) || 0) * 10000) / 10000

// Metal of a Transaction In/Out: rows of weight x tunch (fine), and/or Bhav katna,
// which settles a typed number of grams at the bhav; the value of those grams moves
// to the cash side (added to what is owed in cash unless it is paid as Cash).
export default function TxnMetalPopup({ direction, initial, onSave, onClose }) {
  const [rows, setRows] = useState(() => initial?.rows ?? [])
  const [katnaOn, setKatnaOn] = useState(initial?.katnaOn ?? false)
  const [katnaWt, setKatnaWt] = useState(initial?.katnaWt ?? '')
  const [rate, setRate] = useState(initial?.rate || LIVE_METAL_RATE)
  const isIn = direction === 'in'

  const addRow = () => setRows((r) => [...r, { id: createId('metalrow'), wt: '', tunch: '' }])
  const updateRow = (id, field, value) => setRows((r) => r.map((row) => (row.id === id ? { ...row, [field]: value } : row)))
  const removeRow = (id) => setRows((r) => r.filter((row) => row.id !== id))

  const fx = transactionEffect({ direction, rows, katnaWt: katnaOn ? katnaWt : 0, rate })

  return (
    <div className="confirm-backdrop" onClick={onClose}>
      <div className="popup txn-metal" onClick={(e) => e.stopPropagation()}>
        <div className="popup-header">METAL · {isIn ? 'RECEIVED' : 'GIVEN'}</div>

        <div className="pkg-table">
          <div className="pkg-table-head">
            <span>Wt</span>
            <span>Tunch</span>
            <span>Nt wt</span>
            <span />
          </div>
          {rows.map((row) => (
            <div className="pkg-row" key={row.id}>
              <input type="number" min="0" value={row.wt} onChange={(e) => updateRow(row.id, 'wt', e.target.value)} autoComplete="off" />
              <input type="number" min="0" value={row.tunch} onChange={(e) => updateRow(row.id, 'tunch', e.target.value)} autoComplete="off" />
              <span>{round(metalRowNetWeight(row))}g</span>
              <button type="button" className="pkg-remove" onClick={() => removeRow(row.id)}>×</button>
            </div>
          ))}
        </div>
        <button type="button" className="pkg-plus" onClick={addRow}>+</button>

        <div className="settlement-line">
          <span>Metal fine</span>
          <span>{round(fx.fine)}g</span>
        </div>

        <button
          type="button"
          className={`toggle-btn ${katnaOn ? 'toggle-btn-active' : ''}`}
          onClick={() => setKatnaOn((v) => !v)}
          title="Settle some grams of the metal at the bhav (rate)"
        >
          Bhav katna
        </button>

        {katnaOn && (
          <>
            <div className="popup-row">
              <span className="chip">Katna wt (g)</span>
              <input className="popup-input" type="number" min="0" value={katnaWt} onChange={(e) => setKatnaWt(e.target.value)} autoComplete="off" />
            </div>
            <div className="popup-row">
              <span className="chip" title="Live rate (placeholder — not from API yet)">LIVE {LIVE_METAL_RATE}</span>
              <input className="popup-input" type="number" min="0" value={rate} onChange={(e) => setRate(e.target.value)} autoComplete="off" />
            </div>
            <div className="popup-note">
              Rs {rate || 0} x {round4(fx.katna / 1000)} = Rs {round(fx.value)}
            </div>
          </>
        )}

        <div className="settlement-total">
          <span>Metal {isIn ? 'settled' : 'given'}</span>
          <span>{round(fx.fine + fx.katna)}g</span>
        </div>
        {fx.value > 0 && (
          <div className="settlement-line">
            <span>{isIn ? 'Cash added to what is owed' : 'Cash deducted from what is owed'}</span>
            <span>Rs {round(fx.value)}</span>
          </div>
        )}

        <div className="popup-actions">
          <button type="button" className="btn-ghost" onClick={onClose}>Cancel</button>
          <button
            type="button"
            className="btn-primary"
            onClick={() => {
              onSave({ rows, katnaOn, katnaWt, rate })
              onClose()
            }}
          >
            SAVE
          </button>
        </div>
      </div>
    </div>
  )
}
