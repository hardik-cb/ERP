import { useEffect, useState } from 'react'
import PageHeader from './PageHeader'
import { getStock } from '../api'
import { IconPlus, IconSearch } from './Icons'
import { initials } from './Transactions'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
export const stockGrams = (n) => `${n < 0 ? '-' : ''}${Math.round(Math.abs(Number(n) || 0)).toLocaleString('en-IN')} g`
const sameDay = (a, b) => new Date(a).toDateString() === new Date(b).toDateString()
const dayText = (ts) => {
  if (sameDay(ts, Date.now())) return 'today'
  if (sameDay(ts, Date.now() - 86400000)) return 'yesterday'
  const d = new Date(ts)
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`
}
const lastText = (it) =>
  !it.last ? 'No movement yet' : `Last: ${it.last.kind === 'adjust' ? it.last.reason : it.last.kind} ${dayText(it.last.ts)}`

const FILTERS = ['All', 'In stock', 'Short']

// Stock tab: net grams of each item in stock. Purchases add, sales take away,
// adjustments correct (db.js getStock). Same screen as the tablet's Stock.js.
export default function Stock({ onOpen, onAdjust }) {
  const [data, setData] = useState(null)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('All')

  useEffect(() => {
    getStock()
      .then(setData)
      .catch(() => setData({ items: [], total: 0, monthIn: 0, monthOut: 0, short: 0 }))
  }, [])

  const q = query.trim().toLowerCase()
  const shown = (data?.items || []).filter(
    (it) => (!q || it.name.toLowerCase().includes(q)) && (filter === 'All' || (filter === 'Short' ? it.stock < 0 : it.stock > 0))
  )

  return (
    <div className="page">
      <PageHeader title="Stock">
        <button type="button" className="btn btn-dark btn-pill" onClick={() => onAdjust()}>
          <IconPlus size={16} /> Adjust stock
        </button>
      </PageHeader>
      <div className="page-body">
        <section className="stock-hero" aria-label="Stock totals">
          <div className="stock-hero-top">
            <span>Total silver in stock (net)</span>
            <span className="stock-hero-count">{data ? `${data.items.length} items` : ''}</span>
          </div>
          <b className="stock-hero-value">{data ? stockGrams(data.total) : '…'}</b>
          <div className="stock-hero-grid">
            <div>
              <span>In this month</span>
              <b>{data ? stockGrams(data.monthIn) : '…'}</b>
            </div>
            <div>
              <span>Out this month</span>
              <b>{data ? stockGrams(data.monthOut) : '…'}</b>
            </div>
            <div className="stock-hero-short">
              <span>Short</span>
              <b>{data ? `${data.short} item${data.short === 1 ? '' : 's'}` : '…'}</b>
            </div>
          </div>
        </section>

        <label className="search-field">
          <IconSearch size={18} />
          <span className="sr-only">Search items</span>
          <input autoComplete="off" placeholder="Search items" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
        <div className="chip-row" role="group" aria-label="Filter">
          {FILTERS.map((f) => (
            <button type="button" key={f} className={`chip-btn ${filter === f ? 'chip-on' : ''}`} aria-pressed={filter === f} onClick={() => setFilter(f)}>
              {f}
            </button>
          ))}
        </div>

        {data && shown.length === 0 && (
          <div className="empty">{data.items.length === 0 ? 'No items yet. Add items, then enter their opening stock with Adjust stock.' : 'No match.'}</div>
        )}
        {shown.length > 0 && (
          <div className="list-card">
            {shown.map((it) => {
              const short = it.stock < 0
              return (
                <button type="button" className="party-row" key={it.name.toLowerCase()} onClick={() => onOpen(it.name)}>
                  <span className="avatar avatar-brass stock-avatar">{initials(it.name)}</span>
                  <span className="party-row-main">
                    <b>{it.name}</b>
                    <span>{short ? 'Sold more than bought' : lastText(it)}</span>
                  </span>
                  <span className="party-row-bal">
                    <b className={`stock-qty ${short ? 'stock-short' : ''}`}>{stockGrams(it.stock)}</b>
                    {short && <span className="stock-badge">Short</span>}
                  </span>
                </button>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
