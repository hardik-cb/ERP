import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { pageMove } from './pageMove'
import TopBar from './components/TopBar'
import { warmUpPrinter } from './printer'
import ConfirmHost, { askConfirm } from './components/ConfirmHost'
import LiveBhav from './components/LiveBhav'
import Memory from './components/Memory'
import Settings from './components/Settings'
import Stock from './components/Stock'
import Owed from './components/Owed'
import Balance from './components/Balance'
import StockItem from './components/StockItem'
import StockAdjust from './components/StockAdjust'
import Transactions from './components/Transactions'
import TransactionForm from './components/TransactionForm'
import TxnPreview from './components/TxnPreview'
import Statement from './components/Statement'
import Estimate from './components/Estimate'
import SaleList from './components/SaleList'
import AddParty from './components/AddParty'
import AddItem from './components/AddItem'
import AlterParty from './components/AlterParty'
import AlterItems from './components/AlterItems'
import PartyDetail from './components/PartyDetail'
import ItemDetail from './components/ItemDetail'
import PartySearch from './components/PartySearch'
import ItemRow from './components/ItemRow'
import AddItemSearch from './components/AddItemSearch'
import LabourPopup from './components/LabourPopup'
import PackagingPopup from './components/PackagingPopup'
import PasePopup from './components/PasePopup'
import MetalPopup from './components/MetalPopup'
import SettlementSection from './components/SettlementSection'
import { billTitle, netShown, netTotalShown, grandTotals, fmtRs, fmtWt, paseAmount, metalSettlement, itemTotals, labourRows } from './calc'
import { createId } from './id'
import EditLog from './components/EditLog'
import { leave, useChanged, useLeaveGuard } from './leaveGuard'
import Shell from './components/Shell'
import { IconPrint } from './components/Icons'
import { deleteBill, getBill, getBillLog, getNextBillNo, getPartyDues, getPartyItemRates, getPartyItemLabour, getStockMap, saveBill, updateBill } from './api'
import './App.css'

const dateStr = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

