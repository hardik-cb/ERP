// Estimate as an 80 mm thermal receipt (ESC/POS, 48 columns of Font A).
// Identical in both apps. Same figures as the printed estimate: per-item
// rounding, bhav katna row, payment lines, Prev Bal / Final Balance.
// The printer only has ASCII, so "₹" is printed as "Rs" and other non-ASCII
// characters as "?".
import { groupIN, itemTotals, katnaRow, labourRows, paymentLines } from './calc'
import { kindLabel, statementInfo, txnLines } from './txn'

export const RECEIPT_COLS = 48
const ESC = 0x1b
const GS = 0x1d

const pad2 = (n) => String(n).padStart(2, '0')
const fmtTime = (ts) => {
  const d = new Date(ts)
  return `${pad2(d.getHours() % 12 || 12)}:${pad2(d.getMinutes())} ${d.getHours() >= 12 ? 'PM' : 'AM'}`
}
// Splits text into lines of at most w characters, breaking at spaces.
const wrap = (text, w) => {
  const out = []
  let cur = ''
  for (const word of ascii(text).split(/\s+/).filter(Boolean)) {
    if (!cur) cur = word
    else if (cur.length + 1 + word.length <= w) cur += ' ' + word
    else {
      out.push(cur)
      cur = word
    }
    while (cur.length > w) {
      out.push(cur.slice(0, w))
      cur = cur.slice(w)
    }
  }
  if (cur) out.push(cur)
  return out
}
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

// Item table: one numeric row per item under a header printed once, right-aligned
// columns separated by spaces (no divider characters - the user found them confusing).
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

// "ॐ भैरवाय नम" (SHOP_NAME in data.js) as a 576-dot-wide 1-bit picture: the
// printer has no Devanagari, so the heading is printed as an image (ESC/POS
// raster). Pre-rendered from the Kohinoor Devanagari font; re-render it if the
// heading text changes.
const OM_HEADER = {
  widthBytes: 72,
  height: 73,
  data: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABwfwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAH4/4AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP8/4AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/+f8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADwAAAAAAf/P8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP4AAAAAAP/P8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP4AAAAAAH/n+AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP8AAAAAAD/z+AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP8AAAAAAA/7+AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP8AAAAAAAf9/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP4AAAAAAAP//AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAHwAAAAAAAD//gAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOAA4AAAAAAB//gAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/AB+AAAAAAAf/gAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB/gD/AAAAP/AP//////////////////gA//////////gAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB/wH/AAAAP/wP//////////////////gA//////////gAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD/g///+AAAAP/4P//////////////////gA//////////gAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP/4///+AAAAP/4P//////////////////gA//////////gAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAf/8f//8AAAAP/8P//////////////////gA//////////gAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA//+P//4AAAAP/8P//////////////////gA//////////gAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA///D//gAAAAAP8A/wAD/AAAH8B/gB/A/wAAAAA/wB/AfwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAf//A/+AAAAAAH8A/wAD/AAAH8B/gB/g/wAAAAA/wB/AfwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPj/AHgH+AAAAH8A/wAD/AAAH8B/gA/g/wAAAAA/wB/AfwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAGB/AAAf/AAAAH8A/wAD/AB+H8B/gA/w/wAAAAA/wB/AfwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB/AAA//wAAAH8A/wAD/AH/H8B/gA/w/wAAAAA/wB/AfwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB/AAB//wAAAH8A/wAD/Af/H8B/gA/w/wAAAAA/wB/AfwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB/AAD//4AAAH8A/wCD/A//H8B/gB/g/wAAA///wB/AfwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD/AAD//8AAAH8A/wHD/A//H8B/gH/g/wAAD///wB/AfwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAf+AAH/v8AAAH+A/wfj/B//H8B/g//g/wAAH///wB/AfwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD/8AAP+H8AAAH///w///B//H8B/h//A/wAAP///wD///wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD/8AAf8D8AAAf///x//+D/gH8B/g/8A/wAAP///wH///wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD/+AAf4D8AAA////x//+D/gH8B/g/wA/wAAP///wP///wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB//AA/4D+AAA////w//8D/AP8B/g/wA/wAAP///wP///wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB//gB/wD+AAA////wf/4D/AP8B/g/wB/wAAP+A/wP///wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB//gB/gD+AAAf///wP/gD/AP8B/g/4B/wAAH+A/wP///wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB/wD/gH8AAAf///wH/AD/gf8B/gf+H/wAAH+A/wH///wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/4H/gH8AAAf8A/wH/gB/x/8B/gP///wAAD+A/wH/AfwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAYA/8P/wP8AAAP8A/wD/wB///8B/gP///wAAD+A/wD/AfwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA4A////4f8AAAP8A/wB/4B///8B/gH///wAAB8A/wD/AfwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD8A//////4AAAH8A/wA/4A///8B/gD///wAAAQA/wB/AfwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAH+B//////4AAAD8A/wAf8Af//8B/gB///wAAAAA/wA/AfwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAH/////z//wAAAAAA/wAf+AP//8B/gAf+/wAAAAA/wAAAfwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAH///v/h//gAAAAAA/wAP/AD/n8B/gAAA/wAAAAA/wAAAfwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD///H/A//AAAAAAA/wAH/gAAH8B/gAAA/wAAAAA/wAAAfwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB///D8Af+AAAAAAA/wAD/wAAH8B/gAAA/wAAAAA/wAAAfwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA//8AAABwAAAAAAA/wAB/gAAH8B/gAAA/wAAAAA/wAAAfwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP/4AAAAAAAAAAAA/wAB/AAAH8B/gAAA/wAAAAA/wAAAfwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB/gAAAAAAAAAAAA/wAA8AAAH8B/gAAA/wAAAAA/wAAAfwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP////////////////////////////////////////////////////8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP////////////////////////////////////////////////////8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP////////////////////////////////////////////////////8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP////////////////////////////////////////////////////8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
}

