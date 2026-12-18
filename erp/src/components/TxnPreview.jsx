import { useEffect, useState } from 'react'
import { getTransaction } from '../api'
import { TxnSheet } from './Statement'
import PageHeader from './PageHeader'
import { printTransaction } from '../printer'
import PrinterStatus from './PrinterStatus'
import { IconDownload, IconPrint } from './Icons'
import { fmtDMY, txnVoucherNo } from '../txn'

// Preview of a Transaction In/Out voucher before printing (asked 2026-12-18),
// like a sale's Estimate page: Download (browser Save as PDF) and Print (the
// shop's receipt printer).
export default function TxnPreview({ txnId, onBack }) {
  const [txn, setTxn] = useState(null)
  const [error, setError] = useState('')
  const [printState, setPrintState] = useState('') // '' | 'finding' | 'printing' | 'done' | error text

  useEffect(() => {
    getTransaction(txnId)
      .then(setTxn)
      .catch((e) => setError(e.message))
  }, [txnId])

  // The browser's "Save as PDF" names the file after the page title.
  const save = () => {
    const prev = document.title
    document.title = `${txn.partyName}-${fmtDMY(txn.ts)}-${txnVoucherNo(txn.txnNo)}`
    window.print()
    document.title = prev
  }

  const print = async () => {
    setPrintState('printing')
    try {
      await printTransaction(txn, setPrintState)
      setPrintState('done')
      setTimeout(() => setPrintState((s) => (s === 'done' ? '' : s)), 3000)
    } catch (e) {
      setPrintState(e.message || 'Could not print')
    }
  }

  if (error) return <div className="est-state">{error}</div>
  if (!txn) return <div className="est-state">Loading…</div>

  const busy = printState === 'printing' || printState === 'finding'
  const title = `${txn.kind === 'txn_in' ? 'Transaction In' : 'Transaction Out'}${txn.txnNo ? ` #${txn.txnNo}` : ''}`

  return (
    <div className="est-page page">
      <div className="est-toolbar">
        <PageHeader title={title} subtitle={`${txn.partyName} · ${fmtDMY(txn.ts)}`} onBack={onBack} />
      </div>

      <div className="est-sheet">
        <TxnSheet item={txn} showShop />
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
