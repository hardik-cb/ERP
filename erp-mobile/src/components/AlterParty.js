import { useEffect, useState } from 'react'
import AlterList from './AlterList'
import { listParties } from '../db'
import { gramsText, money, sideText } from '../txn'

// Naam (owes the shop) amber, Jama (shop owes) teal.
const tone = (n) => (n > 0 ? 'naam' : n < 0 ? 'jama' : 'inkSoft')

// Only what is outstanding: cash and/or metal, each with its side; else "Settled".
function outstanding(p) {
  const out = [
    Math.round(p.cash) && { text: `Rs ${money(p.cash)} ${sideText(p.cash)}`, tone: tone(p.cash) },
    Math.round(p.metal) && { text: `${gramsText(p.metal)} ${sideText(p.metal)}`, tone: tone(p.metal) },
  ].filter(Boolean)
  return out.length ? out : [{ text: 'Settled', tone: 'inkSoft' }]
}

export default function AlterParty({ onSwitch, onAdd, onOpen }) {
  const [rows, setRows] = useState([])
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    listParties()
      .then((ps) =>
        setRows(
          ps.map((p) => ({
            id: p.id,
            name: p.name,
            description: p.description,
            // Only what is outstanding: cash and/or metal, each with its side.
            right: outstanding(p),
          }))
        )
      )
      .finally(() => setLoaded(true))
  }, [])

  return (
    <AlterList
      segment="parties"
      onSwitch={onSwitch}
      title="Parties"
      searchPlaceholder="Search parties"
      rows={rows}
      loaded={loaded}
      addLabel="Add party"
      emptyText="No parties yet. Tap “Add party”."
      onAdd={onAdd}
      onOpen={(r) => onOpen(r)}
    />
  )
}