const B64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
function fromBase64(s) {
  const clean = s.replace(/[^A-Za-z0-9+/]/g, '')
  const out = []
  for (let i = 0; i < clean.length; i += 4) {
    const n =
      (B64_CHARS.indexOf(clean[i]) << 18) |
      (B64_CHARS.indexOf(clean[i + 1]) << 12) |
      ((B64_CHARS.indexOf(clean[i + 2]) & 63) << 6) |
      (B64_CHARS.indexOf(clean[i + 3]) & 63)
    out.push((n >> 16) & 255)
    if (clean[i + 2] !== undefined && clean[i + 2] !== '=') out.push((n >> 8) & 255)
    if (clean[i + 3] !== undefined && clean[i + 3] !== '=') out.push(n & 255)
  }
  return out
}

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
  // 1-bit picture, rows of widthBytes bytes, most significant bit = leftmost dot.
  raster({ widthBytes, height, data }) {
    const bytes = fromBase64(data)
    this.raw(GS, 0x76, 0x30, 0, widthBytes & 255, widthBytes >> 8, height & 255, height >> 8)
    for (const x of bytes) this.out.push(x)
    return this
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

const FOOTER = 'PLEASE MAKE THE PAYMENT WITHIN 15 Days'

// Om heading picture, shop name (large) and the document title.
function writeHeader(b, title, { shopName = 'DD JEWELLERS', banner } = {}) {
  if (banner) b.align(1).bold(true).line(`*** ${banner} ***`).bold(false)
  b.align(0).raster(OM_HEADER).feed(1)
  b.align(1).bold(true).size(2, 2).line(shopName).size(1, 1).line(title).bold(false).align(0)
}

function writeFooter(b, footer = FOOTER) {
  if (footer) b.align(1).bold(true).line(footer).bold(false).align(0)
  b.feed(2).cut()
}

// One estimate from the A/C line down to Final Balance (used alone and in statements).
function writeEstimateBody(b, bill) {
  const m = estimateModel(bill)
  const W = RECEIPT_COLS
  b.rule('=')
  b.bold(true).line(lr(`A/C: ${bill.partyName}`, `Time: ${fmtTime(bill.billTs)}`)).bold(false)
  b.line(lr(`No: ${voucherNo(bill.billNo)}`, `Date: ${fmtDate(bill.billTs)}`))
  if (bill.remark && String(bill.remark).trim()) {
    wrap(`Remark: ${String(bill.remark).trim()}`, W).forEach((l) => b.line(l))
  }
  b.rule()
  b.bold(true).line(row(COLS.map((c) => c.label))).bold(false)
  b.rule()

  m.rows.forEach((r, i) => {
    if (i > 0) b.rule() // line between items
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
}

// ESC/POS bytes for one estimate. banner (e.g. "TEST PRINT") prints above the heading.
export function buildReceipt(bill, { shopName, banner, footer } = {}) {
  const b = new Bytes().raw(ESC, 0x40) // initialise
  writeHeader(b, 'ROUGH ESTIMATE', { shopName, banner })
  writeEstimateBody(b, bill)
  b.rule('=')
  writeFooter(b, footer)
  return b.bytes()
}

// Transaction In / Out (or opening balance) voucher: Prev Bal, every line (cash,
// each metal row, bhav katna) and Final Balance, in Cash / Metal columns.
const cashCell = (v) => (v == null ? '-' : `Rs ${num(Math.abs(v))} ${side(v)}`)
const metalCell = (v) => (v == null ? '-' : `${wt(Math.abs(Math.round(v * 100) / 100))}g ${side(v)}`)
const VOUCHER = { label: 16, cash: 17, metal: 15 } // 48 columns

function voucherRow(b, label, cash, metal) {
  const values = right(cash, VOUCHER.cash) + right(metal, VOUCHER.metal)
  const l = ascii(label)
  if (l.length <= VOUCHER.label) b.line(left(l, VOUCHER.label) + values)
  else {
    wrap(l, RECEIPT_COLS).forEach((x) => b.line(x)) // long label on its own line(s)
    b.line(left('', VOUCHER.label) + values)
  }
}

function writeVoucher(b, t) {
  b.bold(true).line(lr(kindLabel(t).toUpperCase(), `${fmtDate(t.ts)} ${fmtTime(t.ts)}`)).bold(false)
  b.line(`A/C: ${t.partyName}`)
  const remark = t.detail?.remark
  if (remark) wrap(`Remark: ${remark}`, RECEIPT_COLS).forEach((l) => b.line(l))
  b.rule()
  b.line(left('', VOUCHER.label) + right('Cash', VOUCHER.cash) + right('Metal', VOUCHER.metal))
  voucherRow(b, 'Prev Bal', cashCell(t.cashBefore), metalCell(t.metalBefore))
  for (const l of txnLines(t)) voucherRow(b, l.label, cashCell(l.cash), metalCell(l.metal))
  b.bold(true)
  voucherRow(b, 'Final Balance', cashCell(t.cashAfter), metalCell(t.metalAfter))
  b.bold(false)
}

// Statement for a party / date range (the Transactions screen's filter): every
// sale as its full estimate and every Transaction In/Out as a voucher, oldest first.
// data: { items (getStatement), balances: {cash, metal}, party, from, to }
export function buildStatementReceipt({ items, balances, party, from, to }, { shopName, banner } = {}) {
  const info = statementInfo({ partyName: party?.name, from, to })
  const b = new Bytes().raw(ESC, 0x40)
  writeHeader(b, 'TRANSACTION STATEMENT', { shopName, banner })
  b.rule('=')
  b.bold(true).line(`Party: ${info.who}`).bold(false)
  b.line(`Period: ${info.period}`)
  b.line(`Printed: ${fmtDate(Date.now())} ${fmtTime(Date.now())}`)
  const sales = items.filter((i) => i.kind === 'sale').length
  b.line(`Entries: ${sales} sales, ${items.length - sales} transactions`)
  if (!items.length) {
    b.rule()
    b.line('No transactions in this range.')
  }
  for (const item of items) {
    if (item.kind === 'sale') {
      b.feed(1).align(1).bold(true).line(`SALE #${item.bill.billNo}`).bold(false).align(0)
      writeEstimateBody(b, item.bill)
    } else {
      b.rule('=')
      writeVoucher(b, item)
    }
  }
  b.rule('=')
  b.bold(true)
  b.line(party ? 'CURRENT BALANCE' : 'TOTAL BALANCE OF ALL PARTIES')
  b.line(lr(`Cash: Rs ${num(Math.abs(balances.cash))} ${side(balances.cash)}`, `Metal: ${wt(Math.abs(balances.metal))}g ${side(balances.metal)}`))
  b.bold(false)
  b.rule('=')
  writeFooter(b)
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
