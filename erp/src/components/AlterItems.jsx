import { useEffect, useState } from 'react'
import PageHeader from './PageHeader'
import { getItems } from '../api'
import { IconBox, IconPlus, IconSearch } from './Icons'
import { PartiesSwitch } from './AlterParty'

export const rateText = (item) =>
  item.rate == null ? 'No labour rate' : `Rs ${item.rate}${item.rateMode === 'piece' ? '/pc' : '/kg'}`

// Items (under the Parties tab): search and every item with its % and labour rate.
export default function AlterItems({ onBack, onAdd, onOpen, onSwitch }) {
  const [items, setItems] = useState([])
  const [loaded, setLoaded] = useState(false)
  const [query, setQuery] = useState('')

  useEffect(() => {
    getItems()
      .then(setItems)
      .catch(() => {})
      .finally(() => setLoaded(true))
  }, [])

  const q = query.trim().toLowerCase()
  const shown = q ? items.filter((i) => i.name.toLowerCase().includes(q)) : items

  return (
    <div className="page">
      <PageHeader title={onSwitch ? 'Parties' : 'Items'} onBack={onBack}>
        <button type="button" className="btn btn-dark btn-pill" onClick={onAdd}>
          <IconPlus size={16} /> Add item
        </button>
      </PageHeader>
      <div className="page-body">
        {onSwitch && <PartiesSwitch on="items" onSwitch={onSwitch} itemCount={loaded ? items.length : null} />}
        <label className="search-field">
          <IconSearch size={18} />
          <span className="sr-only">Search items</span>
          <input autoComplete="off" placeholder="Search items" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>

        {loaded && shown.length === 0 && <div className="empty">{items.length === 0 ? 'No items yet. Tap “Add item”.' : 'No matching item.'}</div>}
        {shown.length > 0 && (
          <div className="list-card">
            {shown.map((i) => (
              <button type="button" className="party-row" key={i.id} onClick={() => onOpen(i)}>
                <span className="avatar avatar-brass">
                  <IconBox size={18} />
                </span>
                <span className="party-row-main">
                  <b>{i.name}</b>
                  {i.description && <span>{i.description}</span>}
                </span>
                <span className="party-row-bal">
                  <b>{i.pct}%</b>
                  <span className="muted">{rateText(i)}</span>
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
