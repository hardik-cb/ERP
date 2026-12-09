import { useEffect, useState } from 'react'
import { leave, useChanged, useLeaveGuard } from '../leaveGuard'
import PageHeader from './PageHeader'
import { IconPrint } from './Icons'
import EditLog from './EditLog'
import TxnMetalPopup from './TxnMetalPopup'
import PartySearch from './PartySearch'
import { askConfirm } from './ConfirmHost'
import { addTransaction, deleteTransaction, getPartyDues, getTransaction, getTransactionLog, updateTransaction } from '../api'
import { printTransaction } from '../printer'

// <input type=date> / <input type=time> values (local time) <-> Date.
const pad2 = (n) => String(n).padStart(2, '0')
const dateInput = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
const timeInput = (d) => `${pad2(d.getHours())}:${pad2(d.getMinutes())}`
const withDate = (d, v) => {
  const [y, m, day] = v.split('-').map(Number)
  const x = new Date(d)
  x.setFullYear(y, m - 1, day)
  return x
}
const withTime = (d, v) => {
  const [h, min] = v.split(':').map(Number)
  const x = new Date(d)
  x.setHours(h, min, 0, 0)
  return x
}
import { transactionEffect, groupIN } from '../calc'
import { createId } from '../id'
import { gramsText, money, sideText } from '../txn'

const isNumber = (v) => v === '' || (Number.isFinite(Number(v)) && Number(v) >= 0)
const round = (n) => Math.round(Number(n) || 0)
const EMPTY_METAL = { rows: [], katnaOn: false, katnaWt: '', rate: '' }

// "100g fine · bhav katna 20g @ Rs 228000 = Rs 4,560", or '' when no metal was entered.
function metalSummary(m, direction) {
  const fx = transactionEffect({ direction, rows: m.rows, katnaWt: m.katnaOn ? m.katnaWt : 0, rate: m.rate })
  const parts = []
  if (fx.fine) parts.push(`${round(fx.fine)}g fine`)
  if (fx.katna) parts.push(`bhav katna ${fx.katna}g @ Rs ${groupIN(round(m.rate))}/kg = Rs ${round(fx.value).toLocaleString('en-IN')}`)
  return parts.join(' · ')
}

