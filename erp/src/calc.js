// Pure calculation helpers for an item row.
//
// Flow: qty -> subtract packaging -> net wt. Then % is applied to net wt
// to get the final net wt actually billed. Weight-based labour is charged
// on the net wt (before % is applied), not the final net wt.

// Up to 2 decimals (asked 2026-12-19): removes floating-point leftovers such as
// 0.1 x 3 = 0.30000000000000004 or 47.99999999 (-> 0.3, 48).
export const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100

// One packing row's weight (wt x qnt), to 2 decimals.
export const packRowWeight = (row) => round2((Number(row.wtG) || 0) * (Number(row.qnt) || 0))

// Packing deducted from an item: whole grams on ordinary sales and purchases
// (the net weight never carries the packing's decimals); on a retail sale it
// is kept to 2 decimals (retail is not rounded, asked 2026-12-19).
export function packagingWeight(item) {
  const total = round2((item.packaging || []).reduce((sum, row) => sum + packRowWeight(row), 0))
  return item.retail ? total : Math.round(total)
}

export function netWeight(item) {
  const qty = Number(item.qty) || 0
  return round2(Math.max(qty - packagingWeight(item), 0))
}

// Retail weights are no longer rounded to grams (asked 2026-12-19; before, .6-.9 g
// went up to the next gram): kept to 2 decimals. Kept under its old name for the
// callers below.
export const retailRound = round2

// Net weight as shown and printed for an item: whole grams, except on a retail
// sale, which keeps 2 decimals.
export const netShown = (item, net) => (item?.retail ? round2(net) : Math.round(Number(net) || 0))

// A weight for the screen: up to 2 decimals, none when whole (40.248 -> "40.25",
// 40 -> "40"). Calculations (bhav x weight) keep the full value.
export const wt2 = (g) => String(Math.round((Number(g) || 0) * 100) / 100)

// Silver (fine) weight of an item as shown, printed and booked: whole grams,
// except on a retail sale, which keeps 2 decimals (50.3 g x 80% = 40.24 g).
export const silverShown = (item, fine) => (item?.retail ? retailRound(fine) : Math.round(Number(fine) || 0))

// Total of a bill's item weights as shown (net g or silver). On a retail sale
// it keeps 2 decimals (12.3 + 10.4 = 22.7 g). Only the weight sold — received
// metal is not changed.
export function netTotalShown(items, sum) {
  return (items || []).some((it) => it?.retail) ? retailRound(sum) : sum
}

export function finalNetWeight(item) {
  const pct = Number(item.pct) || 0
  return netWeight(item) * (pct / 100)
}

// An item can carry several labour charges, each per piece or per kg:
// item.labour = [{ id, mode: 'piece'|'weight', rate, qty, ratePerKg }].
// Older items stored a single object (or null); this always returns an array.
export function labourRows(item) {
  const l = item?.labour
  if (!l) return []
  return Array.isArray(l) ? l : [l]
}

export function labourRowCharge(row, netWt) {
  if (row.mode === 'piece') return (Number(row.rate) || 0) * (Number(row.qty) || 0)
  if (row.mode === 'weight') return ((Number(row.ratePerKg) || 0) / 1000) * (Number(netWt) || 0)
  return 0
}

// "Rs10 x 5pc" / "Rs1000/kg" for one labour row.
export function labourRowText(row) {
  return row.mode === 'piece' ? `Rs${row.rate || 0} x ${row.qty || 0}pc` : `Rs${row.ratePerKg || 0}/kg`
}

// Printed labour of one charge: per piece with its pieces and their total,
// "50/pc x 12 = 600"; per kg, "1,000/kg" (its amount is in the Amount column).
export function labourPrintText(row) {
  const n = (v) => Math.round(Number(v) || 0).toLocaleString('en-IN')
  return row.mode === 'piece'
    ? `${n(row.rate)}/pc x ${Math.round((Number(row.qty) || 0) * 100) / 100} = ${n(labourRowCharge(row))}`
    : `${n(row.ratePerKg)}/kg`
}

export function labourCharge(item) {
  const net = netWeight(item)
  return labourRows(item).reduce((sum, row) => sum + labourRowCharge(row, net), 0)
}

export function itemTotals(item) {
  return {
    netWt: netWeight(item),
    packWt: packagingWeight(item),
    finalNetWt: finalNetWeight(item),
    labour: labourCharge(item),
  }
}

