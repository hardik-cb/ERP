import { useEffect, useState } from 'react'
import { getParty } from '../api'
import { SHOP_NAME } from '../data'
import { DD_LOGO } from '../logo'
import PageHeader from './PageHeader'
import PrinterStatus from './PrinterStatus'
import { printBalance } from '../printer'
import { fmtDate } from './EstimateSheet'
import { IconDownload, IconPrint } from './Icons'

const pad = (n) => String(n).padStart(2, '0')
const fmtTime = (ts) => {
  const d = new Date(ts)
  return `${pad(d.getHours() % 12 || 12)}:${pad(d.getMinutes())} ${d.getHours() >= 12 ? 'PM' : 'AM'}`
}
const num = (n) => Math.round(Math.abs(Number(n) || 0)).toLocaleString('en-IN')
const side = (n) => (n < 0 ? '(Jama)' : '(Naam)')

// A party's balance slip (cash and silver, as of now) in the estimate's style.
// Same layout as the tablet's src/balance.js.
function BalanceSheet({ d }) {
  return (
    <>
      <div className="est-title">
        <div className="est-om">{SHOP_NAME}</div>
        <img className="est-logo" src={DD_LOGO} alt="DD Jewellers" />
        <div className="est-heading">BALANCE</div>
      </div>
      <div className="est-box est-head">
        <div className="est-head-left">
          <div>
            <b>A/C of :</b> {d.partyName}
          </div>
        </div>
        <div className="est-head-right">
          <div>
            <b>Date :</b> {fmtDate(d.ts)}
          </div>
          <div>
            <b>Time :</b> {fmtTime(d.ts)}
          </div>
        </div>
      </div>
      <div className="est-box est-balances">
        <div className="est-bal-row">
          <span>Cash</span>
          <span className="est-bal">
            <b>Rs. {num(d.cash)}</b>
            <small>{side(d.cash)}</small>
          </span>
        </div>
        <div className="est-bal-row">
          <span>Silver</span>
          <span className="est-bal">
            <b>{num(d.metal)} Gm</b>
            <small>{side(d.metal)}</small>
          </span>
        </div>
      </div>
      <div className="est-note">Naam = you owe us, Jama = we owe you</div>
    </>
  )
}

// Preview first, then Download (browser print -> Save as PDF) or Print receipt.
export default function Balance({ partyId, onBack }) {
  const [d, setD] = useState(null)
  const [error, setError] = useState('')
  const [printState, setPrintState] = useState('')

  useEffect(() => {
    getParty(partyId)
      .then((p) => setD({ partyName: p.name, cash: p.cash, metal: p.metal, ts: Date.now() }))
      .catch((e) => setError(e.message))
  }, [partyId])

  const save = () => {
    const prev = document.title
    document.title = `${d.partyName}-balance-${fmtDate(d.ts)}`
    window.print()
    document.title = prev
  }

  const print = async () => {
    setPrintState('printing')
    try {
      await printBalance(d, setPrintState)
      setPrintState('done')
      setTimeout(() => setPrintState((s) => (s === 'done' ? '' : s)), 3000)
    } catch (e) {
      setPrintState(e.message || 'Could not print')
    }
  }

  if (error) return <div className="est-state">{error}</div>
  if (!d) return <div className="est-state">Loading…</div>
  const busy = printState === 'printing' || printState === 'finding'

  return (
    <div className="est-page page">
      <div className="est-toolbar">
        <PageHeader title="Balance" subtitle={d.partyName} onBack={onBack} />
      </div>
      <div className="est-sheet">
        <BalanceSheet d={d} />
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
