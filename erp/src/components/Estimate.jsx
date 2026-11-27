import { useEffect, useState } from 'react'
import { getBill } from '../api'
import EstimateSheet, { fmtDate } from './EstimateSheet'
import PageHeader from './PageHeader'
import { printReceipt } from '../printer'

const DownloadIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 3v12M7 10l5 5 5-5M4 21h16" />
  </svg>
)
const PrintIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M6 9V3h12v6" />
    <rect x="3" y="9" width="18" height="9" rx="2" />
    <path d="M7 14h10v7H7z" />
  </svg>
)

export default function Estimate({ billNo, onBack }) {
  const [bill, setBill] = useState(null)
  const [error, setError] = useState('')
  const [printState, setPrintState] = useState('') // '' | 'finding' | 'printing' | 'done' | error text

  useEffect(() => {
    getBill(billNo)
      .then(setBill)
      .catch((e) => setError(e.message))
  }, [billNo])

  // The browser's "Save as PDF" names the file after the page title.
  const save = () => {
    const prev = document.title
    document.title = `${bill.partyName}-${fmtDate(bill.billTs)}`
    window.print()
    document.title = prev
  }

  // Straight to the shop's receipt printer (80 mm, ESC/POS).
  const print = async () => {
    setPrintState('printing')
    try {
      await printReceipt(bill, setPrintState)
      setPrintState('done')
      setTimeout(() => setPrintState((s) => (s === 'done' ? '' : s)), 3000)
    } catch (e) {
      setPrintState(e.message || 'Could not print')
    }
  }

  if (error) return <div className="est-state">{error}</div>
  if (!bill) return <div className="est-state">Loading…</div>

  return (
    <div className="est-page">
      <div className="est-toolbar">
        <PageHeader title={`Estimate · Sale #${bill.billNo}`} onBack={onBack} />
        <button type="button" className="btn-ghost est-btn" onClick={save} title="Download as PDF">
          <DownloadIcon /> Download
        </button>
        <button
          type="button"
          className="btn-primary est-btn"
          onClick={print}
          disabled={printState === 'printing' || printState === 'finding'}
          title="Print on the shop's receipt printer"
        >
          <PrintIcon />{' '}
          {printState === 'finding' ? 'Finding printer…' : printState === 'printing' ? 'Printing…' : printState === 'done' ? 'Printed' : 'Print'}
        </button>
      </div>
      {printState && !['finding', 'printing', 'done'].includes(printState) && <div className="est-print-error">{printState}</div>}

      <div className="est-sheet">
        <EstimateSheet bill={bill} />
      </div>
    </div>
  )
}