// direction 'in': the party pays or hands over, so their balance is deducted.
// direction 'out': the shop pays or hands over, so it is added to their balance.
// Metal is entered in a popup (weight x tunch rows and/or Bhav katna).
// With txnId it opens that saved transaction read-only, with Edit and Delete.
export default function TransactionForm({ direction, party: fixedParty, txnId, onBack, onDone }) {
  // Opened from a party's transactions the party is fixed; opened as Payment In/Out
  // (fixedParty null) it is picked here.
  const [picked, setPicked] = useState(null)
  const party = fixedParty || picked
  const [mode, setMode] = useState(txnId ? 'view' : 'new') // new | view | edit
  const [txnNo, setTxnNo] = useState(null) // the saved transaction's number (#)
  const [loading, setLoading] = useState(Boolean(txnId))
  const [cash, setCash] = useState('')
  const [remark, setRemark] = useState('')
  const [when, setWhen] = useState(() => new Date()) // the transaction's date and time
  const [metal, setMetal] = useState(EMPTY_METAL)
  const [popup, setPopup] = useState(false)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  // Unsaved changes: back asks before leaving (leaveGuard.js).
  useLeaveGuard(useChanged(!loading && mode !== 'view', { picked: picked?.id ?? null, cash, remark, when: String(when), metal }))
  const [printState, setPrintState] = useState('') // '' | 'finding' | 'printing' | 'done' | error text
  const isIn = direction === 'in'
  const readOnly = mode === 'view'
  const [editLog, setEditLog] = useState([])
  const summary = metalSummary(metal, direction)

  // The party's cash and metal right now, and (while editing) what they become after this transaction.
  const [dues, setDues] = useState(null)
  const [saved, setSaved] = useState({ cash: 0, metal: 0 }) // effect of the saved version, when editing
  useEffect(() => {
    if (!party) return setDues(null)
    getPartyDues(party.id).then(setDues).catch(() => {})
  }, [party?.id])
  const fx = transactionEffect({ direction, cash, rows: metal.rows, katnaWt: metal.katnaOn ? metal.katnaWt : 0, rate: metal.rate })
  const after =
    dues && !readOnly && (fx.cashPaid || fx.fine || fx.katna)
      ? { cash: dues.rs - saved.cash + fx.cashDelta, metal: dues.metal - saved.metal + fx.metalDelta }
      : null

  const load = async () => {
    const t = await getTransaction(txnId)
    setTxnNo(t.txnNo ?? null)
    const d = t.detail
    const rows = (d.rows || []).map((r) => ({ id: createId('metalrow'), wt: String(r.wt), tunch: String(r.tunch) }))
    if (!rows.length && d.metal) rows.push({ id: createId('metalrow'), wt: String(d.metal), tunch: '100' })
    const e = transactionEffect({ direction, cash: d.cash, rows: d.rows, metal: d.metal, katnaWt: d.katnaWt, rate: d.rate })
    setSaved({ cash: e.cashDelta, metal: e.metalDelta })
    setCash(d.cash ? String(d.cash) : '')
    setRemark(d.remark || '')
    setWhen(new Date(t.ts))
    setMetal({ rows, katnaOn: d.katnaWt > 0, katnaWt: d.katnaWt ? String(d.katnaWt) : '', rate: d.rate || '' })
  }

  useEffect(() => {
    if (!txnId) return
    load()
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false))
  }, [])

  // Edit trail under an opened transaction; refreshed whenever the view is shown again.
  useEffect(() => {
    if (txnId && mode === 'view') getTransactionLog(txnId).then(setEditLog).catch(() => {})
  }, [txnId, mode])

  const payload = () => ({
    cash,
    rows: metal.rows,
    katnaWt: metal.katnaOn ? metal.katnaWt : '',
    rate: metal.katnaOn ? metal.rate : '',
    remark,
    ts: when.getTime(),
  })

  const save = async () => {
    if (!party) return setError('Select a party first.')
    if (!(when.getTime() > 0) || when > new Date()) return setError('Pick a date and time (not in the future).')
    if (!isNumber(cash)) return setError('Enter positive numbers only.')
    const fx = transactionEffect({ direction, cash, rows: metal.rows, katnaWt: metal.katnaOn ? metal.katnaWt : 0, rate: metal.rate })
    if (!fx.cashPaid && !fx.fine && !fx.katna) return setError('Enter a cash or metal amount.')
    setError('')
    setSaving(true)
    try {
      const { id } =
        mode === 'edit' ? await updateTransaction(txnId, payload()) : await addTransaction({ partyId: party.id, direction, ...payload() })
      const wantPrint = await askConfirm({
        title: mode === 'edit' ? 'Transaction updated' : `${isIn ? 'Transaction In' : 'Transaction Out'} saved`,
        message: "Print a receipt on the shop's printer?",
        confirmLabel: 'Print',
        cancelLabel: 'Done',
        tone: 'primary',
      })
      if (wantPrint && id) {
        try {
          await print(id)
        } catch (e) {
          window.alert(`Saved, but could not print: ${e.message}`)
        }
      }
      onDone()
    } catch (e) {
      setError(e.message)
    } finally {
      setSaving(false)
    }
  }

  const remove = async () => {
    const what = [Number(cash) && `Rs ${cash}`, summary].filter(Boolean).join(' and ')
    const effect = isIn ? 'added back to what they owe' : 'deducted from what they owe'
    const ok = await askConfirm({
      title: `Delete ${isIn ? 'Transaction In' : 'Transaction Out'}?`,
      message: `${what} for ${party.name}\n\nWarning: its effect will be reversed (${isIn ? 'what was received is' : 'what was given is'} ${effect}). This cannot be undone.`,
    })
    if (!ok) return
    setSaving(true)
    try {
      await deleteTransaction(txnId)
      onDone()
    } catch (e) {
      setError(e.message)
      setSaving(false)
    }
  }

  // Straight to the shop's receipt printer (80 mm), with the party's balance before and after.
  const print = async (id) => {
    setPrintState('printing')
    try {
      await printTransaction(await getTransaction(id), setPrintState)
      setPrintState('done')
      setTimeout(() => setPrintState((s) => (s === 'done' ? '' : s)), 3000)
    } catch (e) {
      setPrintState('')
      throw e
    }
  }
  const printSaved = () => print(txnId).catch((e) => setError(e.message || 'Could not print'))
  const printing = printState === 'finding' || printState === 'printing'
  const printLabel =
    printState === 'finding' ? 'FINDING PRINTER…' : printState === 'printing' ? 'PRINTING…' : printState === 'done' ? 'PRINTED' : 'PRINT'

  const cancelEdit = async () => {
    setError('')
    await load()
    setMode('view')
  }

  if (loading) return <div className="page"><PageHeader title="Transaction" onBack={() => leave(onBack)} /><p className="empty">Loading…</p></div>

  const title = fixedParty || txnId ? `${isIn ? 'Transaction In' : 'Transaction Out'}${txnNo ? ` #${txnNo}` : ''}` : isIn ? 'Payment In' : 'Payment Out'
  const sideCls = (n) => (n < 0 ? 'jama' : n > 0 ? 'naam' : '')

  return (
    <div className="page">
      <PageHeader title={title} onBack={() => leave(onBack)}>
        <span className={`pill ${isIn ? 'pill-paid' : 'pill-unpaid'}`}>{isIn ? 'Received' : 'Given'}</span>
      </PageHeader>
      <div className="page-body formpage">
        <section className="card form-card">
          <div className="form-field">
            <span>Party</span>
            {fixedParty ? (
              <input value={fixedParty.name} readOnly />
            ) : (
              <PartySearch value={picked?.name || ''} onSelect={setPicked} onEdit={() => setPicked(null)} />
            )}
          </div>
          <div className="txn-form-when">
            <label className="form-field">
              <span>Date</span>
              <input
                type="date"
                value={dateInput(when)}
                max={dateInput(new Date())}
                onChange={(e) => e.target.value && setWhen(withDate(when, e.target.value))}
                disabled={readOnly}
              />
            </label>
            <label className="form-field">
              <span>Time</span>
              <input type="time" value={timeInput(when)} onChange={(e) => e.target.value && setWhen(withTime(when, e.target.value))} disabled={readOnly} />
            </label>
          </div>
          <div className="owed-grid owed-grid-inner">
            <div className="owed-tile owed-tile-field">
              <span>Cash now</span>
              <b className={dues ? sideCls(dues.rs) : ''}>{dues ? `Rs ${money(dues.rs)} ${sideText(dues.rs)}` : '…'}</b>
              {after && <small>After Rs {money(after.cash)} {sideText(after.cash)}</small>}
            </div>
            <div className="owed-tile owed-tile-field">
              <span>Metal now</span>
              <b className={dues ? sideCls(dues.metal) : ''}>{dues ? `${gramsText(dues.metal)} ${sideText(dues.metal)}` : '…'}</b>
              {after && <small>After {gramsText(after.metal)} {sideText(after.metal)}</small>}
            </div>
          </div>
        </section>

        <section className="card form-card">
          <label className="form-field">
            <span>{isIn ? 'Cash received' : 'Cash given'}</span>
            <span className="money-input">
              <span>Rs</span>
              <input
                autoFocus={mode === 'new'}
                autoComplete="off"
                type="number"
                min="0"
                inputMode="decimal"
                value={cash}
                readOnly={readOnly}
                onChange={(e) => setCash(e.target.value)}
              />
            </span>
          </label>
        </section>

        <section className="card form-card">
          <div className="form-field">
            <span>{isIn ? 'Metal received' : 'Metal given'}</span>
            <button type="button" className="txn-metal-btn" onClick={() => setPopup(true)} disabled={readOnly}>
              <span>{summary || (readOnly ? 'No metal' : 'Add metal — weight × tunch, bhav katna')}</span>
              {!readOnly && <b>{summary ? 'Edit' : 'Add'}</b>}
            </button>
          </div>
        </section>

        <section className="card form-card">
          <label className="form-field">
            <span>Remark</span>
            <input autoComplete="off" value={remark} readOnly={readOnly} placeholder={readOnly ? '' : 'Optional note'} onChange={(e) => setRemark(e.target.value)} />
          </label>
        </section>

        {!readOnly && (
          <p className="form-hint">
            {isIn
              ? 'Received from the party: cash and metal are deducted from what they owe. Bhav katna settles some grams at the bhav — those grams are deducted from the metal owed and their value is added to the cash owed, unless you also enter it as Cash above.'
              : 'Given to the party: cash and metal are added to what they owe. Bhav katna settles some grams at the bhav — those grams are added to the metal owed and their value is deducted from the cash owed, unless you also enter it as Cash above.'}
          </p>
        )}
        {error && <p className="form-error">{error}</p>}

        {mode === 'view' && (
          <div className="card form-card">
            <EditLog entries={editLog} />
          </div>
        )}
      </div>

      {mode === 'view' ? (
        <div className="form-footer">
          <button type="button" className="btn btn-ghost btn-lg" onClick={printSaved} disabled={printing}>
            <IconPrint size={18} /> {printLabel === 'PRINT' ? 'Print' : printLabel.charAt(0) + printLabel.slice(1).toLowerCase()}
          </button>
          <button type="button" className="btn btn-dark btn-lg" onClick={() => setMode('edit')}>
            Edit
          </button>
          <button type="button" className="btn btn-danger-soft btn-lg" onClick={remove} disabled={saving}>
            Delete
          </button>
        </div>
      ) : (
        <div className="form-footer">
          {mode === 'edit' && (
            <button type="button" className="btn btn-ghost btn-lg" onClick={cancelEdit} disabled={saving}>
              Cancel
            </button>
          )}
          <button type="button" className="btn btn-dark btn-lg" onClick={save} disabled={saving}>
            {printing ? printLabel.charAt(0) + printLabel.slice(1).toLowerCase() : saving ? 'Saving…' : mode === 'edit' ? 'Save changes' : 'Save'}
          </button>
        </div>
      )}

      {popup && <TxnMetalPopup direction={direction} initial={metal} onSave={setMetal} onClose={() => setPopup(false)} />}
    </div>
  )
}
