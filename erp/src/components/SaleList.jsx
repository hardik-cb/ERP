import { useEffect, useState } from 'react'
import { deleteBill, getBills, listParties } from '../api'
import { askConfirm } from './ConfirmHost'
import { SHOP_NAME } from '../data'
import { watchLiveRates } from '../liveRates'
import { IconClose, IconMore, IconNote, IconPrint, IconSearch } from './Icons'

// There is no due-date field on a bill yet, so it is shown as the sale date
// plus a fixed credit period.
const DUE_DAYS = 30

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const pad = (n) => String(n).padStart(2, '0')
const dayMonth = (ts) => {
  const d = new Date(ts)
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`
}
const fmtTime = (ts) => {
  const d = new Date(ts)
  return `${d.getHours() % 12 || 12}:${pad(d.getMinutes())} ${d.getHours() >= 12 ? 'PM' : 'AM'}`
}
const sameDay = (a, b) => new Date(a).toDateString() === new Date(b).toDateString()
const dayLabel = (ts) => {
  const now = Date.now()
  if (sameDay(ts, now)) return `Today · ${dayMonth(ts)}`
  if (sameDay(ts, now - 86400000)) return `Yesterday · ${dayMonth(ts)}`
  const d = new Date(ts)
  return `${dayMonth(ts)} ${d.getFullYear()}`
}

const money = (n) => Math.round(Math.abs(Number(n) || 0)).toLocaleString('en-IN')
const grams = (n) => `${Math.round(Math.abs(Number(n) || 0)).toLocaleString('en-IN')} g`

function statusOf(bill) {
  if (bill.balance <= 0 && bill.metalDue <= 0) return { label: 'Paid', cls: 'paid' }
  if (bill.received > 0) return { label: 'Partly paid', cls: 'partial' }
  return { label: 'Unpaid', cls: 'unpaid' }
}

// Live feed products by name (Silver 99.99 per kg, Gold 99.50 per 10 g).
const num = (v) => {
  const n = Number(String(v ?? '').replace(/,/g, ''))
  return Number.isFinite(n) && n > 0 ? n : null
}
const product = (state, name) => state?.rates?.products?.find((p) => String(p.name).trim().toLowerCase() === name)

function useLiveCard() {
  const [state, setState] = useState(null)
  useEffect(() => watchLiveRates(setState, { restUrl: '/api/live-latest' }), [])
  return {
    silver: num(product(state, 'silver 99.99')?.ask),
    gold: num(product(state, 'gold 99.50')?.ask),
    status: state?.status || 'connecting',
  }
}

export default function SaleList({ onOpen, onEdit, onPrint, onLiveBhav, onMemory }) {
  const [bills, setBills] = useState([])
  const [loaded, setLoaded] = useState(false)
  const [searching, setSearching] = useState(false)
  const [query, setQuery] = useState('')
  const [menuFor, setMenuFor] = useState(null) // billNo whose ⋮ menu is open
  const [owed, setOwed] = useState(null) // { collect: {cash, metal}, pay: {cash, metal} }
  const live = useLiveCard()

  const load = () =>
    getBills()
      .then(setBills)
      .catch(() => {})
      .finally(() => setLoaded(true))

  const loadTotals = () =>
    listParties()
      .then((ps) => {
        const t = { collect: { cash: 0, metal: 0 }, pay: { cash: 0, metal: 0 } }
        for (const p of ps) {
          if (p.cash > 0) t.collect.cash += p.cash
          if (p.cash < 0) t.pay.cash -= p.cash
          if (p.metal > 0) t.collect.metal += p.metal
          if (p.metal < 0) t.pay.metal -= p.metal
        }
        setOwed(t)
      })
      .catch(() => {})

  useEffect(() => {
    load()
    loadTotals()
  }, [])

  const handleDelete = async (b) => {
    setMenuFor(null)
    const ok = await askConfirm({
      title: `Delete ${b.kind === 'purchase' ? 'purchase' : 'sale'} #${b.billNo}?`,
      message: `${b.partyName}\n\nWarning: its entries are reversed and the party balance is restored. This cannot be undone.`,
    })
    if (!ok) return
    try {
      await deleteBill(b.billNo)
      await load()
      await loadTotals()
    } catch (e) {
      window.alert(`Could not delete: ${e.message}`)
    }
  }

  const q = query.trim().toLowerCase()
  const shown = q
    ? bills.filter((b) => b.partyName.toLowerCase().includes(q) || String(b.billNo).includes(q.replace('#', '')))
    : bills

  // Sales grouped by day, newest first (the server already sorts them).
  const groups = []
  for (const b of shown) {
    const last = groups[groups.length - 1]
    if (last && sameDay(last.ts, b.billTs)) last.bills.push(b)
    else groups.push({ ts: b.billTs, bills: [b] })
  }

  const liveOn = live.status === 'live' || live.status === 'fallback'

  return (
    <div className="page">
      <header className="home-head">
        <span className="brand-mark brand-mark-lg" aria-hidden="true">
          DD
        </span>
        {searching ? (
          <label className="search-field home-search">
            <IconSearch size={18} />
            <span className="sr-only">Search sales</span>
            <input
              autoFocus
              autoComplete="off"
              placeholder="Party or sale no."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
        ) : (
          <div className="home-title">
            <span className="home-om">{SHOP_NAME}</span>
            <h1>DD Jewellers</h1>
          </div>
        )}
        {!searching && onMemory && (
          <button type="button" className="icon-btn" aria-label="Memory and more" onClick={onMemory}>
            <IconNote size={20} />
          </button>
        )}
        <button
          type="button"
          className="icon-btn"
          aria-label={searching ? 'Close search' : 'Search sales'}
          onClick={() => {
            setSearching((s) => !s)
            setQuery('')
          }}
        >
          {searching ? <IconClose size={18} /> : <IconSearch size={20} />}
        </button>
      </header>

      <div className="page-body">
        <button type="button" className="bhav-card" onClick={onLiveBhav}>
          <span className="bhav-card-main">
            <span className="bhav-card-label">
              <span className={`live-pip ${liveOn ? 'on' : ''}`} aria-hidden="true" />
              Silver 99.99 · live bhav
            </span>
            <span className="bhav-card-rate">
              {live.silver ? `Rs ${money(live.silver)}` : 'Waiting for bhav…'}
              {live.silver && <small> /kg</small>}
            </span>
          </span>
          <span className="bhav-card-side">
            {live.gold ? <span>Gold Rs {money(live.gold)}</span> : <span>Gold —</span>}
            <span className="bhav-card-open">Open ›</span>
          </span>
        </button>

        <section className="owed-grid" aria-label="Totals">
          <div className="owed-tile">
            <span>To collect · Naam</span>
            <b className="naam">Rs {owed ? money(owed.collect.cash) : '…'}</b>
            <small className="naam">{owed ? `${grams(owed.collect.metal)} silver` : ''}</small>
          </div>
          <div className="owed-tile">
            <span>To pay · Jama</span>
            <b className="jama">Rs {owed ? money(owed.pay.cash) : '…'}</b>
            <small className="jama">{owed ? `${grams(owed.pay.metal)} silver` : ''}</small>
          </div>
        </section>

        <div className="section-head">
          <h2>Sales &amp; purchases</h2>
          {q && <span>{shown.length} found</span>}
        </div>

        {loaded && shown.length === 0 && (
          <div className="empty">{bills.length === 0 ? 'No sales yet. Tap + and choose New sale.' : 'No matching sales.'}</div>
        )}

        {groups.map((g) => (
          <div className="day-group" key={g.ts}>
            <div className="day-label">{dayLabel(g.ts)}</div>
            {g.bills.map((b) => {
              const st = statusOf(b)
              // A purchase's balance is what the shop still owes the party (Jama).
              const purchase = b.kind === 'purchase'
              const balSide = (b.balance < 0) !== purchase ? 'jama' : 'naam'
              return (
                <div className="sale-card" key={b.billNo} onClick={() => onOpen(b.billNo)}>
                  <div className="sale-card-top">
                    <span className="sale-card-party">{b.partyName}</span>
                    <span className={`pill pill-${st.cls}`}>{st.label}</span>
                  </div>
                  <div className="sale-card-amount">
                    <b>Rs {money(b.amount)}</b>
                    {b.metalDue !== 0 && <span>· {grams(b.metalDue)} silver</span>}
                  </div>
                  <div className="sale-card-bottom">
                    <span className="sale-card-meta">
                      {purchase ? 'Purchase' : 'Sale'} #{b.billNo} · {fmtTime(b.billTs)}
                      {st.cls !== 'paid' && !purchase && ` · Due ${dayMonth(b.billTs + DUE_DAYS * 86400000)}`}
                    </span>
                    <span className="sale-card-actions" onClick={(e) => e.stopPropagation()}>
                      {st.cls !== 'paid' && (
                        <span className={`sale-card-bal ${balSide}`}>
                          Bal Rs {money(b.balance)} {balSide === 'jama' ? 'Jama' : 'Naam'}
                        </span>
                      )}
                      <button type="button" className="icon-btn icon-btn-sm" aria-label={`Print sale ${b.billNo}`} onClick={() => onPrint(b.billNo)}>
                        <IconPrint size={18} />
                      </button>
                      <span className="sale-menu-wrap">
                        <button
                          type="button"
                          className="icon-btn icon-btn-sm"
                          aria-label={`More for sale ${b.billNo}`}
                          onClick={() => setMenuFor(menuFor === b.billNo ? null : b.billNo)}
                        >
                          <IconMore size={18} />
                        </button>
                        {menuFor === b.billNo && (
                          <>
                            <span className="sale-menu-backdrop" onClick={() => setMenuFor(null)} />
                            <span className="sale-menu">
                              <button type="button" onClick={() => onEdit(b.billNo)}>
                                Edit
                              </button>
                              <button type="button" className="sale-menu-danger" onClick={() => handleDelete(b)}>
                                Delete
                              </button>
                            </span>
                          </>
                        )}
                      </span>
                    </span>
                  </div>
                </div>
              )
            })}
          </div>
        ))}
      </div>
    </div>
  )
}

