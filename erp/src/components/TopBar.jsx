import { useState } from 'react'
import { IconBack, IconCalendar, IconPrint } from './Icons'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

function formatDate(iso) {
  if (!iso) return ''
  const [y, m, d] = iso.split('-')
  return `${Number(d)} ${MONTHS[Number(m) - 1]} ${y}`
}

function formatTime12h(hhmm) {
  if (!hhmm) return ''
  const [hStr, mStr] = hhmm.split(':')
  let h = Number(hStr)
  const ampm = h >= 12 ? 'PM' : 'AM'
  h = h % 12 || 12
  return `${h}:${mStr} ${ampm}`
}

// Sale page header: back, title with the sale number, and date / time chips
// (tap to change while the sale is editable).
// billName: 'Sale' or 'Purchase'.
export default function TopBar({ title = 'Sale', billName = 'Sale', readOnly, onBack, onPrint, invoiceNo, date, onDateChange, time, onTimeChange }) {
  const [editingDate, setEditingDate] = useState(false)
  const [editingTime, setEditingTime] = useState(false)

  return (
    <div className="page-header sale-header">
      <button type="button" className="icon-btn icon-btn-plain" aria-label="Back" onClick={onBack}>
        <IconBack size={22} />
      </button>
      <div className="page-header-title">
        <h1>{title}</h1>
        {invoiceNo !== '' && <span>{billName} #{invoiceNo}</span>}
      </div>
      <div className="page-header-actions">
        <span className="when-chip">
          <IconCalendar size={15} />
          {editingDate ? (
            <input
              type="date"
              aria-label="Sale date"
              value={date}
              autoFocus
              autoComplete="off"
              onChange={(e) => onDateChange(e.target.value)}
              onBlur={() => setEditingDate(false)}
            />
          ) : (
            <button type="button" onClick={() => setEditingDate(true)} disabled={readOnly} aria-label="Change sale date">
              {formatDate(date)}
            </button>
          )}
          <span aria-hidden="true">·</span>
          {editingTime ? (
            <input
              type="time"
              aria-label="Sale time"
              value={time}
              autoFocus
              autoComplete="off"
              onChange={(e) => onTimeChange(e.target.value)}
              onBlur={() => setEditingTime(false)}
            />
          ) : (
            <button type="button" onClick={() => setEditingTime(true)} disabled={readOnly} aria-label="Change sale time">
              {formatTime12h(time)}
            </button>
          )}
        </span>
        {onPrint && (
          <button type="button" className="icon-btn" aria-label="Bill and print" title="Bill and print" onClick={onPrint}>
            <IconPrint size={19} />
          </button>
        )}
      </div>
    </div>
  )
}
