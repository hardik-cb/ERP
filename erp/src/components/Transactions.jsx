import { useEffect, useMemo, useState } from 'react'
import PageHeader from './PageHeader'
import { getBalances, getParties, getTransactions } from '../api'
import { kindLabel } from '../txn'
import { IconBag, IconClose, IconIn, IconInfo, IconOut, IconPlus, IconPrint, IconReceipt, IconSearch } from './Icons'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const pad = (n) => String(n).padStart(2, '0')
const fmtTime = (ts) => {
  const d = new Date(ts)
  return `${d.getHours() % 12 || 12}:${pad(d.getMinutes())} ${d.getHours() >= 12 ? 'PM' : 'AM'}`
}
const sameDay = (a, b) => new Date(a).toDateString() === new Date(b).toDateString()
const dayLabel = (ts) => {
  const d = new Date(ts)
  const dm = `${d.getDate()} ${MONTHS[d.getMonth()]}`
  if (sameDay(ts, Date.now())) return `Today · ${dm}`
  if (sameDay(ts, Date.now() - 86400000)) return `Yesterday · ${dm}`
  return `${dm} ${d.getFullYear()}`
}

// 'YYYY-MM-DD' (date input) -> epoch ms at the start / end of that local day.
const dayStart = (v) => (v ? new Date(`${v}T00:00:00`).getTime() : undefined)
const dayEnd = (v) => (v ? new Date(`${v}T23:59:59.999`).getTime() : undefined)

const group = (n) => Math.round(Math.abs(n)).toLocaleString('en-IN')
// Positive = the party owes the shop (Naam), negative = the shop owes the party (Jama).
const side = (n) => (n < 0 ? 'Jama' : n > 0 ? 'Naam' : '')
const sideCls = (n) => (n < 0 ? 'jama' : n > 0 ? 'naam' : '')
const grams = (n) => `${Math.round(Math.abs(n) * 1000) / 1000} g`

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'sales', label: 'Bills' },
  { id: 'inout', label: 'In / Out' },
]

const kindIcon = (t) => {
  if (t.billNo) return { cls: 'kind-sale', Icon: IconReceipt }
  if (t.kind === 'txn_in') return { cls: 'kind-in', Icon: IconIn }
  if (t.kind === 'txn_out') return { cls: 'kind-out', Icon: IconOut }
  return { cls: 'kind-other', Icon: IconReceipt }
}