export function grandTotals(items) {
  const totals = items.reduce(
    (acc, item) => {
      const t = itemTotals(item)
      // Each item is rounded first so the total always equals the sum of the
      // item amounts shown on the bill.
      acc.rs += Math.round(t.labour)
      acc.wt += silverShown(item, t.finalNetWt)
      return acc
    },
    { rs: 0, wt: 0 }
  )
  // Retail sale: the silver total keeps 2 decimals as well.
  return { rs: totals.rs, wt: netTotalShown(items, totals.wt) }
}

// Settlement: after the bill total, the buyer settles either in cash
// ("Pase", shown as "Rupee" since 2026-12-03 — a straight cash adjustment on the billed weight) or by handing
// over/taking back metal ("Metal" — netted against the billed weight).

export function paseAmount({ rate, weightTotal, labourTotal }) {
  const base = ((Number(rate) || 0) * (Number(weightTotal) || 0)) / 1000
  return { base, total: base + (Number(labourTotal) || 0) }
}

export function metalRowNetWeight(row) {
  return Math.round(((Number(row.wt) || 0) * (Number(row.tunch) || 0)) / 100)
}

// bhavKatna: whether (part of) the metal difference is priced at the rate and
// settled in cash. katnaWt is how many grams of the difference are priced; the
// rest stays as a metal balance. Left undefined it means the whole difference,
// which is how bills were saved before katnaWt existed. When bhavKatna is
// false nothing is priced, the difference stays as a metal balance (grams) and
// only labour is cash. Defaults to true, as before the option existed.
export function metalSettlement({ rate, rows, weightTotal, labourTotal, bhavKatna = true, katnaWt }) {
  const metalFine = (rows || []).reduce((sum, row) => sum + metalRowNetWeight(row), 0)
  const delta = metalFine - (Number(weightTotal) || 0)
  // The part of the difference that is priced: all of it, a typed amount
  // (never more than the difference itself), or none.
  const katnaDelta = !bhavKatna
    ? 0
    : katnaWt == null
      ? delta
      : Math.sign(delta) * Math.min(Math.abs(delta), Math.max(Number(katnaWt) || 0, 0))
  const netPayableWeight = Math.abs(katnaDelta)
  // Rate is quoted per kg, same convention as Pase — divide grams by 1000.
  const signedPayable = ((Number(rate) || 0) * katnaDelta) / 1000
  // metalValue is the metal-weight delta expressed as money owed BY the
  // customer (positive) or owed TO the customer (negative, i.e. extra metal).
  const metalValue = bhavKatna ? -signedPayable : 0
  const labour = Number(labourTotal) || 0
  // Total is signed cash: positive means the shop receives it, negative means
  // the shop gives it to the customer.
  const total = metalValue + labour
  // Metal still owed, in grams: positive = customer owes us, negative = we owe
  // the customer. Zero once the whole difference has been priced.
  const metalBalance = -(delta - katnaDelta) || 0
  return { metalFine, delta, katnaDelta, netPayableWeight, metalValue, labour, total, metalBalance }
}

export function fmtWt(n) {
  const v = Math.round(Number(n) || 0)
  return `${v}g`
}

export function fmtRs(n) {
  const v = Math.round(Number(n) || 0)
  return `Rs ${v}`
}

// Lines describing how the customer settled a bill (metal given, Pase, cash
// received), for the printed estimate. Each line is { label, value }.
// A purchase is the mirror of a sale: same form and maths, but the shop buys the
// items, so every cash and metal amount moves the party's balance the other way
// (it is what the shop owes the party), and cash "received" is cash "paid".
export const isPurchase = (kind) => kind === 'purchase'
export const billSign = (kind) => (isPurchase(kind) ? -1 : 1)
export const billTitle = (kind) => (isPurchase(kind) ? 'Purchase' : 'Sale')
export const paidWord = (kind) => (isPurchase(kind) ? 'Paid' : 'Received')

