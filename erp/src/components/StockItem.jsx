import { useEffect, useState } from 'react'
import PageHeader from './PageHeader'
import { askConfirm } from './ConfirmHost'
import { deleteStockAdjustment, getItemStock } from '../api'
import { IconIn, IconLedger, IconOut } from './Icons'
import { stockGrams } from './Stock'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const pad = (n) => String(n).padStart(2, '0')
const when = (ts) => {
  const d = new Date(ts)
  return `${d.getDate()} ${MONTHS[d.getMonth()]} · ${d.getHours() % 12 || 12}:${pad(d.getMinutes())} ${d.getHours() >= 12 ? 'PM' : 'AM'}`
}
const abs = (n) => stockGrams(Math.abs(n))

const KIND = {
  purchase: { cls: 'kind-in', Icon: IconIn, tone: 'jama' },
  sale: { cls: 'kind-out', Icon: IconOut, tone: 'naam' },
  adjust: { cls: 'kind-other', Icon: IconLedger, tone: '' },
}

// One item's stock now, its totals and every movement (latest first) with the
// stock after it. A purchase / sale opens its bill; an adjustment can be removed.
export default function StockItem({ name, onBack, onAdjust, onOpenBill }) {
  const [data, setData] = useState(null)
  const load = () =>
    getItemStock(name)
      .then(setData)
      .catch((e) => window.alert(`Could not load stock: ${e.message}`))
  useEffect(() => {
    load()
  }, [name])

  const removeAdjustment = async (m) => {
    const ok = await askConfirm({
      title: 'Remove this adjustment?',
      message: `${m.reason} · ${stockGrams(m.grams)}\n\nWarning: the stock changes back by this amount.`,
    })
    if (!ok) return
    try {
      await deleteStockAdjustment(m.id)
      await load()
    } catch (e) {
      window.alert(`Could not remove: ${e.message}`)
    }
  }

  return (
    <div className="page">
      <PageHeader title={name} onBack={onBack} />
      <div className="page-body">
        {data && (
          <>
            <section className="stock-hero" aria-label="Stock now">
              <span className="stock-hero-label">In stock now (net)</span>
              <b className={`stock-hero-value ${data.stock < 0 ? 'stock-hero-neg' : ''}`}>{stockGrams(data.stock)}</b>
              <div className="stock-hero-grid">
                <div>
                  <span>Purchased</span>
                  <b>{abs(data.inG)}</b>
                </div>
                <div>
                  <span>Sold</span>
                  <b>{abs(data.outG)}</b>
                </div>
                <div>
                  <span>Adjusted</span>
                  <b>{stockGrams(data.adjG)}</b>
                </div>
              </div>
            </section>
            <button type="button" className="btn btn-dark btn-lg" onClick={() => onAdjust(name)}>
              Adjust stock
            </button>
            <div className="stock-section">
              <h2>Movements</h2>
              <span>Latest first · stock after</span>
            </div>
            {data.moves.length === 0 ? (
              <div className="empty">No movement yet. Enter the opening stock with Adjust stock.</div>
            ) : (
              <div className="list-card">
                {data.moves.map((m, i) => {
                  const k = KIND[m.kind]
                  const title = m.kind === 'adjust' ? `Adjustment · ${m.reason}` : `${m.kind === 'purchase' ? 'Purchase' : 'Sale'} #${m.billNo}`
                  const sub = m.kind === 'adjust' ? [when(m.ts), m.note].filter(Boolean).join(' · ') : `${m.partyName} · ${when(m.ts)}`
                  return (
                    <button
                      type="button"
                      className="ledger-row ledger-row-link"
                      key={`${m.kind}-${m.billNo ?? m.id}-${i}`}
                      onClick={m.billNo ? () => onOpenBill(m.billNo) : () => removeAdjustment(m)}
                      title={m.billNo ? 'Open the bill' : 'Remove this adjustment'}
                    >
                      <span className={`kind-icon ${k.cls}`}>
                        <k.Icon size={18} />
                      </span>
                      <span className="ledger-row-main">
                        <b>{title}</b>
                        <span>{sub}</span>
                      </span>
                      <span className="ledger-row-amounts">
                        <b className={k.tone}>
                          {m.grams < 0 ? 'Out' : 'In'} {abs(m.grams)}
                        </b>
                        <small>Stock {stockGrams(m.after)}</small>
                      </span>
                    </button>
                  )
                })}
              </div>
            )}
          </>
        )}
        {!data && <div className="empty">Loading…</div>}
      </div>
    </div>
  )
}
