import { IconBox } from './Icons'
import { itemTotals, labourRows, labourRowText, netShown, silverShown, wt2 } from '../calc'

const g = (n) => `${n < 0 ? '-' : ''}${Math.round(Math.abs(Number(n) || 0)).toLocaleString('en-IN')} g`

// stock (purchases only): { before, after, add } in grams, shown as a line under the item.
export default function ItemRow({ item, index, onChange, onOpenLabour, onOpenPackaging, onRemove, readOnly, stock }) {
  const totals = itemTotals(item)

  const update = (field, value) => onChange({ ...item, [field]: value })

  return (
    <div className="item-row">
      <div className="item-row-main">
        <span className="item-name-cell">
          {index + 1}. {item.name}
        </span>

        <input
          className="item-cell"
          type="number"
          value={item.qty}
          onChange={(e) => update('qty', e.target.value)}
          title="Quantity (g)"
          autoComplete="off"
          disabled={readOnly}
        />
        <span className="item-cell item-cell-readonly" title="Net weight (qty − packaging)">
          {wt2(netShown(item, totals.netWt))}g
        </span>
        <input
          className="item-cell item-cell-narrow"
          type="number"
          value={item.pct}
          onChange={(e) => update('pct', e.target.value)}
          title="Percentage"
          autoComplete="off"
          disabled={readOnly}
        />
        {readOnly ? (
          <span />
        ) : (
          <button type="button" className="item-remove" onClick={onRemove} title="Remove item">×</button>
        )}
      </div>

      <div className="item-row-sub">
        <div className="item-actions-left">
          <button type="button" className="pack-btn" onClick={onOpenPackaging} title="Packing (box) weight" aria-label="Packing (box) weight" disabled={readOnly}>
            <IconBox size={14} />
            {totals.packWt > 0 ? `Box ${round(totals.packWt)} g` : 'Box'}
          </button>
          <button type="button" className="add-labour-btn" onClick={onOpenLabour} disabled={readOnly}>
            {labourRows(item).length ? `Labour ${labourRows(item).map(labourRowText).join(' + ')}` : '+ Labour'}
          </button>
        </div>
        <div className="net-group">
          {labourRows(item).length > 0 && (
            <span className="labour-amount" title="Labour amount">Rs {round(totals.labour)}</span>
          )}
          <span className="net-wt-final" title="Silver (final net weight)">{wt2(silverShown(item, totals.finalNetWt))} g silver</span>
        </div>
      </div>
      {stock && (
        <div className="stock-line">
          <span>
            Stock {g(stock.before)} → {g(stock.after)}
          </span>
          <b>+{g(stock.add)}</b>
        </div>
      )}
    </div>
  )
}

function round(n) {
  return Math.round(Number(n) || 0)
}