// For purchases (kind 'purchase') the metal rows are what the shop gave and the
// cash line is cash paid.
export function paymentLines({ settlement, received, weightTotal, labourTotal, kind }) {
  const group = (n) => Math.round(n).toLocaleString('en-IN')
  const rs = (n) => `Rs. ${group(Math.abs(n))}`
  const g = (n) => {
    const v = Math.round((Number(n) || 0) * 100) / 100
    return Number.isInteger(v) ? group(v) : String(v)
  }
  const lines = []

  if (settlement?.mode === 'pase') {
    const rate = Number(settlement.rate) || 0
    const base = (rate * (Number(weightTotal) || 0)) / 1000
    const labour = Number(labourTotal) || 0
    const kg = Math.round(Number(weightTotal) || 0) / 1000
    // The multiplication and its value on one line, then the total with labour.
    lines.push({ label: `Rupee  Rs ${group(rate)} x ${kg} kg`, value: `= ${rs(base)}` })
    if (labour) lines.push({ label: 'Rupee total', value: rs(base + labour) })
  } else if (settlement?.mode === 'metal') {
    const rows = (settlement.rows || []).filter((r) => Number(r.wt))
    for (const row of rows) {
      lines.push({
        label: `${isPurchase(kind) ? 'Metal paid' : 'Metal given'} ${g(row.wt)}g x ${g(row.tunch)}%`,
        value: `${g(metalRowNetWeight(row))}g fine`,
      })
    }
    if (rows.length > 1) {
      const fine = rows.reduce((sum, r) => sum + metalRowNetWeight(r), 0)
      lines.push({ label: isPurchase(kind) ? 'Total metal paid' : 'Total metal given', value: `${g(fine)}g fine` })
      // The pieces' total weight before tunch, in small print (small: true).
      const gross = rows.reduce((sum, r) => sum + (Number(r.wt) || 0), 0)
      lines.push({ label: 'Gross weight', value: `${g(gross)}g`, small: true })
    }
  }

  if (Number(received) > 0) lines.push({ label: isPurchase(kind) ? 'Cash paid' : 'Cash received', value: rs(received) })
  return lines
}

// The bhav katna line of a Metal settlement, shown as a row of the estimate's
// table. amount is signed cash: positive is added to what the party owes,
// negative (metal given in excess) is deducted. Null when nothing was priced.
export function katnaRow({ settlement, weightTotal, labourTotal }) {
  if (settlement?.mode !== 'metal' || !settlement.bhavKatna) return null
  const m = metalSettlement({
    rate: settlement.rate,
    rows: settlement.rows,
    weightTotal,
    labourTotal,
    bhavKatna: true,
    katnaWt: settlement.katnaWt,
  })
  if (m.katnaDelta === 0) return null
  const v = Math.round(m.netPayableWeight * 100) / 100
  const rate = Math.round(Number(settlement.rate) || 0).toLocaleString('en-IN')
  return { label: `Bhav katna ${v}g @ Rs ${rate}/kg`, amount: Math.round(m.metalValue) }
}

// Transaction In / Out. 'in': the party pays or hands over (what they owe falls);
// 'out': the shop pays or hands over (it rises). Metal can be handed over as
// rows (weight x tunch = fine) and/or priced with bhav katna: `katnaWt` grams of
// the metal owed are settled at `rate` (Rs per kg) and the value of those grams
// moves to the cash side - it is added to what the party owes in cash unless the
// same transaction also pays it as `cash`.
// Returns the signed change to what the party owes (+ owes more): cashDelta in
// rupees, metalDelta in grams.
export function transactionEffect({ direction, cash, rows, metal, katnaWt, rate }) {
  const sign = direction === 'in' ? -1 : 1
  const fine = rows && rows.length ? rows.reduce((sum, r) => sum + metalRowNetWeight(r), 0) : Math.max(Number(metal) || 0, 0)
  const katna = Math.max(Number(katnaWt) || 0, 0)
  const value = katna ? ((Number(rate) || 0) * katna) / 1000 : 0
  const cashPaid = Math.max(Number(cash) || 0, 0)
  return { fine, katna, value, cashPaid, cashDelta: sign * (cashPaid - value), metalDelta: sign * (fine + katna) }
}

// Sales list search: party name, sale number, or — for a number — the bill's
// fine (its Silver total) rounded to whole grams, e.g. "98" or "98g".
export function billMatches(bill, query) {
  const q = String(query ?? '').trim().toLowerCase()
  if (!q) return true
  if (bill.partyName.toLowerCase().includes(q)) return true
  if (String(bill.billNo).includes(q.replace('#', ''))) return true
  const n = q.replace(/\s*(g|gm|gram|grams)$/, '')
  return /^\d+(\.\d+)?$/.test(n) && Math.round(Number(bill.fine) || 0) === Math.round(Number(n))
}

// Indian digit grouping for amounts typed or shown: "155742.5" -> "1,55,742.5".
// Keeps a trailing "." / decimals while typing; '' stays ''.
export function groupIN(v) {
  if (v == null || v === '') return ''
  const s = String(v).replace(/,/g, '')
  const m = s.match(/^(-?)(\d*)(\.?\d*)$/)
  if (!m) return s
  const [, sign, int, dec] = m
  const grouped = int.length > 3 ? int.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',') + ',' + int.slice(-3) : int
  return sign + grouped + dec
}

// What the user typed in a grouped field, back to a plain number string.
export const ungroup = (s) => String(s ?? '').replace(/[^\d.]/g, '')
