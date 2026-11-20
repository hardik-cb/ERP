import { groupIN, ungroup } from '../calc'
import useLiveBhav from '../useLiveBhav'

// Bhav (Rs per kg) entry used by the Pase, Metal and Transaction popups: the live
// bhav (Silver 99.99 ask) on top, the field you type in, and a button right of
// it that copies the live bhav into the field. Numbers show Indian commas.
export default function RateField({ value, onChange }) {
  const live = useLiveBhav()
  return (
    <>
      <div className="rate-live" title="Live bhav: Silver 99.99 ask, Rs per kg">
        <span className={`rate-live-dot ${live.rate ? (live.status === 'live' ? 'on' : 'slow') : ''}`} />
        LIVE <b>{live.rate ? groupIN(live.rate) : '—'}</b>
        <small>{live.rate ? (live.status === 'live' ? 'Silver 99.99' : 'Silver 99.99 · delayed') : 'connecting…'}</small>
      </div>
      <div className="popup-row">
        <input
          className="popup-input"
          type="text"
          inputMode="decimal"
          placeholder="Bhav (Rs/kg)"
          value={groupIN(value)}
          onChange={(e) => onChange(ungroup(e.target.value))}
          autoComplete="off"
        />
        <button
          type="button"
          className="rate-copy"
          disabled={!live.rate}
          onClick={() => onChange(String(live.rate))}
          title="Copy the live bhav into the field"
        >
          Use live
        </button>
      </div>
    </>
  )
}
