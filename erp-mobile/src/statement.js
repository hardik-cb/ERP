import { SHOP_NAME } from './data'
import { DD_LOGO } from './logo'
import { estimateSectionHtml, savePdfHtml, sharePdfHtml, wrapDocument } from './estimate'
import { fmtClock, fmtDMY, gramsText, money, prevBalLabel, sideText, statementInfo, txnLines, txnTotal, txnVoucherNo } from './txn'

const esc = (s) =>
  String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const cashText = (n) => `Rs ${money(n)} (${sideText(n)})`
const metalText = (n) => `${gramsText(n)} (${sideText(n)})`

const TITLES = { txn_in: 'TRANSACTION IN', txn_out: 'TRANSACTION OUT', opening: 'OPENING BALANCE' }

// One Transaction In/Out (or opening balance) in the same style as an estimate:
// the party's balance before, the amount, and the balance after.
// showShop: with the shop name and logo on top (a single voucher, TxnPreview).
function txnSectionHtml(t, { showShop = false } = {}) {
  // .pb: a heavier line under Prev Bal, apart from this transaction's lines.
  return `<style>tr.pb td { border-bottom: 2px solid #111; }</style><div class="title">${showShop ? `<div class="om">${esc(SHOP_NAME)}</div><img class="logo" src="${DD_LOGO}" alt="DD Jewellers">` : ''}<div class="h">${TITLES[t.kind]}${t.txnNo ? ` #${t.txnNo}` : ''}</div></div>
    <div class="box head">
      <div class="hl"><div><b>A/C of :</b> ${esc(t.partyName)}</div>${
        t.detail?.remark ? `<div style="margin-top:3px"><b>Remark :</b> ${esc(t.detail.remark)}</div>` : ''
      }</div>
      <div class="hr">${t.txnNo ? `<div><b>Voucher No. :</b> ${txnVoucherNo(t.txnNo)}</div>` : ''}<div><b>Date :</b> ${fmtDMY(t.ts)} ${fmtClock(t.ts)}</div></div>
    </div>
    <table>
      <thead><tr><th class="d">Particulars</th><th>Cash</th><th>Metal</th></tr></thead>
      <tbody>
        <tr class="pb"><td class="d">${esc(prevBalLabel(t.prevTs))}</td><td class="n">${esc(cashText(t.cashBefore))}</td><td class="n">${esc(metalText(t.metalBefore))}</td></tr>
        ${txnLines(t)
          .map(
            (l) =>
              l.small
                ? `<tr class="sm"><td class="d" colspan="3">${esc(l.label)}</td></tr>`
                : `<tr><td class="d"><b>${esc(l.label)}</b></td><td class="n">${l.cash != null ? esc(cashText(l.cash)) : '—'}</td><td class="n">${l.metal != null ? esc(metalText(l.metal)) : '—'}</td></tr>`
          )
          .join('')}
        ${(() => {
          const total = txnTotal(txnLines(t))
          return total
            ? `<tr class="tt"><td class="d"><b>${esc(total.label)}</b></td><td class="n"><b>${total.cash != null ? esc(cashText(total.cash)) : '—'}</b></td><td class="n"><b>${total.metal != null ? esc(metalText(total.metal)) : '—'}</b></td></tr>`
            : ''
        })()}
      </tbody>
      <tfoot><tr><td class="d">Final Balance</td><td class="n">${esc(cashText(t.cashAfter))}</td><td class="n">${esc(metalText(t.metalAfter))}</td></tr></tfoot>
    </table>`
}

// Detailed statement: every sale as its full estimate and every Transaction
// In/Out as a voucher, oldest first. Same layout as the web statement.
// data: { items (from getStatement), balances: {cash, metal}, party, from, to }
export function buildStatementHtml({ items, balances, party, from, to }, { preview = false } = {}) {
  const info = statementInfo({ partyName: party?.name, from, to })
  const sales = items.filter((i) => i.kind === 'sale').length
  const sections = items
    .map(
      (i) =>
        `<div class="sec">${i.kind === 'sale' ? estimateSectionHtml(i.bill, { showShop: false }) : txnSectionHtml(i)}</div>`
    )
    .join('')

  const body = `<style>
    .sec { margin-top: 16px; padding-top: 14px; border-top: 2px dashed #999; page-break-inside: avoid; }
    .tot { margin-top: 16px; padding: 6px 10px; }
    .tr { display: flex; justify-content: space-between; gap: 12px; }
    tfoot td { font-weight: 700; }
  </style>
    <div class="title"><div class="om">${esc(SHOP_NAME)}</div><img class="logo" src="${DD_LOGO}" alt="DD Jewellers"><div class="h">TRANSACTION STATEMENT</div></div>
    <div class="box head">
      <div class="hl"><div><b>Party :</b> ${esc(info.who)}</div><div style="margin-top:3px"><b>Period :</b> ${esc(info.period)}</div></div>
      <div class="hr"><div><b>Printed :</b> ${fmtDMY(Date.now())}</div><div><b>Entries :</b> ${sales} bills, ${items.length - sales} transactions</div></div>
    </div>
    ${items.length ? sections : '<p style="text-align:center;margin:16px 0">No transactions in this range.</p>'}
    <div class="box tot"><div class="tr"><span>${party ? 'Current balance' : 'Total balance of all parties'}</span><b>${esc(cashText(balances.cash))} · ${esc(metalText(balances.metal))}</b></div></div>`

  return wrapDocument({ title: info.fileName, body, preview })
}

export const statementFileName = ({ party, from, to }) => statementInfo({ partyName: party?.name, from, to }).fileName

export const shareStatement = (data) =>
  sharePdfHtml({
    html: buildStatementHtml(data),
    fileName: statementFileName(data),
    dialogTitle: `Statement ${statementFileName(data)}`,
  })

export const saveStatement = (data) => savePdfHtml(buildStatementHtml(data))

// One Transaction In/Out as its own page (the preview before printing, and its
// PDF): shop header, then the same voucher as on a statement.
const txnFileName = (t) => `${t.partyName}-${fmtDMY(t.ts)}-${txnVoucherNo(t.txnNo)}`.replace(/[\\/:*?"<>|]/g, '').trim()

export function buildTxnHtml(t, { preview = false } = {}) {
  const body = `<style>tfoot td { font-weight: 700; }</style>${txnSectionHtml(t, { showShop: true })}`
  return wrapDocument({ title: txnFileName(t), body, preview })
}

export const shareTxn = (t) =>
  sharePdfHtml({ html: buildTxnHtml(t), fileName: txnFileName(t), dialogTitle: `Voucher ${txnVoucherNo(t.txnNo)}` })

export const saveTxn = (t) => savePdfHtml(buildTxnHtml(t))
