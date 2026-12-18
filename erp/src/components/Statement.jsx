import { useEffect, useState } from 'react'
import { getBalances, getStatement } from '../api'
import { SHOP_NAME } from '../data'
import { DD_LOGO } from '../logo'
import { fmtClock, fmtDMY, gramsText, money, prevBalLabel, sideText, statementInfo, txnLines, txnTotal, txnVoucherNo } from '../txn'
import EstimateSheet from './EstimateSheet'
import PageHeader from './PageHeader'
import { printStatement } from '../printer'
import PrinterStatus from './PrinterStatus'
import { IconDownload, IconPrint } from './Icons'

const dayStart = (v) => (v ? new Date(`${v}T00:00:00`).getTime() : undefined)
const dayEnd = (v) => (v ? new Date(`${v}T23:59:59.999`).getTime() : undefined)

const cashText = (n) => `Rs ${money(n)} (${sideText(n)})`
const metalText = (n) => `${gramsText(n)} (${sideText(n)})`

const TITLES = { txn_in: 'TRANSACTION IN', txn_out: 'TRANSACTION OUT', opening: 'OPENING BALANCE' }

// One Transaction In/Out (or opening balance) in the same style as an estimate:
// the party's balance before, the amount, and the balance after.
// showShop: with the shop name and logo on top (a single voucher, TxnPreview).
export function TxnSheet({ item, showShop = false }) {
  const total = txnTotal(txnLines(item))
  return (
    <>
      <div className="est-title">
        {showShop && (
          <>
            <div className="est-om">{SHOP_NAME}</div>
            <img className="est-logo" src={DD_LOGO} alt="DD Jewellers" />
          </>
        )}
        <div className="est-heading">
          {TITLES[item.kind]}
          {item.txnNo ? ` #${item.txnNo}` : ''}
        </div>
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
          {item.txnNo ? (
            <div>
              <b>Voucher No. :</b> {txnVoucherNo(item.txnNo)}
            </div>
          ) : null}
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
          {/* A heavier line under Prev Bal, apart from this transaction's lines. */}
          <tr className="stm-prev">
            <td className="est-desc">{prevBalLabel(item.prevTs)}</td>
            <td className="est-n">{cashText(item.cashBefore)}</td>
            <td className="est-n">{metalText(item.metalBefore)}</td>
          </tr>
          {txnLines(item).map((l, i) =>
            l.small ? (
              <tr key={i} className="est-small">
                <td className="est-desc" colSpan={3}>
                  {l.label}
                </td>
              </tr>
            ) : (
            <tr key={i}>
              <td className="est-desc">
                <b>{l.label}</b>
              </td>
              <td className="est-n">{l.cash != null ? cashText(l.cash) : '—'}</td>
              <td className="est-n">{l.metal != null ? metalText(l.metal) : '—'}</td>
            </tr>
            )
          )}
          {total && (
            <tr>
              <td className="est-desc">
                <b>{total.label}</b>
              </td>
              <td className="est-n">
                <b>{total.cash != null ? cashText(total.cash) : '—'}</b>
              </td>
              <td className="est-n">
                <b>{total.metal != null ? metalText(total.metal) : '—'}</b>
              </td>
            </tr>
          )}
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

  const busy = printState === 'printing' || printState === 'finding'
  const sideCls = (n) => (n < 0 ? 'jama' : n > 0 ? 'naam' : '')

  return (
    <div className="est-page page">
      <div className="est-toolbar">
        <PageHeader title="Statement" subtitle={`${info.who} · ${info.period}`} onBack={onBack} />
      </div>

      <section className="hero-card stm-summary no-print" aria-label="Summary">
        <div>
          <span>Entries</span>
          <b>
            {sales} bill{sales === 1 ? '' : 's'} · {txns} payment{txns === 1 ? '' : 's'}
          </b>
        </div>
        <div className="stm-summary-close">
          <span>{party ? 'Current balance' : 'All parties now'}</span>
          <b className={`hero-amount ${sideCls(data.balances.cash)}`}>
            {cashText(data.balances.cash)} · {metalText(data.balances.metal)}
          </b>
        </div>
      </section>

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
              <b>Entries :</b> {sales} bills, {txns} transactions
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

      <div className="print-footer est-toolbar">
        <PrinterStatus printState={printState} />
        <div className="print-footer-buttons">
          <button type="button" className="btn btn-ghost btn-lg btn-square" onClick={save} aria-label="Download as PDF" title="Download as PDF">
            <IconDownload size={20} />
          </button>
          <button type="button" className="btn btn-dark btn-lg btn-grow" onClick={print} disabled={busy} title="Print the whole range on the shop's receipt printer">
            <IconPrint size={18} />
            {printState === 'finding' ? 'Finding printer…' : printState === 'printing' ? 'Printing…' : printState === 'done' ? 'Printed' : 'Print whole range'}
          </button>
        </div>
      </div>
    </div>
  )
}
