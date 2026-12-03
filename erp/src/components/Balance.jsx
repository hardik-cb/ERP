import { useEffect, useState } from 'react'
import { getParty } from '../api'
import { SHOP_NAME } from '../data'
import { DD_LOGO } from '../logo'
import PageHeader from './PageHeader'
import PrinterStatus from './PrinterStatus'
import { printBalance } from '../printer'
import { fmtDate } from './EstimateSheet'
import { IconDownload, IconPrint, IconShare } from './Icons'

const pad = (n) => String(n).padStart(2, '0')
const fmtTime = (ts) => {
  const d = new Date(ts)
  return `${pad(d.getHours() % 12 || 12)}:${pad(d.getMinutes())} ${d.getHours() >= 12 ? 'PM' : 'AM'}`
}
const num = (n) => Math.round(Math.abs(Number(n) || 0)).toLocaleString('en-IN')
const side = (n) => (n < 0 ? '(Jama)' : '(Naam)')

// A party's balance slip (cash and silver, as of now) in the estimate's style.
// Same layout as the tablet's src/balance.js.
function BalanceSheet({ d }) {
  return (
    <>
      <div className="est-title">
        <div className="est-om">{SHOP_NAME}</div>
        <img className="est-logo" src={DD_LOGO} alt="DD Jewellers" />
        <div className="est-heading">BALANCE</div>
      </div>
      <div className="est-box est-head">
        <div className="est-head-left">
          <div>
            <b>A/C of :</b> {d.partyName}
          </div>
        </div>
        <div className="est-head-right">
          <div>
            <b>Date :</b> {fmtDate(d.ts)}
          </div>
          <div>
            <b>Time :</b> {fmtTime(d.ts)}
          </div>
        </div>
      </div>
      <div className="est-box est-balances">
        <div className="est-bal-row">
          <span>Cash</span>
          <span className="est-bal">
            <b>Rs. {num(d.cash)}</b>
            <small>{side(d.cash)}</small>
          </span>
        </div>
        <div className="est-bal-row">
          <span>Silver</span>
          <span className="est-bal">
            <b>{num(d.metal)} Gm</b>
            <small>{side(d.metal)}</small>
          </span>
        </div>
      </div>
    </>
  )
}

// The balance slip drawn on a canvas, as a PNG (same content as the sheet).
export async function balanceImage(d) {
  const W = 720
  const H = 560
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const g = c.getContext('2d')
  g.fillStyle = '#ffffff'
  g.fillRect(0, 0, W, H)
  g.fillStyle = '#111111'
  g.strokeStyle = '#111111'
  g.textBaseline = 'alphabetic'
  // Heading: ॐ line (underlined), logo, BALANCE.
  g.textAlign = 'center'
  g.font = '20px "Kohinoor Devanagari", "Noto Sans Devanagari", sans-serif'
  g.fillText(SHOP_NAME, W / 2, 42)
  const omW = g.measureText(SHOP_NAME).width + 28
  g.fillRect((W - omW) / 2, 50, omW, 1.5)
  const logo = new Image()
  logo.src = DD_LOGO
  await logo.decode()
  const lw = 260
  const lh = (lw * logo.height) / logo.width
  g.drawImage(logo, (W - lw) / 2, 58, lw, lh)
  let y = 58 + lh + 34
  g.font = 'bold 26px Georgia, serif'
  g.fillText('BALANCE', W / 2, y)
  const bw = g.measureText('BALANCE').width
  g.fillRect((W - bw) / 2, y + 5, bw, 2)
  // Head box: A/C of | Date, Time.
  y += 24
  const x0 = 24
  const boxW = W - 48
  g.lineWidth = 3
  g.strokeRect(x0, y, boxW, 74)
  const split = x0 + boxW * 0.58
  g.beginPath()
  g.moveTo(split, y)
  g.lineTo(split, y + 74)
  g.stroke()
  g.textAlign = 'left'
  g.font = 'bold 20px Arial, sans-serif'
  g.fillText('A/C of :', x0 + 12, y + 32)
  g.font = '20px Arial, sans-serif'
  g.fillText(d.partyName, x0 + 12 + g.measureText('A/C of : ').width + 6, y + 32)
  g.fillText(`Date : ${fmtDate(d.ts)}`, split + 12, y + 30)
  g.fillText(`Time : ${fmtTime(d.ts)}`, split + 12, y + 60)
  // Balances box: Cash, Silver.
  y += 92
  g.strokeRect(x0, y, boxW, 140)
  g.beginPath()
  g.moveTo(x0, y + 70)
  g.lineTo(x0 + boxW, y + 70)
  g.stroke()
  const row = (label, value, s, top) => {
    g.textAlign = 'left'
    g.font = '22px Arial, sans-serif'
    g.fillText(label, x0 + 16, top + 42)
    g.textAlign = 'right'
    g.font = 'bold 22px Arial, sans-serif'
    g.fillText(value, x0 + boxW - 16, top + 32)
    g.font = '16px Arial, sans-serif'
    g.fillText(s, x0 + boxW - 16, top + 56)
  }
  row('Cash', `Rs. ${num(d.cash)}`, side(d.cash), y)
  row('Silver', `${num(d.metal)} Gm`, side(d.metal), y + 70)
  return new Promise((resolve) => c.toBlob(resolve, 'image/png'))
}

