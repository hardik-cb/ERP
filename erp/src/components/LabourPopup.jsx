import { useState } from 'react'
import { labourRowCharge } from '../calc'
import { createId } from '../id'

const newRow = () => ({ id: createId('labour'), mode: 'weight', rate: '', qty: '', ratePerKg: '' })
const round = (n) => Math.round(Number(n) || 0)

// Several labour charges per item, each per kg (on net weight) or per piece.
// "+" adds a row, like packaging. netWt: the item's net weight, for the amounts.
export default function LabourPopup({ side, initial, netWt, onSave, onClose }) {
  const [rows, setRows] = useState(() => (initial && initial.length ? initial : [newRow()]))

  const update = (id, field, value) => setRows((r) => r.map((row) => (row.id === id ? { ...row, [field]: value } : row)))
  const toggleMode = (id) =>
    setRows((r) => r.map((row) => (row.id === id ? { ...row, mode: row.mode === 'piece' ? 'weight' : 'piece' } : row)))
  const removeRow = (id) => setRows((r) => r.filter((row) => row.id !== id))

  const total = rows.reduce((sum, row) => sum + labourRowCharge(row, netWt), 0)

  return (
    <div className={`popup popup-${side}`}>
      <div className="popup-header">LABOUR CHARGE</div>

      <div className="pkg-table">
        <div className="labour-row labour-head">
          <span>Rs</span>
          <span>Per</span>
          <span>pc</span>
          <span>Amt</span>
          <span />
        </div>
        {rows.map((row) => (
          <div className="labour-row" key={row.id}>
            {row.mode === 'piece' ? (
              <input type="number" min="0" placeholder="Rs/pc" value={row.rate} onChange={(e) => update(row.id, 'rate', e.target.value)} autoComplete="off" />
            ) : (
              <input type="number" min="0" placeholder="Rs/kg" value={row.ratePerKg} onChange={(e) => update(row.id, 'ratePerKg', e.target.value)} autoComplete="off" />
            )}
            <button type="button" className="labour-mode" onClick={() => toggleMode(row.id)} title="Switch per kg / per piece">
              {row.mode === 'piece' ? 'pc' : 'kg'}
            </button>
            {row.mode === 'piece' ? (
              <input type="number" min="0" placeholder="pc" value={row.qty} onChange={(e) => update(row.id, 'qty', e.target.value)} autoComplete="off" />
            ) : (
              <span className="labour-na">—</span>
            )}
            <span>Rs{round(labourRowCharge(row, netWt))}</span>
            <button type="button" className="pkg-remove" onClick={() => removeRow(row.id)}>×</button>
          </div>
        ))}
      </div>

      <button type="button" className="pkg-plus" onClick={() => setRows((r) => [...r, newRow()])}>+</button>

      <div className="popup-note">Total labour: Rs {round(total)}</div>

      <div className="popup-actions">
        <button type="button" className="btn-ghost" onClick={onClose}>Cancel</button>
        <button
          type="button"
          className="btn-primary"
          onClick={() => {
            // Rows without a rate are dropped.
            onSave(rows.filter((r) => Number(r.mode === 'piece' ? r.rate : r.ratePerKg) > 0))
            onClose()
          }}
        >
          SAVE
        </button>
      </div>
    </div>
  )
}
