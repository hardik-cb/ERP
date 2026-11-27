// Estimate as an 80 mm thermal receipt (ESC/POS, 48 columns of Font A).
// Identical in both apps. Same figures as the printed estimate: per-item
// rounding, bhav katna row, payment lines, Prev Bal / Final Balance.
// The printer only has ASCII, so "₹" is printed as "Rs" and other non-ASCII
// characters as "?".
import { groupIN, itemTotals, katnaRow, labourRows, paymentLines } from './calc'

export const RECEIPT_COLS = 48
const ESC = 0x1b
const GS = 0x1d

const pad2 = (n) => String(n).padStart(2, '0')
const fmtDate = (ts) => {
  const d = new Date(ts)
  return `${pad2(d.getDate())}-${pad2(d.getMonth() + 1)}-${d.getFullYear()}`
}
const num = (n) => groupIN(Math.round(Number(n) || 0))
// Weights keep up to 2 decimals only when they have a fractional part.
const wt = (n) => {
  const v = Math.round((Number(n) || 0) * 100) / 100
  return Number.isInteger(v) ? groupIN(v) : String(v)
}
const voucherNo = (billNo) => `S${String(billNo).padStart(7, '0')}`
const side = (n) => (n < 0 ? 'Jama' : 'Naam')

const ascii = (s) =>
  String(s ?? '')
    .replace(/₹\s?/g, 'Rs ')
    .replace(/[·•]/g, '-')
    .replace(/[^\x20-\x7e]/g, '?')

const left = (s, w) => (s.length > w ? s.slice(0, w) : s + ' '.repeat(w - s.length))
const right = (s, w) => (s.length > w ? s.slice(0, w) : ' '.repeat(w - s.length) + s)
const center = (s, w) => {
  const t = s.slice(0, w)
  const l = Math.floor((w - t.length) / 2)
  return ' '.repeat(l) + t + ' '.repeat(w - t.length - l)
}
// Text on the left, text on the right, filled to the full width.
const lr = (l, r, w = RECEIPT_COLS) => {
  const rr = r.slice(0, w)
  return left(l, Math.max(w - rr.length - 1, 0)) + ' ' + rr
}

// Item table: one numeric row per item under a header printed once.
const COLS = [
  { label: 'Gr.Wt', w: 8 },
  { label: 'L.Wt', w: 7 },
  { label: 'Net', w: 7 },
  { label: 'T+W', w: 5 },
  { label: 'Pc', w: 4 },
  { label: 'Silver', w: 8 },
  { label: 'Amount', w: 9 },
] // 48 columns in all
const row = (values) => values.map((v, i) => right(ascii(v), COLS[i].w)).join('')

class Bytes {
  constructor() {
    this.out = []
  }
  raw(...b) {
    this.out.push(...b)
    return this
  }
  text(s) {
    for (const ch of ascii(s)) this.out.push(ch.charCodeAt(0))
    return this
  }
  line(s = '') {
    return this.text(s).raw(0x0a)
  }
  align(n) {
    return this.raw(ESC, 0x61, n) // 0 left, 1 centre, 2 right
  }
  bold(on) {
    return this.raw(ESC, 0x45, on ? 1 : 0)
  }
  size(w, h) {
    return this.raw(GS, 0x21, ((w - 1) << 4) | (h - 1))
  }
  rule(ch = '-') {
    return this.line(ch.repeat(RECEIPT_COLS))
  }
  feed(n) {
    return this.raw(ESC, 0x64, n)
  }
  cut() {
    return this.raw(GS, 0x56, 66, 3) // feed 3 lines, then (partial) cut
  }
  bytes() {
    return Uint8Array.from(this.out)
  }
}

// What the estimate shows, computed exactly like EstimateSheet / estimate.js.
export function estimateModel(bill) {
  const rows = bill.items.map((item) => {
    const t = itemTotals(item)
    const pieceRows = labourRows(item).filter((l) => l.mode === 'piece')
    return {
      item,
      gross: Number(item.qty) || 0,
      less: t.packWt,
      net: Math.round(t.netWt),
      pct: Number(item.pct) || 0,
      pc: pieceRows.length ? pieceRows.reduce((s, l) => s + (Number(l.qty) || 0), 0) : '',
      silver: Math.round(t.finalNetWt),
      amount: Math.round(t.labour),
      labour: labourRows(item)
        .map((l) => (l.mode === 'piece' ? `${num(l.rate)}/pc` : `${num(l.ratePerKg)}/kg`))
        .join(', '),
      packing: (item.packaging || [])
        .filter((p) => Number(p.qnt) && Number(p.wtG))
        .map((p) => `${wt(p.qnt)}x${wt(p.wtG)}`)
        .join(', '),
    }
  })
  const sum = (key) => rows.reduce((s, r) => s + (Number(r[key]) || 0), 0)
  const totalSilver = sum('silver')
  const katna = katnaRow({ settlement: bill.settlement, weightTotal: totalSilver, labourTotal: sum('amount') })
  const totalAmount = sum('amount') + (katna?.amount || 0)
  const s = bill.settlement
  const cashDue = s ? s.amount : totalAmount
  const metalDue = !s ? totalSilver : s.mode === 'metal' ? s.metalBalance : 0
  return {
    rows,
    totals: { gross: sum('gross'), less: sum('less'), net: sum('net'), silver: totalSilver, amount: totalAmount },
    katna,
    payment: paymentLines({ settlement: s, received: bill.received, weightTotal: totalSilver, labourTotal: totalAmount }),
    prev: { cash: bill.prevDues.rs, metal: bill.prevDues.metal },
    final: { cash: bill.prevDues.rs + cashDue - bill.received, metal: bill.prevDues.metal + metalDue },
  }
}

