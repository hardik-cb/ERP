import { useState } from 'react'
import { paseAmount, groupIN, wt2 } from '../calc'
import RateField from './RateField'

export default function PasePopup({ side, totals, initial, onSave, onClose }) {
  const [rate, setRate] = useState(initial?.rate ?? '')

  const { base, total } = paseAmount({ rate, weightTotal: totals.wt, labourTotal: totals.rs })

  return (
    <div className={`popup popup-${side}`}>
      <div className="popup-header">RUPEE</div>

      <div className="popup-row">
        <span className="chip">Rs {round(totals.rs)}</span>
        <span className="chip">{wt2(totals.wt)}g</span>
      </div>

      <RateField value={rate} onChange={setRate} />

      <div className="popup-note">
        Rs {groupIN(rate) || 0} x {Math.round((Number(totals.wt) || 0) * 1000) / 1000000} = Rs {groupIN(round(base))}
      </div>

      <div className="settlement-line">
        <span>Labour</span>
        <span>Rs{round(totals.rs)}</span>
      </div>

      <div className="settlement-total">
        <span>Total</span>
        <span>{round(total)}</span>
      </div>

      <div className="popup-actions">
        <button type="button" className="btn-ghost" onClick={onClose}>Cancel</button>
        <button
          type="button"
          className="btn-primary"
          onClick={() => {
            onSave({ mode: 'pase', rate: Number(rate), amount: total })
            onClose()
          }}
        >
          SAVE
        </button>
      </div>
    </div>
  )
}

function round(n) {
  return Math.round(Number(n) || 0)
}

