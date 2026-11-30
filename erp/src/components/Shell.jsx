import { useState } from 'react'
import { IconAddPerson, IconBag, IconBox, IconClose, IconIn, IconLedger, IconMore, IconNote, IconOut, IconPeople, IconPlus, IconReceipt } from './Icons'

// The four main tabs plus the "+ New" button. Phone width: a bar at the bottom.
// Wide screens (≥ 900 px): a menu on the left.
const TABS = [
  { id: 'sales', label: 'Sales', Icon: IconReceipt },
  { id: 'ledger', label: 'Ledger', Icon: IconLedger },
  { id: 'parties', label: 'Parties', Icon: IconPeople },
  { id: 'more', label: 'More', Icon: IconMore },
]

export default function Shell({ tab, onTab, actions, children }) {
  const [sheetOpen, setSheetOpen] = useState(false)
  const run = (fn) => () => {
    setSheetOpen(false)
    fn()
  }

  const tabButton = ({ id, label, Icon }) => (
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
  )

  return (
    <div className="shell">
      <nav className="tabbar" aria-label="Main">
        <div className="tabbar-brand" aria-hidden="true">
          <span className="brand-mark">DD</span>
          <span className="brand-name">DD Jewellers</span>
        </div>
        {tabButton(TABS[0])}
        {tabButton(TABS[1])}
        <button type="button" className="tab-new" aria-label="New" onClick={() => setSheetOpen(true)}>
          <IconPlus size={26} />
          <span className="tab-new-label">New</span>
        </button>
        {tabButton(TABS[2])}
        {tabButton(TABS[3])}
      </nav>

      <main className="shell-main">{children}</main>

      {sheetOpen && (
        <div className="sheet-backdrop" onClick={() => setSheetOpen(false)}>
          <section className="sheet" role="dialog" aria-label="Create new" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-grabber" aria-hidden="true" />
            <div className="sheet-head">
              <h2>New</h2>
              <button type="button" className="icon-btn icon-btn-soft" aria-label="Close" onClick={() => setSheetOpen(false)}>
                <IconClose size={18} />
              </button>
            </div>

            {/* New sale and New purchase side by side (same form; a purchase books the other way). */}
            <div className="new-pay-grid">
              <button type="button" className="new-sale-btn" onClick={run(actions.newSale)}>
                <span className="new-sale-icon">
                  <IconReceipt size={22} />
                </span>
                <span className="new-sale-text">
                  <b>New sale</b>
                  <small>Party owes you</small>
                </span>
              </button>
              <button type="button" className="new-sale-btn" onClick={run(actions.newPurchase)}>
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
              <button type="button" className="new-pay new-pay-in" onClick={run(actions.paymentIn)}>
                <span className="new-pay-icon">
                  <IconIn size={20} />
                </span>
                <b>Payment In</b>
                <small>Cash or metal received</small>
              </button>
              <button type="button" className="new-pay new-pay-out" onClick={run(actions.paymentOut)}>
                <span className="new-pay-icon">
                  <IconOut size={20} />
                </span>
                <b>Payment Out</b>
                <small>Cash or metal given</small>
              </button>
            </div>

            <div className="new-list">
              <button type="button" onClick={run(actions.note)}>
                <IconNote size={20} />
                <span>Note in Memory</span>
              </button>
              <button type="button" onClick={run(actions.addParty)}>
                <IconAddPerson size={20} />
                <span>Add party</span>
              </button>
              <button type="button" onClick={run(actions.addItem)}>
                <IconBox size={20} />
                <span>Add item</span>
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  )
}