const timeStr = (d) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`

const todayStr = () => dateStr(new Date())
const nowTimeStr = () => timeStr(new Date())

// billNo given: opens that bill read-only, with an Edit button.
// kind: 'sale' or 'purchase' for a new bill (a saved bill keeps its own kind).
// A purchase is the same form; only its effect on the party is the opposite.
// retail: a Retail sale (weights kept to 2 decimals, not rounded to grams; sales only).
function SaleForm({ billNo, kind: newKind = 'sale', retail: newRetail = false, startEditing, initialParty, onBack, onSaved, onPrint, onSavedPrint }) {
  const [mode, setMode] = useState(billNo ? (startEditing ? 'edit' : 'view') : 'new') // new | view | edit
  const [loading, setLoading] = useState(Boolean(billNo))
  const [kind, setKind] = useState(newKind)
  const [retail, setRetail] = useState(newKind === 'sale' && newRetail)
  const name = retail ? 'Retail sale' : billTitle(kind)
  const [partyId, setPartyId] = useState(null)
  const [partyName, setPartyName] = useState('')
  const [previousDues, setPreviousDues] = useState({ rs: 0, metal: 0 })
  const [invoiceNo, setInvoiceNo] = useState('')
  const [saving, setSaving] = useState(false)
  const [date, setDate] = useState(todayStr())
  const [time, setTime] = useState(nowTimeStr)
  const [items, setItems] = useState([])
  // % last billed to the selected party per item (lower-case name -> %).
  const [partyRates, setPartyRates] = useState({})
  const [partyLabour, setPartyLabour] = useState({}) // last labour billed to the party, per item
  const [settlement, setSettlement] = useState(null)
  const [received, setReceived] = useState('')
  const [remark, setRemark] = useState('')

  // Unsaved changes: back asks before leaving (leaveGuard.js). A new bill counts
  // from what was typed (a party chosen beforehand does not); an edit from the
  // moment Edit was pressed.
  const changed = useChanged(!loading && mode !== 'view', {
    party: initialParty ? null : partyId,
    items,
    settlement,
    received,
    remark,
    date: String(date),
    time: String(time),
  })
  useLeaveGuard(changed)

  // popup state: { kind: 'labour'|'packaging'|'pase'|'metal', itemId? }
  const [popup, setPopup] = useState(null)

  const totals = useMemo(() => grandTotals(items), [items])
  // Purchase only: current stock per item (this bill left out), to show
  // "Stock before -> after" under each line. Sales change stock without showing it.
  const [stockMap, setStockMap] = useState(null)
  useEffect(() => {
    if (kind === 'purchase') getStockMap({ excludeBillNo: billNo }).then(setStockMap).catch(() => {})
  }, [kind, billNo])
  const stockLines = useMemo(() => {
    if (kind !== 'purchase' || !stockMap) return {}
    const running = { ...stockMap }
    const out = {}
    for (const it of items) {
      const key = String(it.name).trim().toLowerCase()
      const before = running[key] || 0
      const add = netShown(it, itemTotals(it).netWt)
      running[key] = before + add
      out[it.id] = { before, after: before + add, add }
    }
    return out
  }, [kind, stockMap, items])
  // Gross / less (packing) / net weight of all items, for the totals row.
  const weights = useMemo(
    () =>
      items.reduce(
        (acc, it) => {
          const t = itemTotals(it)
          acc.gross += Number(it.qty) || 0
          acc.less += Number(t.packWt) || 0
          acc.net += netShown(it, t.netWt)
          return acc
        },
        { gross: 0, less: 0, net: 0 }
      ),
    [items]
  )

  // Totals shown and saved always follow the current items, even if an item
  // was changed after the Pase/Metal popup was last saved.
  const liveSettlement = useMemo(() => {
    if (!settlement) return null
    if (settlement.mode === 'pase') {
      return {
        ...settlement,
        amount: paseAmount({ rate: settlement.rate, weightTotal: totals.wt, labourTotal: totals.rs }).total,
      }
    }
    const m = metalSettlement({
      rate: settlement.rate,
      rows: settlement.rows,
      weightTotal: totals.wt,
      labourTotal: totals.rs,
      bhavKatna: settlement.bhavKatna,
      katnaWt: settlement.katnaWt,
    })
    return { ...settlement, amount: m.total, metalBalance: m.metalBalance }
  }, [settlement, totals])

  const loadBill = async () => {
    const b = await getBill(billNo)
    const d = new Date(b.billTs)
    setKind(b.kind)
    setRetail(Boolean(b.retail))
    setPartyId(b.partyId)
    setPartyName(b.partyName)
    setPreviousDues(b.prevDues)
    getPartyItemRates(b.partyId, b.kind).then(setPartyRates).catch(() => {})
    getPartyItemLabour(b.partyId, b.kind).then(setPartyLabour).catch(() => {})
    setInvoiceNo(b.billNo)
    setDate(dateStr(d))
    setTime(timeStr(d))
    setItems(b.items)
    setSettlement(b.settlement)
    setReceived(b.received === 0 ? '' : String(b.received))
    setRemark(b.remark || '')
  }

  useEffect(() => {
    if (billNo) {
      loadBill()
        .catch((e) => window.alert(`Could not open bill: ${e.message}`))
        .finally(() => setLoading(false))
    } else {
      getNextBillNo().then(setInvoiceNo).catch(() => {})
      // Opened from a party's transactions: that party is already chosen.
      if (initialParty) handleSelectParty(initialParty)
    }
  }, [])

  const handleSelectParty = async (party) => {
    setPartyId(party.id)
    setPartyName(party.name)
    const [dues, rates, labours] = await Promise.all([
      getPartyDues(party.id),
      getPartyItemRates(party.id, kind).catch(() => ({})),
      getPartyItemLabour(party.id, kind).catch(() => ({})),
    ])
    setPreviousDues(dues)
    setPartyRates(rates)
    setPartyLabour(labours)
    // Items already on the form take this party's last % and labour too (a
    // piece count already typed is kept).
    setItems((list) =>
      list.map((it) => {
        const key = String(it.name).trim().toLowerCase()
        const pct = rates[key]
        const next = pct == null ? it : { ...it, pct }
        return labours[key] ? { ...next, labour: lastLabour(labours[key], it.labour) } : next
      })
    )
  }

  const handleEditParty = () => {
    setPartyId(null)
    setPartyName('')
    setPreviousDues({ rs: 0, metal: 0 })
    setPartyRates({})
    setPartyLabour({})
  }

  const handleSave = async (andPrint = false) => {
    if (!partyId) return window.alert('Pick a party from the list before saving.')
    if (items.length === 0) return window.alert('Add at least one item before saving.')

    setSaving(true)
    try {
      const payload = {
        partyId,
        billTs: new Date(`${date}T${time}`).getTime(),
        items,
        totals,
        settlement: liveSettlement,
        received,
        remark,
        kind,
        retail,
      }
      if (mode === 'edit') {
        await updateBill(billNo, payload)
        window.alert(`${name} #${billNo} updated.`)
        await loadBill()
        setMode('view')
      } else {
        const savedNo = await saveBill(payload)
        if (andPrint && onSavedPrint) return onSavedPrint(savedNo)
        window.alert(`${name} #${savedNo} saved.`)
        onSaved()
      }
    } catch (e) {
      window.alert(`Could not save: ${e.message}`)
    } finally {
      setSaving(false)
    }
  }

  const cancelEdit = async () => {
    await loadBill()
    setMode('view')
  }

  const readOnly = mode === 'view'

  // Edit trail under an opened sale; refreshed whenever the view is shown again.
  const [editLog, setEditLog] = useState([])
  useEffect(() => {
    if (billNo && mode === 'view') getBillLog(billNo).then(setEditLog).catch(() => {})
  }, [billNo, mode])

  const handleDelete = async () => {
    const ok = await askConfirm({
      title: `Delete ${name.toLowerCase()} #${billNo}?`,
      message: `${partyName}\n\nWarning: its entries are reversed and the party balance is restored. This cannot be undone.`,
    })
    if (!ok) return
    setSaving(true)
    try {
      await deleteBill(billNo)
      onBack()
    } catch (e) {
      window.alert(`Could not delete: ${e.message}`)
      setSaving(false)
    }
  }

  // The item's saved percentage and labour rate prefill the new line.
  // The % prefilled is the one last billed to this party for the item, else the item's default.
  // The labour prefilled is likewise the one last billed to this party for the item.
  const addItem = (master) => {
    const last = partyLabour[master.name.trim().toLowerCase()]
    const labour = last
      ? lastLabour(last)
      : master.rate == null
        ? []
        : master.rateMode === 'piece'
          ? [{ id: createId('labour'), mode: 'piece', rate: master.rate, qty: '', ratePerKg: '' }]
          : [{ id: createId('labour'), mode: 'weight', rate: '', qty: '', ratePerKg: master.rate }]
    setItems((list) => [
      ...list,
      { id: createId('item'), ...(retail ? { retail: true } : {}), name: master.name, qty: '', pct: partyRates[master.name.trim().toLowerCase()] ?? master.pct ?? 100, packaging: [], labour },
    ])
  }

  const updateItem = (id, next) => {
    setItems((list) => list.map((it) => (it.id === id ? next : it)))
  }

  const removeItem = (id) => {
    setItems((list) => list.filter((it) => it.id !== id))
  }

  const openPopup = (kind, itemId) => setPopup({ kind, itemId })
  const closePopup = () => setPopup(null)

  const activeItem = popup?.itemId ? items.find((it) => it.id === popup.itemId) : null

  const showLabour = popup?.kind === 'labour' && activeItem
  const showPackaging = popup?.kind === 'packaging' && activeItem
  const showPase = popup?.kind === 'pase'
  const showMetal = popup?.kind === 'metal'

  if (loading) return <div className="empty">Loading…</div>

  const wt = (n) => `${Math.round((Number(n) || 0) * 100) / 100} g`
  const dueCls = previousDues.rs < 0 || previousDues.metal < 0 ? 'jama' : previousDues.rs > 0 || previousDues.metal > 0 ? 'naam' : ''
  const title = mode === 'new' ? `New ${name.toLowerCase()}` : mode === 'edit' ? `Edit ${name.toLowerCase()}` : `${name} #${invoiceNo}`

  return (
    <div className="page sale-page">
      <TopBar
        title={title}
        billName={name}
        readOnly={readOnly}
        onBack={() => leave(onBack)}
        invoiceNo={mode === 'view' ? '' : invoiceNo}
        date={date}
        onDateChange={setDate}
        time={time}
        onTimeChange={setTime}
      />
      <div className="stage">
        <div className="side-col side-col-left">
          <div className="side-slot">
            {showLabour && (
              <LabourPopup
                side="left"
                initial={labourRows(activeItem)}
                netWt={itemTotals(activeItem).netWt}
                onSave={(labour) => updateItem(activeItem.id, { ...activeItem, labour })}
                onClose={closePopup}
              />
            )}
          </div>
          <div className="side-slot">
            {showPase && (
              <PasePopup
                side="left"
                totals={totals}
                initial={settlement?.mode === 'pase' ? settlement : null}
                onSave={setSettlement}
                onClose={closePopup}
              />
            )}
          </div>
        </div>

        <div className="main-col">
          <section className="card sale-card-section" aria-label="Party">
            <span className="card-label">Party</span>
            <PartySearch readOnly={Boolean(billNo)} value={partyName} onSelect={handleSelectParty} onEdit={handleEditParty} />
            {partyName && (
              <div className="dues-row">
                <span className="muted">Previous dues</span>
                <span className={`pill pill-${dueCls === 'jama' ? 'paid' : dueCls === 'naam' ? 'unpaid' : 'plain'}`}>
                  {dueCls === 'jama' ? 'You owe' : dueCls === 'naam' ? 'Owes' : 'Settled'} Rs {Math.round(Math.abs(previousDues.rs)).toLocaleString('en-IN')} · {wt(Math.abs(previousDues.metal))}
                </span>
              </div>
            )}
          </section>

          <section className="card items-box" aria-label="Items">
            <div className="items-head">
              <span className="items-head-name">Item</span>
              <span>Gross g</span>
              <span>Net g</span>
              <span className="items-head-narrow">%</span>
              <span />
            </div>

            {items.map((item, idx) => (
              <ItemRow
                key={item.id}
                item={item}
                index={idx}
                onChange={(next) => updateItem(item.id, next)}
                onOpenLabour={() => openPopup('labour', item.id)}
                onOpenPackaging={() => openPopup('packaging', item.id)}
                onRemove={() => removeItem(item.id)}
                readOnly={readOnly}
                stock={stockLines[item.id]}
              />
            ))}
            {items.length === 0 && <p className="muted items-empty">No items yet.</p>}

            {!readOnly && <AddItemSearch onAdd={addItem} />}
          </section>

          <section className="card sale-card-section" aria-label="Totals and payment">
            <div className="metal-totals" aria-label="Metal totals">
              <div>
                <span>Gross</span>
                <b>{wt(weights.gross)}</b>
              </div>
              <div>
                <span>Less</span>
                <b>{wt(weights.less)}</b>
              </div>
              <div>
                <span>Net</span>
                <b>{wt(netTotalShown(items, weights.net))}</b>
              </div>
              <div className="metal-totals-silver">
                <span>Silver</span>
                <b>{wt(totals.wt)}</b>
              </div>
            </div>
            <div className="labour-total">
              <span className="muted">Labour</span>
              <b>{fmtRs(totals.rs)}</b>
            </div>
            {kind === 'purchase' && weights.net > 0 && (
              <div className="stock-total">
                <span>{readOnly ? 'Added to stock' : 'Adds to stock on save'}</span>
                <b>+{fmtWt(weights.net)}</b>
              </div>
            )}

            <SettlementSection
              kind={kind}
              readOnly={readOnly}
              totalWeight={totals.wt}
              labourTotal={totals.rs}
              settlement={liveSettlement}
              received={received}
              onReceivedChange={setReceived}
              onOpenPase={() => openPopup('pase')}
              onOpenMetal={() => openPopup('metal')}
              onReopenSettlement={() => openPopup(settlement?.mode === 'pase' ? 'pase' : 'metal')}
              onClearSettlement={() => setSettlement(null)}
            />

            <label className="form-field">
              <span>Remark</span>
              <input
                autoComplete="off"
                placeholder={readOnly ? '' : 'Printed on the receipt'}
                value={remark}
                readOnly={readOnly}
                onChange={(e) => setRemark(e.target.value)}
              />
            </label>
          </section>

          {mode === 'view' && (
            <section className="card sale-card-section">
              <EditLog entries={editLog} />
            </section>
          )}
        </div>

        <div className="side-col side-col-right">
          <div className="side-slot">
            {showPackaging && (
              <PackagingPopup
                side="right"
                initial={activeItem.packaging}
                onSave={(rows) => updateItem(activeItem.id, { ...activeItem, packaging: rows })}
                onClose={closePopup}
              />
            )}
          </div>
          <div className="side-slot">
            {showMetal && (
              <MetalPopup
                side="right"
                totals={totals}
                initial={settlement?.mode === 'metal' ? settlement : null}
                onSave={setSettlement}
                onClose={closePopup}
              />
            )}
          </div>
        </div>
      </div>

      {mode === 'view' ? (
        <div className="form-footer">
          <button type="button" className="btn btn-ghost btn-lg" onClick={onPrint}>
            <IconPrint size={18} /> Bill &amp; print
          </button>
          <button type="button" className="btn btn-dark btn-lg" onClick={() => setMode('edit')}>
            Edit
          </button>
          <button type="button" className="btn btn-danger-soft btn-lg" onClick={handleDelete} disabled={saving}>
            Delete
          </button>
        </div>
      ) : (
        <div className="form-footer">
          {mode === 'edit' ? (
            <button type="button" className="btn btn-ghost btn-lg" onClick={cancelEdit} disabled={saving}>
              Cancel
            </button>
          ) : (
            <button type="button" className="btn btn-ghost btn-lg" onClick={() => handleSave(true)} disabled={saving}>
              <IconPrint size={18} /> Save &amp; print
            </button>
          )}
          <button type="button" className="btn btn-dark btn-lg" onClick={() => handleSave(false)} disabled={saving}>
            {saving ? 'Saving…' : mode === 'edit' ? 'Save changes' : `Save ${name.toLowerCase()}`}
          </button>
        </div>
      )}
    </div>
  )
}

