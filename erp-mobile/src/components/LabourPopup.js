import { useState } from 'react'
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { labourRowCharge } from '../calc'
import { createId } from '../id'
import { useTheme } from '../theme'

const newRow = () => ({ id: createId('labour'), mode: 'weight', rate: '', qty: '', ratePerKg: '' })
const round = (n) => Math.round(Number(n) || 0)

// Several labour charges per item, each per kg (on net weight) or per piece.
// "+" adds a row, like packaging. netWt: the item's net weight, for the amounts.
export default function LabourPopup({ visible, initial, netWt, onSave, onClose }) {
  const theme = useTheme()
  const styles = makeStyles(theme)
  const [rows, setRows] = useState(() => (initial && initial.length ? initial : [newRow()]))

  const update = (id, field, value) => setRows((r) => r.map((row) => (row.id === id ? { ...row, [field]: value } : row)))
  const toggleMode = (id) =>
    setRows((r) => r.map((row) => (row.id === id ? { ...row, mode: row.mode === 'piece' ? 'weight' : 'piece' } : row)))
  const removeRow = (id) => setRows((r) => r.filter((row) => row.id !== id))
  const total = rows.reduce((sum, row) => sum + labourRowCharge(row, netWt), 0)

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.card} onPress={() => {}}>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
            <Text style={styles.header}>LABOUR CHARGE</Text>

            <View style={styles.tableRow}>
              <Text style={[styles.headText, styles.colRate]}>Rs</Text>
              <Text style={[styles.headText, styles.colMode]}>Per</Text>
              <Text style={[styles.headText, styles.colQty]}>pc</Text>
              <Text style={[styles.headText, styles.colAmt]}>Amt</Text>
              <View style={styles.colRemove} />
            </View>
            {rows.map((row) => (
              <View style={styles.tableRow} key={row.id}>
                <TextInput
                  style={[styles.cellInput, styles.colRate]}
                  keyboardType="numeric"
                  placeholder={row.mode === 'piece' ? 'Rs/pc' : 'Rs/kg'}
                  placeholderTextColor={theme.inkSoft}
                  value={String(row.mode === 'piece' ? row.rate : row.ratePerKg)}
                  onChangeText={(t) => update(row.id, row.mode === 'piece' ? 'rate' : 'ratePerKg', t)}
                />
                <Pressable style={[styles.modeBtn, styles.colMode]} onPress={() => toggleMode(row.id)}>
                  <Text style={styles.modeText}>{row.mode === 'piece' ? 'pc' : 'kg'}</Text>
                </Pressable>
                {row.mode === 'piece' ? (
                  <TextInput
                    style={[styles.cellInput, styles.colQty]}
                    keyboardType="numeric"
                    placeholder="pc"
                    placeholderTextColor={theme.inkSoft}
                    value={String(row.qty)}
                    onChangeText={(t) => update(row.id, 'qty', t)}
                  />
                ) : (
                  <Text style={[styles.cellText, styles.colQty, styles.center]}>—</Text>
                )}
                <Text style={[styles.cellText, styles.colAmt]}>Rs{round(labourRowCharge(row, netWt))}</Text>
                <Pressable style={styles.colRemove} onPress={() => removeRow(row.id)} hitSlop={8}>
                  <Text style={styles.removeText}>×</Text>
                </Pressable>
              </View>
            ))}

            <Pressable style={styles.plusBtn} onPress={() => setRows((r) => [...r, newRow()])}>
              <Text style={styles.plusBtnText}>+</Text>
            </Pressable>
            <Text style={styles.note}>Total labour: Rs {round(total)}</Text>

            <View style={styles.actions}>
              <Pressable style={styles.ghostBtn} onPress={onClose}>
                <Text style={styles.ghostBtnText}>Cancel</Text>
              </Pressable>
              <Pressable
                style={styles.primaryBtn}
                onPress={() => {
                  // Rows without a rate are dropped.
                  onSave(rows.filter((r) => Number(r.mode === 'piece' ? r.rate : r.ratePerKg) > 0))
                  onClose()
                }}
              >
                <Text style={styles.primaryBtnText}>SAVE</Text>
              </Pressable>
            </View>
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  )
}

function makeStyles(theme) {
  return StyleSheet.create({
    backdrop: {
      flex: 1,
      backgroundColor: 'rgba(0,0,0,0.4)',
      alignItems: 'center',
      justifyContent: 'center',
      padding: 20,
    },
    card: {
      width: '100%',
      maxWidth: 340,
      backgroundColor: theme.cardBg,
      borderWidth: 1,
      borderColor: theme.border,
      borderRadius: 16,
      maxHeight: '88%',
    },
    content: { padding: 16, gap: 10 },
    tableRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    headText: { fontSize: 11, fontWeight: '700', color: theme.inkSoft, textTransform: 'uppercase' },
    colRate: { flex: 1.3 },
    colMode: { width: 40 },
    colQty: { flex: 0.9 },
    colAmt: { flex: 1 },
    colRemove: { width: 20 },
    center: { textAlign: 'center' },
    cellInput: {
      borderWidth: 1,
      borderColor: theme.borderStrong,
      borderRadius: 6,
      paddingVertical: 5,
      paddingHorizontal: 6,
      fontSize: 13,
      color: theme.ink,
    },
    cellText: { fontSize: 12, color: theme.ink },
    modeBtn: { borderWidth: 1, borderColor: theme.accent, borderRadius: 6, paddingVertical: 6, alignItems: 'center' },
    modeText: { fontSize: 12, fontWeight: '600', color: theme.accent },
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
    },
    plusBtnText: { fontSize: 16, color: theme.ink },
    note: { fontSize: 12, color: theme.inkSoft, textAlign: 'center' },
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
    },
    row: { flexDirection: 'row', gap: 8 },
    input: {
      flex: 1,
      borderWidth: 1,
      borderColor: theme.borderStrong,
      borderRadius: 8,
      paddingVertical: 8,
      paddingHorizontal: 10,
      fontSize: 14,
      color: theme.ink,
    },
    inputWide: { flex: undefined, width: '100%' },
    inputDisabled: { opacity: 0.4 },
    toggleBtn: {
      flex: 1,
      borderWidth: 1,
      borderColor: theme.borderStrong,
      borderRadius: 8,
      paddingVertical: 9,
      alignItems: 'center',
    },
    toggleBtnActive: { backgroundColor: theme.accent, borderColor: theme.accent },
    toggleText: { fontSize: 14, color: theme.ink },
    toggleTextActive: { color: theme.accentInk, fontWeight: '600' },
    actions: { flexDirection: 'row', gap: 8, marginTop: 4 },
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
