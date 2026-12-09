import { useEffect, useState } from 'react'
import { leave, useChanged, useLeaveGuard } from '../leaveGuard'
import PageHeader from './PageHeader'
import { askConfirm } from './ConfirmHost'
import { deleteParty, getItems, getParty, getPartyItemRates, getTransactions, updateParty } from '../api'
import { gramsText, kindLabel, money, sideText } from '../txn'
import { IconBag, IconChevron, IconDoc, IconIn, IconOut, IconPrint, IconReceipt } from './Icons'
import { initials } from './Transactions'

const isNumber = (v) => v === '' || Number.isFinite(Number(v))
const sideCls = (n) => (n < 0 ? 'jama' : n > 0 ? 'naam' : '')
const sideWord = (n) => (n < 0 ? 'Jama · you owe' : n > 0 ? 'Naam · owes you' : 'Settled')
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const dayMonth = (ts) => {
  const d = new Date(ts)
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`
}

// A party opened from the Parties tab: balance, quick actions, last rates and
// recent entries; Edit changes the name, description and the opening cash and metal.
// onOpenBill(billNo) / onOpenTxn(entry): a Recent entry was clicked.
// onPrintBalance(): the print button beside the name (balance slip preview).
export default function PartyDetail({ partyId, onBack, onDone, onSale, onPurchase, onTxn, onStatement, onOpenBill, onOpenTxn, onPrintBalance }) {
  const [mode, setMode] = useState('view') // view | edit
  const [loading, setLoading] = useState(true)
  const [info, setInfo] = useState(null)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [cash, setCash] = useState('')
  const [metal, setMetal] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  // Unsaved changes: back asks before leaving (leaveGuard.js).
  useLeaveGuard(useChanged(mode === 'edit', { name, description, cash, metal }))
  const [rates, setRates] = useState({})
  // Last rates billed: always starts collapsed; click the header to show them.
  const [ratesOpen, setRatesOpen] = useState(false)
  const [recent, setRecent] = useState([])
  const [itemNames, setItemNames] = useState({}) // lower-case name -> name as typed in Items
  const readOnly = mode === 'view'

  const load = async () => {
    const p = await getParty(partyId)
    setInfo(p)
    setName(p.name)
    setDescription(p.description)
    setCash(p.openingCash ? String(p.openingCash) : '')
    setMetal(p.openingMetal ? String(p.openingMetal) : '')
  }

  useEffect(() => {
    load()
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false))
    getPartyItemRates(partyId).then(setRates).catch(() => {})
    getItems()
      .then((list) => setItemNames(Object.fromEntries(list.map((i) => [i.name.trim().toLowerCase(), i.name]))))
      .catch(() => {})
    getTransactions({ partyId })
      .then((r) => setRecent(r.slice(0, 5)))
      .catch(() => {})
  }, [])

  const save = async () => {
    if (!name.trim()) return setError('Name is required.')
    if (!isNumber(cash) || !isNumber(metal)) return setError('Cash and metal must be numbers.')
    setError('')
    setSaving(true)
    try {
      await updateParty(partyId, { name, description, openingCash: cash, openingMetal: metal })
      await load()
      setMode('view')
    } catch (e) {
      setError(e.message)
    } finally {
      setSaving(false)
    }
  }

  const remove = async () => {
    if (info.bills || info.txns) {
      const parts = [info.bills && `${info.bills} bill${info.bills > 1 ? 's' : ''}`, info.txns && `${info.txns} transaction${info.txns > 1 ? 's' : ''}`].filter(Boolean)
      return setError(`This party still has ${parts.join(' and ')}. Delete ${parts.length > 1 ? 'those' : 'it'} first.`)
    }
    const ok = await askConfirm({
      title: `Delete ${info.name}?`,
      message: 'Warning: the party and its opening balance are removed from the lists. This cannot be undone.',
    })
    if (!ok) return
    setSaving(true)
    try {
      await deleteParty(partyId)
      onDone()
    } catch (e) {
      setError(e.message)
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div className="page">
        <PageHeader title="Party" onBack={() => leave(onBack)} />
        <p className="empty">{error || 'Loading…'}</p>
      </div>
    )
  }

  const party = { id: partyId, name: info.name }
  const rateList = Object.entries(rates).slice(0, 6)

  if (!readOnly) {
    return (
      <div className="page">
        <PageHeader title={`Edit ${info.name}`} onBack={() => leave(onBack)} />
        <div className="page-body formpage">
          <div className="card form-card">
            <label className="form-field">
              <span>Name</span>
              <input autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} />
            </label>
            <label className="form-field">
              <span>Description</span>
              <input autoComplete="off" value={description} onChange={(e) => setDescription(e.target.value)} />
            </label>
            <label className="form-field">
              <span>Opening cash (Rs)</span>
              <input autoComplete="off" type="number" value={cash} onChange={(e) => setCash(e.target.value)} />
            </label>
            <label className="form-field">
              <span>Opening metal (g)</span>
              <input autoComplete="off" type="number" value={metal} onChange={(e) => setMetal(e.target.value)} />
            </label>
            <p className="form-hint">Changing the opening balance changes the current balance by the same amount.</p>
          </div>
          {error && <p className="form-error">{error}</p>}
        </div>
        <div className="form-footer">
          <button
            type="button"
            className="btn btn-ghost btn-lg"
            disabled={saving}
            onClick={async () => {
              setError('')
              await load()
              setMode('view')
            }}
          >
            Cancel
          </button>
          <button type="button" className="btn btn-dark btn-lg" onClick={save} disabled={saving}>
            {saving ? 'Saving…' : 'Save changes'}
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="page">
      <PageHeader title="" onBack={() => leave(onBack)}>
        <button type="button" className="btn btn-ghost btn-pill" onClick={() => setMode('edit')}>
          Edit
        </button>
      </PageHeader>
      <div className="page-body">
        <section className="party-hero">
          <span className={`avatar avatar-lg avatar-${sideCls(info.cash || info.metal) || 'plain'}`}>{initials(info.name)}</span>
          <div>
            <h1>{info.name}</h1>
            {info.description && <span>{info.description}</span>}
          </div>
          {onPrintBalance && (
            <button type="button" className="btn btn-ghost btn-pill party-print" onClick={onPrintBalance} title="Print balance">
              <IconPrint size={18} /> Balance
            </button>
          )}
        </section>

        <section className="owed-grid" aria-label="Balance">
          <div className="owed-tile">
            <span>Cash</span>
            <b className={`big ${sideCls(info.cash)}`}>Rs {money(info.cash)}</b>
            <small className={sideCls(info.cash)}>{sideWord(info.cash)}</small>
          </div>
          <div className="owed-tile">
            <span>Silver</span>
            <b className={`big ${sideCls(info.metal)}`}>{gramsText(info.metal)}</b>
            <small className={sideCls(info.metal)}>{sideWord(info.metal)}</small>
          </div>
        </section>

        <div className="quick-grid">
          <button type="button" className="quick quick-dark" onClick={() => onSale(party)}>
            <IconReceipt size={20} />
            Sale
          </button>
          <button type="button" className="quick" onClick={() => onPurchase?.(party)}>
            <IconBag size={20} />
            Purchase
          </button>
          <button type="button" className="quick" onClick={() => onTxn('in', party)}>
            <span className="jama">
              <IconIn size={20} />
            </span>
            In
          </button>
          <button type="button" className="quick" onClick={() => onTxn('out', party)}>
            <span className="naam">
              <IconOut size={20} />
            </span>
            Out
          </button>
          <button type="button" className="quick" onClick={() => onStatement(party)}>
            <IconDoc size={20} />
            Statement
          </button>
        </div>

        {rateList.length > 0 && (
          <section className="card info-card">
            <button type="button" className="collapse-head" aria-expanded={ratesOpen} onClick={() => setRatesOpen((o) => !o)}>
              <span className="card-label">Last rates billed · {rateList.length}</span>
              <span className={`collapse-chev ${ratesOpen ? 'chev-open' : ''}`}>
                <IconChevron size={18} />
              </span>
            </button>
            {ratesOpen && rateList.map(([item, pct]) => (
              <div className="info-row" key={item}>
                <span>{itemNames[item] || item}</span>
                <b>{pct}%</b>
              </div>
            ))}
          </section>
        )}

        <section className="card info-card">
          <span className="card-label">Recent</span>
          {recent.length === 0 && <span className="muted">No entries yet.</span>}
          {recent.map((t) => {
            // A sale / purchase opens its bill; a Transaction In / Out opens the transaction.
            const open = t.billNo
              ? () => onOpenBill?.(t.billNo)
              : t.kind === 'txn_in' || t.kind === 'txn_out'
                ? () => onOpenTxn?.(t)
                : undefined
            const purchase = t.billKind === 'purchase'
            const Row = open ? 'button' : 'div'
            return (
              <Row type={open ? 'button' : undefined} className={`entry-row ${open ? 'entry-row-link' : ''}`} key={`${t.id}-${t.kind}`} onClick={open}>
                <span className="entry-head">
                  <b>{kindLabel(t)}</b>
                  <span className="muted">{dayMonth(t.ts)}</span>
                  {open && <IconChevron size={16} />}
                </span>
                {t.remark && <i className="entry-remark">{t.remark}</i>}
                <span className="entry-grid">
                  <span>
                    <small>Cash</small>
                    <b className={sideCls(t.cash || 0)}>{t.cash != null ? `Rs ${money(t.cash)} ${sideText(t.cash)}` : '—'}</b>
                    {t.received != null && (
                      <small className={purchase ? 'naam' : 'jama'}>
                        {purchase ? 'Paid' : 'Received'} Rs {money(t.received)}
                      </small>
                    )}
                  </span>
                  <span>
                    <small>Metal</small>
                    <b className={sideCls(t.metal || 0)}>{t.metal != null ? `${gramsText(t.metal)} ${sideText(t.metal)}` : '—'}</b>
                  </span>
                </span>
                {(t.cashAfter != null || t.metalAfter != null) && (
                  <small className="muted">
                    Balance after:{t.cashAfter != null ? ` Rs ${money(t.cashAfter)} ${sideText(t.cashAfter)}` : ''}
                    {t.cashAfter != null && t.metalAfter != null ? ' ·' : ''}
                    {t.metalAfter != null ? ` ${gramsText(t.metalAfter)} ${sideText(t.metalAfter)}` : ''}
                  </small>
                )}
              </Row>
            )
          })}
          <p className="form-hint">
            Opening balance: Rs {money(info.openingCash || 0)} · {gramsText(info.openingMetal || 0)}
          </p>
        </section>

        {error && <p className="form-error">{error}</p>}
        <button type="button" className="btn btn-danger-soft btn-lg" onClick={remove} disabled={saving}>
          Delete party…
        </button>
      </div>
    </div>
  )
}