// Screens with the tab bar, and which tab each belongs to.
const TAB_OF = { list: 'sales', transactions: 'ledger', alterParty: 'parties', alterItem: 'parties', stock: 'stock', memory: undefined }
const TAB_SCREEN = { sales: 'list', ledger: 'transactions', parties: 'alterParty', stock: 'stock' }

function Screens() {
  // 'list' | 'new' | 'alterParty' | 'addParty' | 'alterItem' | 'addItem' | { billNo, edit? } to view (or edit) a bill
  const [screen, setScreen] = useState('list')
  // Party picked on the Transactions screen; kept while its sub-screens are open.
  const [txnParty, setTxnParty] = useState(null)
  const [txnRange, setTxnRange] = useState({ from: '', to: '' })
  // Page animation: the new page slides in a little and fades up (from the right
  // going forward, from the left going back, a fade between the tabs).
  const prevScreen = useRef(screen)
  useLayoutEffect(() => {
    const move = pageMove(prevScreen.current, screen)
    prevScreen.current = screen
    if (move == null || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const el = document.querySelector('.shell-main') || document.querySelector('#root > :first-child')
    el?.animate([{ opacity: 0.35, transform: `translateX(${32 * move}px)` }, { opacity: 1, transform: 'none' }], { duration: 230, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' })
  }, [screen])

  const tab = typeof screen === 'string' ? TAB_OF[screen] : undefined
  // The New buttons, shown on Home (HomeActions).
  const newActions = {
    newSale: () => setScreen('new'),
    newPurchase: () => setScreen('newPurchase'),
    retail: () => setScreen('newRetail'),
    paymentIn: () => setScreen({ txn: 'in', party: null }),
    paymentOut: () => setScreen({ txn: 'out', party: null }),
    note: () => setScreen('memory'),
    addParty: () => setScreen('addParty'),
    addItem: () => setScreen('addItem'),
  }
  const inShell = (content) => (
    <Shell tab={tab} onTab={(t) => setScreen(TAB_SCREEN[t])}>
      {content}
    </Shell>
  )

  // The lists refetch every time they mount, so changes show up on return.
  if (screen === 'transactions') {
    return inShell(
      <Transactions
        party={txnParty}
        onPartyChange={setTxnParty}
        range={txnRange}
        onRangeChange={setTxnRange}
        onPrint={() => setScreen({ statement: true, back: 'transactions' })}
        onTxn={(direction, party) => setScreen({ txn: direction, party })}
        onAddSale={(party) => setScreen({ newFor: party })}
        onAddPurchase={(party) => setScreen({ newFor: party, kind: 'purchase' })}
        onPartyInfo={(party) => setScreen({ partyDetail: party.id, back: 'transactions' })}
        onOpenBill={(billNo) => setScreen({ billNo, back: 'transactions' })}
        onOpenTxn={(t) => setScreen({ txn: t.kind === 'txn_in' ? 'in' : 'out', party: { id: t.partyId, name: t.partyName }, txnId: t.id })}
      />
    )
  }
  if (screen.txn) {
    const back = screen.back || (screen.party ? 'transactions' : 'list')
    return (
      <TransactionForm
        direction={screen.txn}
        party={screen.party}
        txnId={screen.txnId}
        onBack={() => setScreen(back)}
        onDone={() => setScreen(back)}
        // The voucher preview; back returns to the open transaction, or after a
        // save to where Done would go (an edit gives the transaction a new id).
        onView={(id, { saved } = {}) => setScreen({ txnPreview: id, back: saved ? back : screen })}
      />
    )
  }
  if (screen.txnPreview) {
    return <TxnPreview txnId={screen.txnPreview} onBack={() => setScreen(screen.back || 'list')} />
  }
  if (screen.balance) {
    return <Balance partyId={screen.balance} onBack={() => setScreen(screen.back || 'list')} />
  }
  if (screen.owed) {
    return <Owed side={screen.owed} onBack={() => setScreen('list')} onOpenParty={(p) => setScreen({ partyDetail: p.id, back: { owed: screen.owed } })} />
  }
  if (screen === 'stock') {
    return inShell(<Stock onOpen={(name) => setScreen({ stockItem: name })} onAdjust={() => setScreen({ stockAdjust: true, back: 'stock' })} />)
  }
  if (screen.stockItem) {
    const here = { stockItem: screen.stockItem }
    return (
      <StockItem
        name={screen.stockItem}
        onBack={() => setScreen('stock')}
        onAdjust={(name) => setScreen({ stockAdjust: true, name, back: here })}
        onOpenBill={(billNo) => setScreen({ billNo, back: here })}
      />
    )
  }
  if (screen.stockAdjust) {
    return (
      <StockAdjust
        name={screen.name}
        onBack={() => setScreen(screen.back || 'stock')}
        onDone={(name) => setScreen(screen.name ? screen.back : { stockItem: name })}
      />
    )
  }
  if (screen === 'memory') {
    return inShell(<Memory onItems={() => setScreen('alterItem')} onLiveBhav={() => setScreen('liveBhav')} onSettings={() => setScreen({ settings: true, back: 'memory' })} />)
  }
  if (screen === 'settings' || screen.settings) {
    return inShell(<Settings
        section={screen.section}
        onOpen={(section) => setScreen({ settings: true, section, back: screen })}
        onBack={() => setScreen(screen.back || 'list')}
        onRestored={() => setScreen('list')}
      />)
  }
  if (screen === 'liveBhav') {
    return <LiveBhav onBack={() => setScreen('list')} />
  }
  if (screen === 'alterParty') {
    return inShell(
      <AlterParty
        onAdd={() => setScreen('addParty')}
        onOpen={(p) => setScreen({ partyDetail: p.id })}
        onSwitch={(to) => setScreen(to === 'items' ? 'alterItem' : 'alterParty')}
      />
    )
  }
  if (screen === 'addParty') {
    return <AddParty onBack={() => setScreen('alterParty')} onDone={() => setScreen('alterParty')} />
  }
  if (screen.partyDetail) {
    // Opened from To collect / To pay: back returns there (kept through its sub-screens).
    const here = { partyDetail: screen.partyDetail, back: screen.back }
    return (
      <PartyDetail
        partyId={screen.partyDetail}
        onBack={() => setScreen(screen.back || 'alterParty')}
        onDone={() => setScreen(screen.back || 'alterParty')}
        onSale={(party) => setScreen({ newFor: party, back: here })}
        onPurchase={(party) => setScreen({ newFor: party, kind: 'purchase', back: here })}
        onPrintBalance={() => setScreen({ balance: screen.partyDetail, back: here })}
        onOpenBill={(billNo) => setScreen({ billNo, back: here })}
        onOpenTxn={(t) => setScreen({ txn: t.kind === 'txn_in' ? 'in' : 'out', party: { id: t.partyId, name: t.partyName }, txnId: t.id, back: here })}
        onTxn={(direction, party) => setScreen({ txn: direction, party, back: here })}
        onStatement={(party) => {
          setTxnParty(party)
          setScreen({ statement: true, back: here })
        }}
      />
    )
  }
  if (screen === 'alterItem') {
    return inShell(
      <AlterItems
        onAdd={() => setScreen('addItem')}
        onOpen={(item) => setScreen({ itemDetail: item })}
        onSwitch={(to) => setScreen(to === 'items' ? 'alterItem' : 'alterParty')}
      />
    )
  }
  if (screen === 'addItem') {
    return <AddItem onBack={() => setScreen('alterItem')} onDone={() => setScreen('alterItem')} />
  }
  if (screen.itemDetail) {
    return <ItemDetail item={screen.itemDetail} onBack={() => setScreen('alterItem')} onDone={() => setScreen('alterItem')} />
  }
  if (screen === 'list') {
    return inShell(
      <SaleList
        actions={newActions}
        onOwed={(side) => setScreen({ owed: side })}
        onSettings={() => setScreen('settings')}
      />
    )
  }
  if (screen.statement) {
    return <Statement party={txnParty} range={txnRange} onBack={() => setScreen(screen.back || 'transactions')} />
  }
  if (screen.estimate) {
    return <Estimate billNo={screen.estimate} onBack={() => setScreen(screen.back || 'list')} />
  }
  const afterSale = screen.back || (screen.newFor ? 'transactions' : 'list')
  // 'new' / 'newPurchase' / 'newRetail' / { newFor, kind? } start a bill; { billNo } opens one.
  const fresh = screen === 'new' || screen === 'newPurchase' || screen === 'newRetail' || Boolean(screen.newFor)
  const newKind = screen === 'newPurchase' || screen.kind === 'purchase' ? 'purchase' : 'sale'
  const newRetail = screen === 'newRetail'
  return (
    <SaleForm
      key={fresh ? `new-${newKind}-${newRetail ? 'retail' : ''}-${screen.newFor?.id ?? ''}` : screen.billNo}
      billNo={fresh ? undefined : screen.billNo}
      kind={newKind}
      retail={newRetail}
      startEditing={!fresh && screen.edit}
      initialParty={screen.newFor}
      onPrint={() => setScreen({ estimate: screen.billNo, back: screen })}
      onBack={() => setScreen(afterSale)}
      onSaved={() => setScreen(screen.newFor ? afterSale : 'list')}
      onSavedPrint={(billNo) => setScreen({ estimate: billNo, back: screen.newFor ? afterSale : 'list' })}
    />
  )
}

// A party's last labour rows for an item as fresh form rows; a piece count
// already typed on the line (same row, per piece) is kept.
function lastLabour(rows, current = []) {
  return rows.map((l, i) => ({
    ...l,
    id: createId('labour'),
    qty: l.mode === 'piece' && current[i]?.mode === 'piece' ? current[i].qty ?? '' : '',
  }))
}

export default function App() {
  // Look for the receipt printer in the background, so Print is instant later.
  useEffect(() => {
    warmUpPrinter()
  }, [])

  return (
    <>
      <Screens />
      <ConfirmHost />
    </>
  )
}
