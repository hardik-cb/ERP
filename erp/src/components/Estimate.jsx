import { useEffect, useState } from 'react'
import { getBill } from '../api'
import EstimateSheet, { fmtDate } from './EstimateSheet'
import PageHeader from './PageHeader'
import { printReceipt } from '../printer'
import PrinterStatus from './PrinterStatus'
import { IconDownload, IconPrint } from './Icons'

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

  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  const d = new Date(bill.billTs)
  const when = `${d.getDate()} ${MONTHS[d.getMonth()]}, ${d.getHours() % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')} ${d.getHours() >= 12 ? 'PM' : 'AM'}`
  const busy = printState === 'printing' || printState === 'finding'

  return (
    <div className="est-page page">
      <div className="est-toolbar">
        <PageHeader title={`${bill.kind === 'purchase' ? 'Purchase' : bill.retail ? 'Retail sale' : 'Sale'} #${bill.billNo}`} subtitle={`${bill.partyName} · ${when}`} onBack={onBack} />
      </div>

      <div className="est-sheet">
        <EstimateSheet bill={bill} />
      </div>

      <div className="print-footer est-toolbar">
        <PrinterStatus printState={printState} />
        <div className="print-footer-buttons">
          <button type="button" className="btn btn-ghost btn-lg btn-square" onClick={save} aria-label="Download as PDF" title="Download as PDF">
            <IconDownload size={20} />
          </button>
          <button type="button" className="btn btn-dark btn-lg btn-grow" onClick={print} disabled={busy} title="Print on the shop's receipt printer">
            <IconPrint size={18} />
            {printState === 'finding' ? 'Finding printer…' : printState === 'printing' ? 'Printing…' : printState === 'done' ? 'Printed' : 'Print receipt'}
          </button>
        </div>
      </div>
    </div>
  )
}
