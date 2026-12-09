import { useEffect, useState } from 'react'
import { listParties } from '../api'
import homeLogo from '../assets/logo-home.png'
import { SHOP_NAME } from '../data'
import { IconNote, IconSettings } from './Icons'
import { HomeActions } from './Shell'

const money = (n) => Math.round(Math.abs(Number(n) || 0)).toLocaleString('en-IN')
const grams = (n) => `${Math.round(Math.abs(Number(n) || 0)).toLocaleString('en-IN')} g`

// Home (the first tab): header (logo, Settings, Memory), the two totals
// (To collect / To pay; onOwed('collect' | 'pay') opens their parties) and the
// New buttons (actions, see HomeActions). The list of sales and purchases was
// removed on 2026-12-09: the Ledger shows every entry. Same screen as the
// tablet's SaleList.js.
export default function SaleList({ actions, onMemory, onSettings, onOwed }) {
  const [owed, setOwed] = useState(null) // { collect: {cash, metal}, pay: {cash, metal} }

  useEffect(() => {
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
  }, [])

  return (
    <div className="page">
      <header className="home-head">
        {/* The app icon (DD Jewellers logo), same picture as the tablet's home. */}
        <img className="brand-mark brand-mark-lg brand-logo" src={homeLogo} alt="" aria-hidden="true" />
        <div className="home-title">
          <span className="home-om">{SHOP_NAME}</span>
          <h1>DD Jewellers</h1>
        </div>
        {onSettings && (
          <button type="button" className="icon-btn" aria-label="Settings" onClick={onSettings}>
            <IconSettings size={20} />
          </button>
        )}
        {onMemory && (
          <button type="button" className="icon-btn" aria-label="Memory and more" onClick={onMemory}>
            <IconNote size={20} />
          </button>
        )}
      </header>

      <div className="page-body">
        <section className="owed-grid" aria-label="Totals">
          <button type="button" className="owed-tile owed-tile-link" onClick={() => onOwed?.('collect')}>
            <span>To collect · Naam ›</span>
            <b className="naam">Rs {owed ? money(owed.collect.cash) : '…'}</b>
            <small className="naam">{owed ? `${grams(owed.collect.metal)} silver` : ''}</small>
          </button>
          <button type="button" className="owed-tile owed-tile-link" onClick={() => onOwed?.('pay')}>
            <span>To pay · Jama ›</span>
            <b className="jama">Rs {owed ? money(owed.pay.cash) : '…'}</b>
            <small className="jama">{owed ? `${grams(owed.pay.metal)} silver` : ''}</small>
          </button>
        </section>

        <HomeActions actions={actions} />
      </div>
    </div>
  )
}
