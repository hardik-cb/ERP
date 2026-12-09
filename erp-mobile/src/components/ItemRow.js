import { StyleSheet, Text, TextInput, View } from 'react-native'
import Pressable from './Pressable'
import Icon from './Icon'
import { itemTotals, labourRows, labourRowText, netShown, silverShown, wt2 } from '../calc'
import { useTheme } from '../theme'

const g = (n) => `${n < 0 ? '-' : ''}${Math.round(Math.abs(Number(n) || 0)).toLocaleString('en-IN')} g`

// stock (purchases only): { before, after, add } in grams, shown as a line under the item.
export default function ItemRow({ item, index, onChange, onOpenLabour, onOpenPackaging, onRemove, readOnly, stock }) {
  const theme = useTheme()
  const totals = itemTotals(item)
  const styles = makeStyles(theme)

  const update = (field, value) => onChange({ ...item, [field]: value })

  return (
    <View style={styles.row}>
      <View style={styles.mainRow}>
        <Text style={styles.nameCell} numberOfLines={1}>
          {index + 1}. {item.name}
        </Text>

        <TextInput
          style={styles.cell}
          keyboardType="numeric"
          value={String(item.qty)}
          onChangeText={(t) => update('qty', t)}
          editable={!readOnly}
        />
        <Text style={styles.cellReadonly}>{wt2(netShown(item, totals.netWt))}g</Text>
        <TextInput
          style={styles.cellNarrow}
          keyboardType="numeric"
          value={String(item.pct)}
          onChangeText={(t) => update('pct', t)}
          editable={!readOnly}
        />
        {readOnly ? (
          <View style={styles.removeSpacer} />
        ) : (
          <Pressable onPress={onRemove} hitSlop={8}>
            <Icon name="close" size={16} color={theme.inkSoft} />
          </Pressable>
        )}
      </View>

      <View style={styles.subRow}>
        <View style={styles.actionsLeft}>
          <Pressable style={styles.packBtn} onPress={onOpenPackaging} disabled={readOnly}>
            {totals.packWt > 0 ? (
              <Text style={styles.packBtnText}>{`${round(totals.packWt)}g`}</Text>
            ) : (
              <Icon name="package" size={18} color={theme.ink} />
            )}
          </Pressable>
          <Pressable style={styles.labourBtn} onPress={onOpenLabour} disabled={readOnly}>
            <Text style={styles.labourBtnText}>
              {labourRows(item).length ? labourRows(item).map(labourRowText).join(' + ') : 'ADD LABOUR'}
            </Text>
          </Pressable>
        </View>
        <View style={styles.netGroup}>
          {labourRows(item).length > 0 && (
            <View style={styles.labourAmount}>
              <Text style={styles.labourAmountText}>Rs{round(totals.labour)}</Text>
            </View>
          )}
          <Text style={styles.netWtFinal}>{wt2(silverShown(item, totals.finalNetWt))}g</Text>
        </View>
      </View>
      {stock && (
        <View style={styles.stockLine}>
          <Icon name="plus" size={14} color={theme.jama} strokeWidth={2.4} />
          <Text style={styles.stockText}>
            Stock {g(stock.before)} → {g(stock.after)}
          </Text>
          <Text style={styles.stockAdd}>+{g(stock.add)}</Text>
        </View>
      )}
    </View>
  )
}

function round(n) {
  return Math.round(Number(n) || 0)
}

function makeStyles(theme) {
  return StyleSheet.create({
    stockLine: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: theme.jamaSoft, borderRadius: 10, paddingVertical: 6, paddingHorizontal: 10 },
    stockText: { flex: 1, fontSize: 13, fontWeight: '600', color: theme.jama },
    stockAdd: { fontSize: 13, fontWeight: '700', color: theme.jama },
    row: {
      borderBottomWidth: 1,
      borderStyle: 'dashed',
      borderColor: theme.border,
      paddingBottom: 10,
      gap: 6,
    },
    mainRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    nameCell: { flex: 1, fontSize: 13, color: theme.ink },
    cell: {
      width: 52,
      borderWidth: 1,
      borderColor: theme.borderStrong,
      borderRadius: 8,
      paddingVertical: 5,
      paddingHorizontal: 4,
      fontSize: 13,
      textAlign: 'center',
      color: theme.ink,
    },
    cellNarrow: {
      width: 44,
      borderWidth: 1,
      borderColor: theme.borderStrong,
      borderRadius: 8,
      paddingVertical: 5,
      paddingHorizontal: 2,
      fontSize: 13,
      textAlign: 'center',
      color: theme.ink,
    },
    cellReadonly: {
      width: 52,
      borderWidth: 1,
      borderStyle: 'dashed',
      borderColor: theme.border,
      borderRadius: 8,
      paddingVertical: 5,
      fontSize: 13,
      textAlign: 'center',
      color: theme.inkSoft,
    },
    removeSpacer: { width: 21 },
    removeText: { fontSize: 17, color: theme.inkSoft, paddingHorizontal: 2 },
    subRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    actionsLeft: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    packBtn: {
      borderWidth: 1,
      borderColor: theme.borderStrong,
      borderRadius: 8,
      paddingVertical: 6,
      paddingHorizontal: 12,
      backgroundColor: theme.chipBg,
    },
    packBtnText: { fontSize: 12, color: theme.ink },
    labourBtn: {
      borderWidth: 1,
      borderColor: theme.borderStrong,
      borderRadius: 8,
      paddingVertical: 6,
      paddingHorizontal: 12,
    },
    labourBtnText: { fontSize: 12, color: theme.ink },
    netGroup: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    labourAmount: {
      borderWidth: 1,
      borderColor: theme.borderStrong,
      borderRadius: 8,
      paddingVertical: 5,
      paddingHorizontal: 10,
      backgroundColor: theme.chipBg,
    },
    labourAmountText: { fontSize: 12, fontWeight: '600', color: theme.ink },
    netWtFinal: {
      fontSize: 12,
      color: theme.inkSoft,
      borderWidth: 1,
      borderStyle: 'dashed',
      borderColor: theme.border,
      borderRadius: 8,
      paddingVertical: 5,
      paddingHorizontal: 10,
    },
  })
}
