import { useEffect, useState } from 'react'
import PageHeader from './PageHeader'
import { listParties } from '../api'
import { gramsText, money } from '../txn'
import { IconPlus, IconSearch } from './Icons'
import { initials } from './Transactions'

// Parties tab: Parties / Items switch, search, every party with its balance.
export function PartiesSwitch({ on, onSwitch, partyCount, itemCount }) {
  return (
    <div className="segmented" role="tablist" aria-label="Parties or items">
      <button type="button" role="tab" aria-selected={on === 'parties'} className={on === 'parties' ? 'seg-on' : ''} onClick={() => onSwitch('parties')}>
        Parties{partyCount != null ? ` · ${partyCount}` : ''}
      </button>
      <button type="button" role="tab" aria-selected={on === 'items'} className={on === 'items' ? 'seg-on' : ''} onClick={() => onSwitch('items')}>
        Items{itemCount != null ? ` · ${itemCount}` : ''}
      </button>
    </div>
  )
}

const balanceCls = (n) => (n < 0 ? 'jama' : n > 0 ? 'naam' : '')
const sideWord = (n) => (n < 0 ? 'Jama' : n > 0 ? 'Naam' : '')

export default function AlterParty({ onBack, onAdd, onOpen, onSwitch }) {
  const [parties, setParties] = useState([])
  const [loaded, setLoaded] = useState(false)
  const [query, setQuery] = useState('')

  useEffect(() => {
    listParties()
      .then(setParties)
      .catch(() => {})
      .finally(() => setLoaded(true))
  }, [])

  const q = query.trim().toLowerCase()
  const shown = q ? parties.filter((p) => p.name.toLowerCase().includes(q)) : parties

  return (
    <div className="page">
      <PageHeader title="Parties" onBack={onBack}>
        <button type="button" className="btn btn-dark btn-pill" onClick={onAdd}>
          <IconPlus size={16} /> Add party
        </button>
      </PageHeader>
      <div className="page-body">
        {onSwitch && <PartiesSwitch on="parties" onSwitch={onSwitch} partyCount={loaded ? parties.length : null} />}
        <label className="search-field">
          <IconSearch size={18} />
          <span className="sr-only">Search parties</span>
          <input autoComplete="off" placeholder="Search parties" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>

        {loaded && shown.length === 0 && (
          <div className="empty">{parties.length === 0 ? 'No parties yet. Tap “Add party”.' : 'No matching party.'}</div>
        )}
        {shown.length > 0 && (
          <div className="list-card">
            {shown.map((p) => (
              <button type="button" className="party-row" key={p.id} onClick={() => onOpen(p)}>
                <span className={`avatar avatar-${balanceCls(p.cash || p.metal) || 'plain'}`}>{initials(p.name)}</span>
                <span className="party-row-main">
                  <b>{p.name}</b>
                  {p.description && <span>{p.description}</span>}
                </span>
                <span className="party-row-bal">
                  {p.cash === 0 && p.metal === 0 ? (
                    <span className="muted">Settled</span>
                  ) : (
                    <>
                      <b className={balanceCls(p.cash)}>
                        Rs {money(p.cash)} {sideWord(p.cash)}
                      </b>
                      <span className={balanceCls(p.metal)}>
                        {gramsText(p.metal)} {sideWord(p.metal)}
                      </span>
                    </>
                  )}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