// ESC/POS bytes for one estimate. shopName prints large on top; banner (e.g.
// "TEST PRINT") prints above it when given.
export function buildReceipt(bill, { shopName = 'DD JEWELLERS', banner, footer = 'PLEASE MAKE THE PAYMENT WITHIN 15 Days' } = {}) {
  const m = estimateModel(bill)
  const b = new Bytes().raw(ESC, 0x40) // initialise
  const W = RECEIPT_COLS

  if (banner) b.align(1).bold(true).line(`*** ${banner} ***`).bold(false)
  b.align(1).bold(true).size(2, 2).line(shopName).size(1, 1).line('ROUGH ESTIMATE').bold(false).align(0)
  b.rule('=')
  b.bold(true).line(lr(`A/C: ${bill.partyName}`, '')).bold(false)
  b.line(lr(`No: ${voucherNo(bill.billNo)}`, `Date: ${fmtDate(bill.billTs)}`))
  b.rule()
  b.bold(true).line(row(COLS.map((c) => c.label))).bold(false)
  b.rule()

  m.rows.forEach((r, i) => {
    b.bold(true).line(`${i + 1}. ${r.item.name}`).bold(false)
    const details = [r.packing && `Box: ${r.packing}`, r.labour && `Lab: ${r.labour}`].filter(Boolean).join('  ')
    if (details) b.line(`   ${details}`)
    b.line(row([wt(r.gross), wt(r.less), wt(r.net), wt(r.pct), r.pc === '' ? '-' : String(r.pc), num(r.silver), num(r.amount)]))
  })
  if (m.katna) {
    b.rule()
    b.line(lr(m.katna.label, num(m.katna.amount)))
  }
  b.rule()
  b.bold(true)
    .line(row([wt(m.totals.gross), wt(m.totals.less), wt(m.totals.net), '', '', num(m.totals.silver), num(m.totals.amount)]))
    .bold(false)
  b.line(right('TOTAL  (Silver g / Amount Rs)', W))

  if (m.payment.length) {
    b.rule('=')
    b.bold(true).line('PAYMENT').bold(false)
    m.payment.forEach((l) => b.line(lr(l.label, l.value)))
  }

  b.rule('=')
  const balance = (label, metal, cash) => left(label, 14) + right(`${num(Math.abs(metal))} Gm ${side(metal)}`, 15) + right(`Rs ${num(Math.abs(cash))} ${side(cash)}`, 19)
  b.line(left('', 14) + right('Metal', 15) + right('Cash', 19))
  b.line(balance('Prev Bal', m.prev.metal, m.prev.cash))
  b.bold(true).line(balance('Final Balance', m.final.metal, m.final.cash)).bold(false)
  b.rule('=')
  if (footer) b.align(1).line(footer).align(0)
  b.feed(2).cut()
  return b.bytes()
}

// A 48-column ruler, to check the paper width.
export function rulerReceipt() {
  return new Bytes()
    .raw(ESC, 0x40)
    .line('123456789012345678901234567890123456789012345678')
    .line('|' + '-'.repeat(46) + '|')
    .feed(2)
    .cut()
    .bytes()
}

// Bytes -> base64 (to send the receipt to the dev server / native module).
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
export function toBase64(bytes) {
  let out = ''
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i]
    const b = i + 1 < bytes.length ? bytes[i + 1] : 0
    const c = i + 2 < bytes.length ? bytes[i + 2] : 0
    const n = (a << 16) | (b << 8) | c
    out += B64[(n >> 18) & 63] + B64[(n >> 12) & 63]
    out += i + 1 < bytes.length ? B64[(n >> 6) & 63] : '='
    out += i + 2 < bytes.length ? B64[n & 63] : '='
  }
  return out
}
