import { useState } from 'react'
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { metalRowNetWeight, transactionEffect } from '../calc'
import { LIVE_METAL_RATE } from '../data'
import { createId } from '../id'
import { useTheme } from '../theme'

const round = (n) => Math.round(Number(n) || 0)
const round4 = (n) => Math.round((Number(n) || 0) * 10000) / 10000

// Metal of a Transaction In/Out: rows of weight x tunch (fine), and/or Bhav katna,
// which settles a typed number of grams at the bhav; the value of those grams moves
// to the cash side (added to what is owed in cash unless it is paid as Cash).
export default function TxnMetalPopup({ direction, initial, onSave, onClose }) {
  const theme = useTheme()
  const styles = makeStyles(theme)
  const [rows, setRows] = useState(() => initial?.rows ?? [])
  const [katnaOn, setKatnaOn] = useState(initial?.katnaOn ?? false)
  const [katnaWt, setKatnaWt] = useState(initial?.katnaWt ?? '')
  const [rate, setRate] = useState(String(initial?.rate || LIVE_METAL_RATE))
  const isIn = direction === 'in'

  const addRow = () => setRows((r) => [...r, { id: createId('metalrow'), wt: '', tunch: '' }])
  const updateRow = (id, field, value) => setRows((r) => r.map((row) => (row.id === id ? { ...row, [field]: value } : row)))
  const removeRow = (id) => setRows((r) => r.filter((row) => row.id !== id))

  const fx = transactionEffect({ direction, rows, katnaWt: katnaOn ? katnaWt : 0, rate })

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.card} onPress={() => {}}>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
            <Text style={styles.header}>METAL · {isIn ? 'RECEIVED' : 'GIVEN'}</Text>

            <View style={styles.tableHead}>
              <Text style={[styles.tableHeadText, styles.col]}>Wt</Text>
              <Text style={[styles.tableHeadText, styles.col]}>Tunch</Text>
              <Text style={[styles.tableHeadText, styles.col]}>Nt wt</Text>
              <View style={styles.colRemove} />
            </View>
            {rows.map((row) => (
              <View style={styles.tableRow} key={row.id}>
                <TextInput style={[styles.rowInput, styles.col]} keyboardType="numeric" value={String(row.wt)} onChangeText={(t) => updateRow(row.id, 'wt', t)} />
                <TextInput style={[styles.rowInput, styles.col]} keyboardType="numeric" value={String(row.tunch)} onChangeText={(t) => updateRow(row.id, 'tunch', t)} />
                <Text style={[styles.rowValue, styles.col]}>{round(metalRowNetWeight(row))}g</Text>
                <Pressable style={styles.colRemove} onPress={() => removeRow(row.id)} hitSlop={8}>
                  <Text style={styles.removeText}>×</Text>
                </Pressable>
              </View>
            ))}
            <Pressable style={styles.plusBtn} onPress={addRow}>
              <Text style={styles.plusBtnText}>+</Text>
            </Pressable>

            <View style={styles.line}>
              <Text style={styles.lineText}>Metal fine</Text>
              <Text style={styles.lineText}>{round(fx.fine)}g</Text>
            </View>

            <Pressable style={[styles.toggleBtn, katnaOn && styles.toggleBtnActive]} onPress={() => setKatnaOn((v) => !v)}>
              <Text style={[styles.toggleText, katnaOn && styles.toggleTextActive]}>Bhav katna</Text>
            </Pressable>

            {katnaOn && (
              <>
                <View style={styles.row}>
                  <View style={styles.chip}>
                    <Text style={styles.chipText}>Katna wt (g)</Text>
                  </View>
                  <TextInput style={styles.input} keyboardType="numeric" value={String(katnaWt)} onChangeText={setKatnaWt} />
                </View>
                <View style={styles.row}>
                  <View style={styles.chip}>
                    <Text style={styles.chipText}>LIVE {LIVE_METAL_RATE}</Text>
                  </View>
                  <TextInput style={styles.input} keyboardType="numeric" value={rate} onChangeText={setRate} />
                </View>
                <Text style={styles.note}>
                  Rs {rate || 0} x {round4(fx.katna / 1000)} = Rs {round(fx.value)}
                </Text>
              </>
            )}

            <View style={styles.total}>
              <Text style={styles.totalText}>Metal {isIn ? 'settled' : 'given'}</Text>
              <Text style={styles.totalText}>{round(fx.fine + fx.katna)}g</Text>
            </View>
            {fx.value > 0 && (
              <View style={styles.line}>
                <Text style={styles.lineText}>{isIn ? 'Cash added to what is owed' : 'Cash deducted from what is owed'}</Text>
                <Text style={styles.lineText}>Rs {round(fx.value)}</Text>
              </View>
            )}

            <View style={styles.actions}>
              <Pressable style={styles.ghostBtn} onPress={onClose}>
                <Text style={styles.ghostBtnText}>Cancel</Text>
              </Pressable>
              <Pressable
                style={styles.primaryBtn}
                onPress={() => {
                  onSave({ rows, katnaOn, katnaWt, rate })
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
    backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', alignItems: 'center', justifyContent: 'center', padding: 20 },
    card: {
      width: '100%',
      maxWidth: 360,
      maxHeight: '88%',
      backgroundColor: theme.cardBg,
      borderWidth: 1,
      borderColor: theme.border,
      borderRadius: 16,
    },
    content: { padding: 16, gap: 8 },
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
    chip: {
      flex: 1,
      borderWidth: 1,
      borderColor: theme.borderStrong,
      borderRadius: 8,
      paddingVertical: 6,
      paddingHorizontal: 10,
      backgroundColor: theme.chipBg,
      alignItems: 'center',
    },
    chipText: { fontSize: 13, color: theme.ink },
    input: {
      flex: 1,
      borderWidth: 1,
      borderColor: theme.borderStrong,
      borderRadius: 8,
      paddingVertical: 7,
      paddingHorizontal: 10,
      fontSize: 13,
      color: theme.ink,
    },
    tableHead: { flexDirection: 'row', alignItems: 'center', marginTop: 4 },
    tableHeadText: { fontSize: 11, fontWeight: '700', color: theme.inkSoft, textTransform: 'uppercase' },
    col: { flex: 1 },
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
    },
    plusBtnText: { fontSize: 16, color: theme.ink },
    toggleBtn: { borderWidth: 1, borderColor: theme.borderStrong, borderRadius: 8, paddingVertical: 9, alignItems: 'center' },
    toggleBtnActive: { backgroundColor: theme.accent, borderColor: theme.accent },
    toggleText: { fontSize: 14, color: theme.ink },
    toggleTextActive: { color: theme.accentInk, fontWeight: '600' },
    line: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
    lineText: { fontSize: 12, color: theme.inkSoft, flexShrink: 1 },
    note: { fontSize: 12, color: theme.inkSoft, textAlign: 'center' },
    total: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      borderWidth: 1,
      borderColor: theme.borderStrong,
      borderRadius: 8,
      paddingVertical: 8,
      paddingHorizontal: 10,
      backgroundColor: theme.chipBg,
    },
    totalText: { fontSize: 14, fontWeight: '700', color: theme.ink },
    actions: { flexDirection: 'row', gap: 8, marginTop: 4 },
    ghostBtn: { flex: 1, borderWidth: 1, borderColor: theme.borderStrong, borderRadius: 10, paddingVertical: 10, alignItems: 'center' },
    ghostBtnText: { fontSize: 13, fontWeight: '600', color: theme.ink },
    primaryBtn: { flex: 1, backgroundColor: theme.accent, borderRadius: 10, paddingVertical: 10, alignItems: 'center' },
    primaryBtnText: { fontSize: 13, fontWeight: '700', color: theme.accentInk },
  })
}
