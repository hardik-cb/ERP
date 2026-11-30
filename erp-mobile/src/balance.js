import { SHOP_NAME } from './data'
import { DD_LOGO } from './logo'
import { savePdfHtml, sharePdfHtml, wrapDocument } from './estimate'

// Party balance slip (A4 / PDF): the party's cash and silver balance as of now,
// in the estimate's style. Same layout as the web BalanceSheet.jsx.
// data: { partyName, cash, metal, ts }
const pad = (n) => String(n).padStart(2, '0')
const fmtDate = (ts) => {
  const d = new Date(ts)
  return `${pad(d.getDate())}-${pad(d.getMonth() + 1)}-${d.getFullYear()}`
}
const fmtTime = (ts) => {
  const d = new Date(ts)
  return `${pad(d.getHours() % 12 || 12)}:${pad(d.getMinutes())} ${d.getHours() >= 12 ? 'PM' : 'AM'}`
}
const num = (n) => Math.round(Math.abs(Number(n) || 0)).toLocaleString('en-IN')
const side = (n) => (n < 0 ? '(Jama)' : '(Naam)')
const esc = (s) =>
  String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

export const balanceFileName = (d) => `${d.partyName}-balance-${fmtDate(d.ts)}`.replace(/[\\/:*?"<>|]/g, '').trim()

export function balanceSectionHtml(d) {
  return `<div class="title"><div class="om">${esc(SHOP_NAME)}</div><img class="logo" src="${DD_LOGO}" alt="DD Jewellers"><div class="h">BALANCE</div></div>
    <div class="box head">
      <div class="hl"><div><b>A/C of :</b> ${esc(d.partyName)}</div></div>
      <div class="hr"><div><b>Date :</b> ${fmtDate(d.ts)}</div><div><b>Time :</b> ${fmtTime(d.ts)}</div></div>
    </div>
    <div class="box bals">
      <div class="br"><span class="bl">Cash</span><span class="bv"><b>Rs. ${num(d.cash)}</b><small>${side(d.cash)}</small></span></div>
      <div class="br"><span class="bl">Silver</span><span class="bv"><b>${num(d.metal)} Gm</b><small>${side(d.metal)}</small></span></div>
    </div>
    <div class="foot" style="font-size:12px;font-weight:400">Naam = you owe us, Jama = we owe you</div>`
}

export const buildBalanceHtml = (d, { preview = false } = {}) =>
  wrapDocument({ title: balanceFileName(d), body: balanceSectionHtml(d), preview })

export const saveBalancePdf = (d) => savePdfHtml(buildBalanceHtml(d))
export const shareBalancePdf = (d) =>
  sharePdfHtml({ html: buildBalanceHtml(d), fileName: balanceFileName(d), dialogTitle: `Balance ${d.partyName}` })