// Preview first, then Download (browser print -> Save as PDF), Share (a PNG
// picture of the slip) or Print receipt.
export default function Balance({ partyId, onBack }) {
  const [d, setD] = useState(null)
  const [error, setError] = useState('')
  const [printState, setPrintState] = useState('')

  useEffect(() => {
    getParty(partyId)
      .then((p) => setD({ partyName: p.name, cash: p.cash, metal: p.metal, ts: Date.now() }))
      .catch((e) => setError(e.message))
  }, [partyId])

  const save = () => {
    const prev = document.title
    document.title = `${d.partyName}-balance-${fmtDate(d.ts)}`
    window.print()
    document.title = prev
  }

  // Share the slip as a picture: the system share sheet where the browser has
  // one for files, otherwise the PNG is downloaded.
  const shareImage = async () => {
    try {
      const blob = await balanceImage(d)
      const name = `${d.partyName}-balance-${fmtDate(d.ts)}.png`.replace(/[\\/:*?"<>|]/g, '')
      const file = new File([blob], name, { type: 'image/png' })
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: `Balance ${d.partyName}` })
        return
      }
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = name
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 5000)
    } catch (e) {
      if (e?.name !== 'AbortError') window.alert(`Could not share: ${e.message}`)
    }
  }

  const print = async () => {
    setPrintState('printing')
    try {
      await printBalance(d, setPrintState)
      setPrintState('done')
      setTimeout(() => setPrintState((s) => (s === 'done' ? '' : s)), 3000)
    } catch (e) {
      setPrintState(e.message || 'Could not print')
    }
  }

  if (error) return <div className="est-state">{error}</div>
  if (!d) return <div className="est-state">Loading…</div>
  const busy = printState === 'printing' || printState === 'finding'

  return (
    <div className="est-page page">
      <div className="est-toolbar">
        <PageHeader title="Balance" subtitle={d.partyName} onBack={onBack} />
      </div>
      <div className="est-sheet">
        <BalanceSheet d={d} />
      </div>
      <div className="print-footer est-toolbar">
        <PrinterStatus printState={printState} />
        <div className="print-footer-buttons">
          <button type="button" className="btn btn-ghost btn-lg btn-square" onClick={save} aria-label="Download as PDF" title="Download as PDF">
            <IconDownload size={20} />
          </button>
          <button type="button" className="btn btn-ghost btn-lg btn-square" onClick={shareImage} aria-label="Share as picture" title="Share as picture">
            <IconShare size={20} />
          </button>
          <button type="button" className="btn btn-dark btn-lg btn-grow" onClick={print} disabled={busy} title="Print on the shop's receipt printer">
            <IconPrint size={18} />
            {printState === 'finding' ? 'Finding printer…' : printState === 'printing' ? 'Printing…' : printState === 'done' ? 'Printed' : 'Print receipt'}
          </button>
        </div>
      </div>
    </div>
  )
}
