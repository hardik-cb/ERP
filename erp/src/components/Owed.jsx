import { useEffect, useState } from 'react'
import PageHeader from './PageHeader'
import { listParties } from '../api'
import { initials } from './Transactions'

const money = (n) => Math.round(Math.abs(Number(n) || 0)).toLocaleString('en-IN')
const grams = (n) => `${Math.round(Math.abs(Number(n) || 0)).toLocaleString('en-IN')} g`

// Parties behind a Sales-home total. side 'collect': what each party owes the
// shop (Naam, positive balances); 'pay': what the shop owes (Jama, negative).
// Cash and metal are taken separately, so a party can be on both lists.
export default function Owed({ side, onBack, onOpenParty }) {
  const [parties, setParties] = useState(null)
  const collect = side === 'collect'
  const cls = collect ? 'naam' : 'jama'

  useEffect(() => {
    listParties()
      .then(setParties)
      .catch(() => setParties([]))
  }, [])

  const pick = (n) => (collect ? Math.max(n, 0) : Math.max(-n, 0))
  const rows = (parties || [])
    .map((p) => ({ ...p, rs: pick(p.cash), g: pick(p.metal) }))
    .filter((p) => Math.round(p.rs) > 0 || Math.round(p.g) > 0)
    .sort((a, b) => b.rs - a.rs || b.g - a.g)
  const total = rows.reduce((t, p) => ({ rs: t.rs + p.rs, g: t.g + p.g }), { rs: 0, g: 0 })

  return (
    <div className="page">
      <PageHeader title={collect ? 'To collect' : 'To pay'} onBack={onBack} />
      <div className="page-body">
        {!parties && <div className="empty">Loading…</div>}
        {parties && (
          <>
            <section className={`owed-hero owed-hero-${cls}`}>
              <span>
                {collect ? 'Parties owe you (Naam)' : 'You owe parties (Jama)'} · {rows.length} part{rows.length === 1 ? 'y' : 'ies'}
              </span>
              <b>Rs {money(total.rs)}</b>
              <small>{grams(total.g)} silver</small>
            </section>
            {rows.length === 0 ? (
              <div className="empty">{collect ? 'Nobody owes you anything.' : 'You owe nobody anything.'}</div>
            ) : (
              <div className="list-card">
                {rows.map((p) => (
                  <button type="button" className="party-row" key={p.id} onClick={() => onOpenParty(p)}>
                    <span className={`avatar avatar-${cls}`}>{initials(p.name)}</span>
                    <span className="party-row-main">
                      <b>{p.name}</b>
                    </span>
                    <span className="party-row-bal">
                      {Math.round(p.rs) > 0 && <b className={cls}>Rs {money(p.rs)}</b>}
                      {Math.round(p.g) > 0 && <span className={cls}>{grams(p.g)}</span>}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}
