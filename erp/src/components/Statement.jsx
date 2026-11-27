import { useEffect, useState } from 'react'
import { getBalances, getStatement } from '../api'
import { SHOP_NAME } from '../data'
import { DD_LOGO } from '../logo'
import { fmtClock, fmtDMY, gramsText, money, sideText, statementInfo, txnLines } from '../txn'
import EstimateSheet from './EstimateSheet'
import PageHeader from './PageHeader'
import { printStatement } from '../printer'

const PrintIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M6 9V3h12v6" />
    <rect x="3" y="9" width="18" height="9" rx="2" />
    <path d="M7 14h10v7H7z" />
  </svg>
)

const dayStart = (v) => (v ? new Date(`${v}T00:00:00`).getTime() : undefined)
const dayEnd = (v) => (v ? new Date(`${v}T23:59:59.999`).getTime() : undefined)

const cashText = (n) => `Rs ${money(n)} (${sideText(n)})`
const metalText = (n) => `${gramsText(n)} (${sideText(n)})`

const TITLES = { txn_in: 'TRANSACTION IN', txn_out: 'TRANSACTION OUT', opening: 'OPENING BALANCE' }

// One Transaction In/Out (or opening balance) in the same style as an estimate:
// the party's balance before, the amount, and the balance after.
function TxnSheet({ item }) {
  return (
    <>
      <div className="est-title">
        <div className="est-heading">{TITLES[item.kind]}</div>
      </div>
      <div className="est-box est-head">
        <div className="est-head-left">
          <div>
            <b>A/C of :</b> {item.partyName}
          </div>
          {item.detail?.remark && (
            <div className="est-remark">
              <b>Remark :</b> {item.detail.remark}
            </div>
          )}
        </div>
        <div className="est-head-right">
          <div>
            <b>Date :</b> {fmtDMY(item.ts)} {fmtClock(item.ts)}
          </div>
        </div>
      </div>
      <table className="est-table stm-table">
        <thead>
          <tr>
            <th className="est-desc">Particulars</th>
            <th>Cash</th>
            <th>Metal</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td className="est-desc">Prev Bal</td>
            <td className="est-n">{cashText(item.cashBefore)}</td>
            <td className="est-n">{metalText(item.metalBefore)}</td>
          </tr>
          {txnLines(item).map((l, i) => (
            <tr key={i}>
              <td className="est-desc">
                <b>{l.label}</b>
              </td>
              <td className="est-n">{l.cash != null ? cashText(l.cash) : '—'}</td>
              <td className="est-n">{l.metal != null ? metalText(l.metal) : '—'}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td className="est-desc">Final Balance</td>
            <td className="est-n">{cashText(item.cashAfter)}</td>
            <td className="est-n">{metalText(item.metalAfter)}</td>
          </tr>
        </tfoot>
      </table>
    </>
  )
}

// Detailed printable statement for the Transactions screen's current filter
// (party and date range): every sale as its full estimate, and every
// Transaction In/Out as a voucher, oldest first.
export default function Statement({ party, range, onBack }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [printState, setPrintState] = useState('') // '' | 'finding' | 'printing' | 'done' | error text
  const from = dayStart(range.from)
  const to = dayEnd(range.to)
  const info = statementInfo({ partyName: party?.name, from, to })

  useEffect(() => {
    Promise.all([getStatement({ partyId: party?.id, from, to }), getBalances(party?.id)])
      .then(([items, balances]) => setData({ items, balances }))
      .catch((e) => setError(e.message))
  }, [])

  // The browser's "Save as PDF" names the file after the page title.
  const save = () => {
    const prev = document.title
    document.title = info.fileName
    window.print()
    document.title = prev
  }

  // The whole range on the shop's receipt printer (80 mm, ESC/POS).
  const print = async () => {
    setPrintState('printing')
    try {
      await printStatement({ ...data, party, from, to }, setPrintState)
      setPrintState('done')
      setTimeout(() => setPrintState((s) => (s === 'done' ? '' : s)), 3000)
    } catch (e) {
      setPrintState(e.message || 'Could not print')
    }
  }

  if (error) return <div className="est-state">{error}</div>
  if (!data) return <div className="est-state">Loading…</div>

  const sales = data.items.filter((i) => i.kind === 'sale').length
  const txns = data.items.length - sales

  return (
    <div className="est-page">
      <div className="est-toolbar">
        <PageHeader title="Statement" onBack={onBack} />
        <button type="button" className="btn-ghost est-btn" onClick={save} title="Download as PDF">
          Download
        </button>
        <button
          type="button"
          className="btn-primary est-btn"
          onClick={print}
          disabled={printState === 'printing' || printState === 'finding'}
          title="Print the whole range on the shop's receipt printer"
        >
          <PrintIcon />{' '}
          {printState === 'finding' ? 'Finding printer…' : printState === 'printing' ? 'Printing…' : printState === 'done' ? 'Printed' : 'Print'}
        </button>
      </div>
      {printState && !['finding', 'printing', 'done'].includes(printState) && <div className="est-print-error">{printState}</div>}

      <div className="est-sheet">
        <div className="est-title">
          <div className="est-om">{SHOP_NAME}</div>
          <img className="est-logo" src={DD_LOGO} alt="DD Jewellers" />
          <div className="est-heading">TRANSACTION STATEMENT</div>
        </div>

        <div className="est-box est-head">
          <div className="est-head-left">
            <div>
              <b>Party :</b> {info.who}
            </div>
            <div className="est-remark">
              <b>Period :</b> {info.period}
            </div>
          </div>
          <div className="est-head-right">
            <div>
              <b>Printed :</b> {fmtDMY(Date.now())}
            </div>
            <div>
              <b>Entries :</b> {sales} sales, {txns} transactions
            </div>
          </div>
        </div>

        {data.items.length === 0 && <p className="stm-empty">No transactions in this range.</p>}
        {data.items.map((item, i) => (
          <div className="stm-section" key={i}>
            {item.kind === 'sale' ? <EstimateSheet bill={item.bill} showShop={false} /> : <TxnSheet item={item} />}
          </div>
        ))}

        <div className="est-box stm-totals">
          <div>
            <span>{party ? 'Current balance' : 'Total balance of all parties'}</span>
            <b>
              {cashText(data.balances.cash)} · {metalText(data.balances.metal)}
            </b>
          </div>
        </div>
      </div>
    </div>
  )
}
