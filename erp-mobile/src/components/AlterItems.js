import { useEffect, useState } from 'react'
import AlterList from './AlterList'
import { getItems } from '../db'

const rateText = (i) => (i.rate == null ? 'No labour rate' : `Rs ${i.rate}${i.rateMode === 'piece' ? '/pc' : '/kg'}`)

export default function AlterItems({ onSwitch, onAdd, onOpen }) {
  const [items, setItems] = useState([])
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    getItems()
      .then(setItems)
      .finally(() => setLoaded(true))
  }, [])

  const rows = items.map((i) => ({
    id: i.id,
    name: i.name,
    description: i.description,
    right: [
      { text: `${i.pct}%`, tone: 'ink' },
      { text: rateText(i), tone: 'inkSoft' },
    ],
  }))

  return (
    <AlterList
      segment="items"
      onSwitch={onSwitch}
      title="Items"
      searchPlaceholder="Search items"
      rows={rows}
      loaded={loaded}
      addLabel="Add item"
      emptyText="No items yet. Tap “Add item”."
      onAdd={onAdd}
      onOpen={(r) => onOpen(items.find((i) => i.id === r.id))}
    />
  )
}
