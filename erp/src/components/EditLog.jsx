import { describeDetail, fmtClock, fmtDMY, gramsText, money } from '../txn'

const amounts = (cash, metal) => `Rs ${money(cash)} · ${gramsText(metal)}`

// What one log entry says. Sale entries carry `received`; transactions don't.
function describe(e, prev) {
  const sale = e.received != null
  // A transaction is described as it was typed (cash, metal, bhav katna) when known.
  const typed = (x) => (x.detail ? describeDetail(x.detail) : amounts(x.cash, x.metal))
  const got = e.billKind === 'purchase' ? 'paid' : 'received'
  const now = sale ? `Rs ${money(e.cash)} billed · Rs ${money(e.received)} ${got} · ${gramsText(e.metal)} metal` : typed(e)
  if (e.kind === 'created') return now
  const was = sale
    ? `Previous entry reversed (${amounts(e.previous.cash, e.previous.metal)})`
    : `Changed from ${prev ? typed(prev) : amounts(e.previous.cash, e.previous.metal)}`
  return `${was} → now ${now}`
}

// Edit trail shown at the bottom of an opened sale or transaction. It is part of
// the on-screen view only and is never printed.
export default function EditLog({ entries }) {
  if (!entries || entries.length === 0) return null
  return (
    <div className="edit-log">
      <div className="edit-log-title">Edit log</div>
      {entries.map((e, i) => (
        <div className="edit-log-row" key={i}>
          <div className="edit-log-head">
            <b>{e.kind === 'created' ? 'Created' : 'Edited'}</b>
            <span>
              {fmtDMY(e.ts)} {fmtClock(e.ts)}
            </span>
          </div>
          <div className="edit-log-text">{describe(e, entries[i - 1])}</div>
        </div>
      ))}
      {entries.length === 1 && <div className="edit-log-empty">Not edited since it was created.</div>}
    </div>
  )
}
