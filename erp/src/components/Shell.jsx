import { IconAddPerson, IconBag, IconBox, IconHome, IconIn, IconLedger, IconNote, IconOut, IconPeople, IconReceipt } from './Icons'

// The four main tabs: Home · Ledger · Parties · Stock. Phone width: a bar at
// the bottom. Wide screens (≥ 900 px): a menu on the left. (The "+ New" button
// and its sheet were removed on 2026-12-09: the same buttons are on Home —
// HomeActions below.)
const TABS = [
  { id: 'sales', label: 'Home', Icon: IconHome },
  { id: 'ledger', label: 'Ledger', Icon: IconLedger },
  { id: 'parties', label: 'Parties', Icon: IconPeople },
  { id: 'stock', label: 'Stock', Icon: IconBox },
]

export default function Shell({ tab, onTab, children }) {
  return (
    <div className="shell">
      <nav className="tabbar" aria-label="Main">
        <div className="tabbar-brand" aria-hidden="true">
          <span className="brand-mark">DD</span>
          <span className="brand-name">DD Jewellers</span>
        </div>
        {TABS.map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            className={`tab ${tab === id ? 'tab-on' : ''}`}
            aria-current={tab === id ? 'page' : undefined}
            onClick={() => onTab(id)}
          >
            <Icon size={22} />
            <span>{label}</span>
          </button>
        ))}
      </nav>

      <main className="shell-main">{children}</main>
    </div>
  )
}

// The Home page's buttons: New sale | New purchase, Payment In | Out,
// Retail | Note in Memory, then Add party, Add item. actions: { newSale,
// newPurchase, paymentIn, paymentOut, retail, note, addParty, addItem } (functions).
export function HomeActions({ actions }) {
  return (
    <section className="home-actions" aria-label="New">
      {/* New sale and New purchase side by side (same form; a purchase books the other way). */}
      <div className="new-pay-grid">
        <button type="button" className="new-sale-btn" onClick={actions.newSale}>
          <span className="new-sale-icon">
            <IconReceipt size={22} />
          </span>
          <span className="new-sale-text">
            <b>New sale</b>
            <small>Party owes you</small>
          </span>
        </button>
        <button type="button" className="new-sale-btn" onClick={actions.newPurchase}>
          <span className="new-sale-icon">
            <IconBag size={22} />
          </span>
          <span className="new-sale-text">
            <b>New purchase</b>
            <small>You owe the party</small>
          </span>
        </button>
      </div>

      <div className="new-pay-grid">
        <button type="button" className="new-pay new-pay-in" onClick={actions.paymentIn}>
          <span className="new-pay-icon">
            <IconIn size={20} />
          </span>
          <b>Payment In</b>
          <small>Cash or metal received</small>
        </button>
        <button type="button" className="new-pay new-pay-out" onClick={actions.paymentOut}>
          <span className="new-pay-icon">
            <IconOut size={20} />
          </span>
          <b>Payment Out</b>
          <small>Cash or metal given</small>
        </button>
      </div>

      {/* Retail sale (net g: .1–.5 kept, .6–.9 rounded up) and Memory, as tiles too. */}
      <div className="new-pay-grid">
        <button type="button" className="new-pay new-pay-retail" onClick={actions.retail}>
          <span className="new-pay-icon">
            <IconReceipt size={20} />
          </span>
          <b>Retail</b>
          <small>Sale, net g .6+ rounded up</small>
        </button>
        <button type="button" className="new-pay new-pay-note" onClick={actions.note}>
          <span className="new-pay-icon">
            <IconNote size={20} />
          </span>
          <b>Note in Memory</b>
          <small>Write a note</small>
        </button>
      </div>

      <div className="new-list">
        <button type="button" onClick={actions.addParty}>
          <IconAddPerson size={20} />
          <span>Add party</span>
        </button>
        <button type="button" onClick={actions.addItem}>
          <IconBox size={20} />
          <span>Add item</span>
        </button>
      </div>
    </section>
  )
}
