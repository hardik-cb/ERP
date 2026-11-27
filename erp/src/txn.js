import { metalRowNetWeight, transactionEffect } from './calc'

// Shared wording for ledger entries (Transactions list and the printed statement).

export function kindLabel(t) {
  const no = t.billNo ? ` #${t.billNo}` : ''
  switch (t.kind) {
    case 'bill':
      return `Sale${no}`
    case 'received':
      return `Received on sale${no}`
    case 'edit_bill':
      return `Sale${no} (edited)`
    case 'edit_received':
      return `Received on sale${no} (edited)`
    case 'edit_reversal':
      return `Sale${no} edit reversed`
    case 'delete_reversal':
      return `Sale${no} deleted`
    case 'opening':
      return 'Opening balance'
    case 'txn_in':
      return t.voided ? 'Transaction In (reversed)' : 'Transaction In'
    case 'txn_out':
      return t.voided ? 'Transaction Out (reversed)' : 'Transaction Out'
    case 'txn_edit_reversal':
      return 'Transaction edit reversed'
    case 'txn_delete_reversal':
      return 'Transaction deleted'
    default:
      return t.kind
  }
}

// ---- Transaction date -------------------------------------------------------

const sameDay = (a, b) => {
  const x = new Date(a)
  const y = new Date(b)
  return x.getFullYear() === y.getFullYear() && x.getMonth() === y.getMonth() && x.getDate() === y.getDate()
}

// The saved time of a Transaction In/Out for the day picked on its form: the
// original time when the day was not changed (editing), now for today, else that
// day at the current time of day (so entries of one day keep their order).
export function txnTimestamp(day, originalTs) {
  if (originalTs != null && sameDay(day, originalTs)) return originalTs
  const now = new Date()
  if (sameDay(day, now)) return now.getTime()
  const d = new Date(day)
  d.setHours(now.getHours(), now.getMinutes(), now.getSeconds(), now.getMilliseconds())
  return d.getTime()
}

// ---- Printed statement ------------------------------------------------------

const pad2 = (n) => String(n).padStart(2, '0')
export const fmtDMY = (ts) => {
  const d = new Date(ts)
  return `${pad2(d.getDate())}-${pad2(d.getMonth() + 1)}-${d.getFullYear()}`
}
export const fmtClock = (ts) => {
  const d = new Date(ts)
  return `${pad2(d.getHours() % 12 || 12)}:${pad2(d.getMinutes())} ${d.getHours() >= 12 ? 'PM' : 'AM'}`
}
export const money = (n) => Math.round(Math.abs(Number(n) || 0)).toLocaleString('en-IN')
export const gramsText = (n) => `${Math.round(Math.abs(Number(n) || 0) * 1000) / 1000}g`
// Positive = the party owes the shop (Naam), negative = the shop owes the party (Jama).
export const sideText = (n) => (n < 0 ? 'Jama' : 'Naam')

// Rows come newest first (as listed); a statement reads oldest first. Totals
// split what raised the party's balance (Naam) from what lowered it (Jama).
export function summarize(rows) {
  const ordered = [...rows].reverse()
  const t = { naamCash: 0, jamaCash: 0, naamMetal: 0, jamaMetal: 0 }
  for (const r of ordered) {
    if (r.cash != null) r.cash > 0 ? (t.naamCash += r.cash) : (t.jamaCash -= r.cash)
    if (r.metal != null) r.metal > 0 ? (t.naamMetal += r.metal) : (t.jamaMetal -= r.metal)
  }
  return { rows: ordered, ...t }
}

// Header lines and the saved file name: <party or All parties>-<period>.
export function statementInfo({ partyName, from, to }) {
  const who = partyName || 'All parties'
  const period =
    from || to ? `${from ? fmtDMY(from) : 'Start'} to ${to ? fmtDMY(to) : fmtDMY(Date.now())}` : 'All dates'
  return { who, period, fileName: `${who}-${period.replace(/ to /, '-to-')}`.replace(/[\\/:*?"<>|]/g, '').trim() }
}

// ---- Transaction In/Out detail (cash, metal rows, bhav katna) -----------------


const TXN_LABEL = { txn_in: 'Transaction In', txn_out: 'Transaction Out', opening: 'Opening balance' }

// What was typed on a saved Transaction In/Out, in words: "Rs 1,000 cash · 100g fine · bhav katna 20g @ Rs 228,000/kg".
export function describeDetail(d) {
  const fx = transactionEffect({ direction: 'in', cash: d.cash, rows: d.rows, metal: d.metal, katnaWt: d.katnaWt, rate: d.rate })
  const parts = []
  if (fx.cashPaid) parts.push(`Rs ${money(fx.cashPaid)} cash`)
  if (fx.fine) parts.push(`${gramsText(fx.fine)} fine`)
  if (fx.katna) parts.push(`bhav katna ${gramsText(fx.katna)} @ Rs ${money(d.rate)}/kg`)
  return parts.join(' · ')
}

// Rows of a printed Transaction In/Out voucher between Prev Bal and Final Balance.
// cash / metal are the signed changes to what the party owes (null = not affected).
export function txnLines(item) {
  const d = item.detail
  if (!d) return [{ label: TXN_LABEL[item.kind], cash: item.cash, metal: item.metal }]
  const direction = item.kind === 'txn_in' ? 'in' : 'out'
  const sign = direction === 'in' ? -1 : 1
  const word = direction === 'in' ? 'received' : 'given'
  const fx = transactionEffect({ direction, cash: d.cash, rows: d.rows, metal: d.metal, katnaWt: d.katnaWt, rate: d.rate })
  const lines = []
  if (fx.cashPaid) lines.push({ label: `Cash ${word}`, cash: sign * fx.cashPaid, metal: null })
  // Each metal row as handed over: weight x tunch = fine.
  const rows = (d.rows || []).filter((r) => Number(r.wt))
  const n = (v) => String(Math.round((Number(v) || 0) * 100) / 100)
  if (rows.length) {
    for (const r of rows) {
      const fine = metalRowNetWeight(r)
      lines.push({ label: `Metal ${word} ${n(r.wt)}g x ${n(r.tunch)}% = ${n(fine)}g fine`, cash: null, metal: sign * fine })
    }
  } else if (fx.fine) {
    lines.push({ label: `Metal ${word} (fine)`, cash: null, metal: sign * fx.fine })
  }
  if (fx.katna) {
    lines.push({
      label: `Bhav katna ${gramsText(fx.katna)} @ Rs ${money(d.rate)}/kg`,
      cash: -sign * fx.value,
      metal: sign * fx.katna,
    })
  }
  return lines
}
