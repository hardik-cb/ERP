import { metalRowNetWeight, transactionEffect } from './calc'

// Shared wording for ledger entries (Transactions list and the printed statement).

export function kindLabel(t) {
  const no = t.billNo ? ` #${t.billNo}` : ''
  // A Transaction In/Out has its own running number (txnNo), like a bill's.
  const tno = t.txnNo ? ` #${t.txnNo}` : ''
  // A bill is a sale or a purchase (t.billKind); cash on a purchase is paid, not received.
  const Bill = t.billKind === 'purchase' ? 'Purchase' : t.billRetail ? 'Retail sale' : 'Sale'
  const got = t.billKind === 'purchase' ? 'Paid on purchase' : 'Received on sale'
  switch (t.kind) {
    case 'bill':
      return `${Bill}${no}`
    case 'received':
      return `${got}${no}`
    case 'edit_bill':
      return `${Bill}${no} (edited)`
    case 'edit_received':
      return `${got}${no} (edited)`
    case 'edit_reversal':
      return `${Bill}${no} edit reversed`
    case 'delete_reversal':
      return `${Bill}${no} deleted`
    case 'opening':
      return 'Opening balance'
    case 'txn_in':
      return t.voided ? `Transaction In${tno} (reversed)` : `Transaction In${tno}`
    case 'txn_out':
      return t.voided ? `Transaction Out${tno} (reversed)` : `Transaction Out${tno}`
    case 'txn_edit_reversal':
      return 'Transaction edit reversed'
    case 'txn_delete_reversal':
      return 'Transaction deleted'
    default:
      return t.kind
  }
}

// Voucher number of a Transaction In/Out as printed: T0000005 (a sale is S…, a purchase P…).
export const txnVoucherNo = (n) => `T${String(n ?? '').padStart(7, '0')}`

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
// "Prev Bal (12-11-2026)": the date of the party's previous entry, when there is one.
export const prevBalLabel = (prevTs) => (prevTs ? `Prev Bal (${fmtDMY(prevTs)})` : 'Prev Bal')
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

// The Total row under a voucher's lines (asked 2026-12-18): the lines' cash and
// metal added up (null = no line has it). Only when two or more lines carry an
// amount; a single line is its own total.
export function txnTotal(lines) {
  const rows = lines.filter((l) => !l.small && (l.cash != null || l.metal != null))
  if (rows.length < 2) return null
  const add = (key) => (rows.some((l) => l[key] != null) ? rows.reduce((t, l) => t + (Number(l[key]) || 0), 0) : null)
  return { label: 'Total', cash: add('cash'), metal: add('metal') }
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
    // Several pieces: their total weight before tunch, in small print (no amounts).
    if (rows.length > 1) {
      const gross = rows.reduce((sum, r) => sum + (Number(r.wt) || 0), 0)
      lines.push({ label: `Gross weight ${n(gross)}g`, cash: null, metal: null, small: true })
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