// onPartyInfo(party): the Info button (opens the party's page, as from To collect / To pay).
export default function Transactions({ party, onPartyChange, onBack, onTxn, onAddSale, onAddPurchase, onPartyInfo, onOpenBill, onOpenTxn, range, onRangeChange, onPrint }) {
  const [parties, setParties] = useState([])
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [filter, setFilter] = useState('all')
  // The date range lives in App so it survives opening a bill or a transaction.
  const { from, to } = range
  const setFrom = (v) => onRangeChange({ ...range, from: v })
  const setTo = (v) => onRangeChange({ ...range, to: v })
  const [rows, setRows] = useState([])
  const [loaded, setLoaded] = useState(false)
  const [balances, setBalances] = useState({ cash: 0, metal: 0 })

  useEffect(() => {
    getParties()
      .then(setParties)
      .catch(() => {})
  }, [])

  useEffect(() => {
    let live = true
    getTransactions({
      partyId: party?.id,
      q: party ? undefined : query.trim(),
      from: dayStart(from),
      to: dayEnd(to),
    })
      .then((r) => live && setRows(r))
      .catch(() => live && setRows([]))
      .finally(() => live && setLoaded(true))
    return () => {
      live = false
    }
  }, [party, query, from, to])

  // Current totals for the selected party, or for every party.
  useEffect(() => {
    getBalances(party?.id)
      .then(setBalances)
      .catch(() => {})
  }, [party, rows])

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase()
    return parties.filter((p) => !q || p.name.toLowerCase().includes(q)).slice(0, 8)
  }, [parties, query])

  // Sale entries open that bill (unless it was deleted); live Transaction In/Out
  // entries open for viewing, editing and deleting. Everything else is history.
  const openFor = (t) => {
    if (t.billNo) return t.billDeleted ? undefined : () => onOpenBill(t.billNo)
    if ((t.kind === 'txn_in' || t.kind === 'txn_out') && !t.voided) return () => onOpenTxn(t)
    return undefined
  }

  const pick = (p) => {
    onPartyChange(p)
    setQuery('')
    setOpen(false)
  }

  const shown = rows.filter((t) => (filter === 'sales' ? t.billNo : filter === 'inout' ? !t.billNo && (t.kind === 'txn_in' || t.kind === 'txn_out') : true))
  const groups = []
  for (const t of shown) {
    const last = groups[groups.length - 1]
    if (last && sameDay(last.ts, t.ts)) last.rows.push(t)
    else groups.push({ ts: t.ts, rows: [t] })
  }

  return (
    <div className="page">
      <PageHeader title="Ledger" onBack={onBack}>
        <button type="button" className="btn btn-dark btn-pill" onClick={onPrint} disabled={rows.length === 0} title="Statement of the filtered entries">
          <IconPrint size={16} /> Statement
        </button>
      </PageHeader>

      <div className="page-body">
        <div className="ledger-filters">
          <div className="txn-search">
            {party ? (
              <div className="party-chip">
                <span className="avatar avatar-sm">{initials(party.name)}</span>
                <span className="party-chip-name">{party.name}</span>
                <button type="button" className="icon-btn icon-btn-sm" aria-label="Clear party" onClick={() => onPartyChange(null)}>
                  <IconClose size={16} />
                </button>
              </div>
            ) : (
              <label className="search-field">
                <IconSearch size={18} />
                <span className="sr-only">Filter by party</span>
                <input
                  autoComplete="off"
                  placeholder="Filter by party"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value)
                    setOpen(true)
                  }}
                  onFocus={() => setOpen(true)}
                />
              </label>
            )}
            {open && !party && query.trim() && (
              <div className="txn-dropdown">
                {matches.length === 0 && <div className="txn-dropdown-empty">No matching party</div>}
                {matches.map((p) => (
                  <button type="button" key={p.id} onClick={() => pick(p)}>
                    {p.name}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="date-row">
            <label className="date-field">
              <span>From</span>
              <input type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} />
            </label>
            <label className="date-field">
              <span>To</span>
              <input type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} />
            </label>
            {(from || to) && (
              <button type="button" className="link-btn" onClick={() => onRangeChange({ from: '', to: '' })}>
                Clear dates
              </button>
            )}
          </div>

          <div className="chip-row" role="group" aria-label="Show">
            {FILTERS.map((f) => (
              <button key={f.id} type="button" className={`chip-btn ${filter === f.id ? 'chip-on' : ''}`} aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>
                {f.label}
              </button>
            ))}
          </div>

          {party && (
            <div className="party-actions">
              {onPartyInfo && (
                <button type="button" className="btn btn-ghost" onClick={() => onPartyInfo(party)}>
                  <IconInfo size={16} /> Info
                </button>
              )}
              <button type="button" className="btn btn-soft-jama" onClick={() => onTxn('in', party)}>
                <IconIn size={16} /> Transaction In
              </button>
              <button type="button" className="btn btn-soft-naam" onClick={() => onTxn('out', party)}>
                <IconOut size={16} /> Transaction Out
              </button>
              <button type="button" className="btn btn-dark" onClick={() => onAddSale(party)}>
                <IconPlus size={16} /> Add sale
              </button>
              {onAddPurchase && (
                <button type="button" className="btn btn-ghost" onClick={() => onAddPurchase(party)}>
                  <IconBag size={16} /> Add purchase
                </button>
              )}
            </div>
          )}

          <div className="owed-grid">
            <div className="owed-tile">
              <span>{party ? 'Current cash' : 'Total cash'}</span>
              <b className={sideCls(balances.cash)}>
                Rs {group(balances.cash)} {side(balances.cash)}
              </b>
            </div>
            <div className="owed-tile">
              <span>{party ? 'Current metal' : 'Total metal'}</span>
              <b className={sideCls(balances.metal)}>
                {grams(balances.metal)} {side(balances.metal)}
              </b>
            </div>
          </div>
        </div>

        {loaded && shown.length === 0 && <p className="empty">No entries found.</p>}
        {groups.map((g) => (
          <div className="day-group" key={g.ts}>
            <div className="day-label">{dayLabel(g.ts)}</div>
            <div className="list-card">
              {g.rows.map((t) => {
                const go = openFor(t)
                const { cls, Icon } = kindIcon(t)
                const Row = go ? 'button' : 'div'
                return (
                  <Row type={go ? 'button' : undefined} className={`ledger-row ${go ? 'ledger-row-link' : ''}`} key={`${t.id}-${t.kind}`} onClick={go}>
                    <span className={`kind-icon ${cls}`}>
                      <Icon size={18} />
                    </span>
                    <span className="ledger-row-main">
                      <b>{t.partyName}</b>
                      <span>
                        {kindLabel(t)} · {fmtTime(t.ts)}
                      </span>
                      {t.remark && <i>{t.remark}</i>}
                    </span>
                    <span className="ledger-row-amounts">
                      {t.cash != null && <b className={t.cash > 0 ? 'naam' : 'jama'}>Rs {group(t.cash)}</b>}
                      {t.received != null && <span>{t.billKind === 'purchase' ? 'paid' : 'received'} Rs {group(t.received)}</span>}
                      {t.metal != null && <span className={t.metal > 0 ? 'naam' : 'jama'}>{grams(t.metal)}</span>}
                      {t.cashAfter != null && (
                        <small>
                          Bal Rs {group(t.cashAfter)} {side(t.cashAfter)}
                        </small>
                      )}
                      {t.metal != null && t.metalAfter != null && (
                        <small>
                          Bal {grams(t.metalAfter)} {side(t.metalAfter)}
                        </small>
                      )}
                    </span>
                  </Row>
                )
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

export const initials = (name) =>
  String(name || '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('') || '?'
