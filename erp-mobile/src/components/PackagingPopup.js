import { useState } from 'react'
import { StyleSheet, Text, TextInput, View } from 'react-native'
import Pressable from './Pressable'
import Icon from './Icon'
import PopupFrame from './PopupFrame'
import { createId } from '../id'
import { packRowWeight, round2 } from '../calc'
import { useTheme } from '../theme'

export default function PackagingPopup({ visible, initial, onSave, onClose }) {
  const theme = useTheme()
  const [rows, setRows] = useState(() => (initial && initial.length ? initial : []))
  const styles = makeStyles(theme)

  const addRow = () => setRows((r) => [...r, { id: createId('pkgrow'), wtG: '', qnt: '' }])
  const updateRow = (id, field, value) =>
    setRows((r) => r.map((row) => (row.id === id ? { ...row, [field]: value } : row)))
  const removeRow = (id) => setRows((r) => r.filter((row) => row.id !== id))

  // To 2 decimals (no 0.30000000000000004).
  const totalWt = round2(rows.reduce((sum, row) => sum + packRowWeight(row), 0))

  return (
    <PopupFrame visible={visible} onClose={onClose} maxWidth={340} contentStyle={{ gap: 8 }}>
          <Text style={styles.header}>ADD PACKAGING</Text>

          <View style={styles.tableHead}>
            <Text style={[styles.tableHeadText, styles.colWt]}>wt(g)</Text>
            <Text style={[styles.tableHeadText, styles.colQnt]}>qnt</Text>
            <Text style={[styles.tableHeadText, styles.colNet]}>Net wt</Text>
            <View style={styles.colRemove} />
          </View>

          {rows.map((row) => (
            <View style={styles.tableRow} key={row.id}>
              <TextInput
                style={[styles.rowInput, styles.colWt]}
                keyboardType="numeric"
                value={String(row.wtG)}
                onChangeText={(t) => updateRow(row.id, 'wtG', t)}
              />
              <TextInput
                style={[styles.rowInput, styles.colQnt]}
                keyboardType="numeric"
                value={String(row.qnt)}
                onChangeText={(t) => updateRow(row.id, 'qnt', t)}
              />
              <Text style={[styles.rowValue, styles.colNet]}>
                {packRowWeight(row)}g
              </Text>
              <Pressable style={styles.colRemove} onPress={() => removeRow(row.id)} hitSlop={8}>
                <Icon name="close" size={16} color={theme.inkSoft} />
              </Pressable>
            </View>
          ))}

          <Pressable style={styles.plusBtn} onPress={addRow}>
            <Text style={styles.plusBtnText}>+</Text>
          </Pressable>

          <Text style={styles.note}>Total packaging: {totalWt}g</Text>

          <View style={styles.actions}>
            <Pressable style={styles.ghostBtn} onPress={onClose}>
              <Text style={styles.ghostBtnText}>Cancel</Text>
            </Pressable>
            <Pressable
              style={styles.primaryBtn}
              onPress={() => {
                onSave(rows)
                onClose()
              }}
            >
              <Text style={styles.primaryBtnText}>SAVE</Text>
            </Pressable>
          </View>
    </PopupFrame>
  )
}

function makeStyles(theme) {
  return StyleSheet.create({
    header: {
      fontWeight: '700',
      fontSize: 14,
      letterSpacing: 0.4,
      textAlign: 'center',
      color: theme.ink,
      borderBottomWidth: 1,
      borderStyle: 'dashed',
      borderColor: theme.border,
      paddingBottom: 8,
      marginBottom: 2,
    },
    tableHead: { flexDirection: 'row', alignItems: 'center' },
    tableHeadText: {
      fontSize: 11,
      fontWeight: '700',
      color: theme.inkSoft,
      textTransform: 'uppercase',
    },
    colWt: { flex: 1 },
    colQnt: { flex: 1 },
    colNet: { flex: 1 },
    colRemove: { width: 20 },
    tableRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    rowInput: {
      borderWidth: 1,
      borderColor: theme.borderStrong,
      borderRadius: 6,
      paddingVertical: 5,
      paddingHorizontal: 6,
      fontSize: 12,
      color: theme.ink,
    },
    rowValue: { fontSize: 12, color: theme.ink },
    removeText: { fontSize: 14, color: theme.inkSoft },
    plusBtn: {
      alignSelf: 'center',
      width: 32,
      height: 32,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: theme.borderStrong,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: 4,
    },
    plusBtnText: { fontSize: 16, color: theme.ink },
    note: {
      fontSize: 12,
      color: theme.inkSoft,
      textAlign: 'center',
      borderTopWidth: 1,
      borderStyle: 'dashed',
      borderColor: theme.border,
      paddingTop: 8,
    },
    actions: { flexDirection: 'row', gap: 8 },
    ghostBtn: {
      flex: 1,
      borderWidth: 1,
      borderColor: theme.borderStrong,
      borderRadius: 10,
      paddingVertical: 10,
      alignItems: 'center',
    },
    ghostBtnText: { fontSize: 13, fontWeight: '600', color: theme.ink },
    primaryBtn: {
      flex: 1,
      backgroundColor: theme.accent,
      borderRadius: 10,
      paddingVertical: 10,
      alignItems: 'center',
    },
    primaryBtnText: { fontSize: 13, fontWeight: '700', color: theme.accentInk },
  })
}
