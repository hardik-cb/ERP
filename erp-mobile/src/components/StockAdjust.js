import { useEffect, useState } from 'react'
import { leave, useChanged, useLeaveGuard } from '../leaveGuard'
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import Pressable from './Pressable'
import Icon from './Icon'
import PageHeader, { pageTopPadding } from './PageHeader'
import KeyboardScreen from './KeyboardScreen'
import AddItemSearch from './AddItemSearch'
import { addStockAdjustment, getStockMap } from '../db'
import { useTheme } from '../theme'
import Alert from '../alert'

const REASONS = {
  in: ['Opening stock', 'Counted more', 'Returned', 'Other'],
  out: ['Damaged', 'Melted', 'Counted less', 'Sample / gift', 'Other'],
}
const grams = (n) => `${n < 0 ? '-' : ''}${Math.round(Math.abs(Number(n) || 0)).toLocaleString('en-IN')} g`

// Manual stock change for one item: add (opening stock, recount...) or remove
// (damaged, melted...), always with a reason. `name` preselects the item.
export default function StockAdjust({ name: initialName, onBack, onDone }) {
  const theme = useTheme()
  const styles = makeStyles(theme)
  const [name, setName] = useState(initialName || '')
  const [direction, setDirection] = useState('in')
  const [wt, setWt] = useState('')
  const [reason, setReason] = useState('Opening stock')
  const [note, setNote] = useState('')
  const [stockMap, setStockMap] = useState({})
  const [saving, setSaving] = useState(false)
  // Unsaved changes: back asks before leaving (leaveGuard.js).
  useLeaveGuard(useChanged(true, { name: initialName ? null : name, direction, wt, reason, note }))

  useEffect(() => {
    getStockMap().then(setStockMap).catch(() => {})
  }, [])

  const now = stockMap[name.trim().toLowerCase()] || 0
  const change = (direction === 'out' ? -1 : 1) * (Number(wt) || 0)

  const pickDirection = (d) => {
    setDirection(d)
    setReason(REASONS[d][0])
  }

  const save = async () => {
    setSaving(true)
    try {
      await addStockAdjustment({ name, direction, wt, reason, note })
      onDone(name.trim())
    } catch (e) {
      setSaving(false)
      Alert.alert('Could not save', String(e?.message || e))
    }
  }

  return (
    <View style={styles.root}>
      <PageHeader title="Adjust stock" onBack={() => leave(onBack)} />
      <KeyboardScreen>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={[styles.card, styles.cardTop]}>
            <Text style={styles.label}>ITEM</Text>
            {name ? (
              <View style={styles.picked}>
                <Text style={styles.pickedName}>{name}</Text>
                {!initialName && (
                  <Pressable hitSlop={8} onPress={() => setName('')} accessibilityLabel="Change item">
                    <Icon name="close" size={18} color={theme.inkSoft} />
                  </Pressable>
                )}
              </View>
            ) : (
              <AddItemSearch onAdd={(item) => setName(item.name)} />
            )}
            {!!name && <Text style={styles.hint}>In stock now {grams(now)}</Text>}
          </View>

          <View style={styles.card}>
            <View style={styles.segment}>
              {[
                ['in', 'Add to stock'],
                ['out', 'Remove from stock'],
              ].map(([d, label]) => (
                <Pressable key={d} style={[styles.segBtn, direction === d && styles.segOn]} onPress={() => pickDirection(d)}>
                  <Text style={[styles.segText, direction === d && styles.segTextOn]}>{label}</Text>
                </Pressable>
              ))}
            </View>

            <Text style={styles.label}>NET WEIGHT G</Text>
            <TextInput style={styles.input} keyboardType="numeric" value={wt} onChangeText={setWt} placeholder="0" placeholderTextColor={theme.inkSoft} />

            <Text style={styles.label}>REASON</Text>
            <View style={styles.chips}>
              {REASONS[direction].map((r) => (
                <Pressable key={r} style={[styles.chip, reason === r && styles.chipOn]} onPress={() => setReason(r)}>
                  <Text style={[styles.chipText, reason === r && styles.chipTextOn]}>{r}</Text>
                </Pressable>
              ))}
            </View>

            <Text style={styles.label}>NOTE</Text>
            <TextInput style={styles.input} value={note} onChangeText={setNote} placeholder="Optional, e.g. sent for melting" placeholderTextColor={theme.inkSoft} />

            {!!name && (
              <View style={styles.after}>
                <Text style={styles.afterLabel}>Stock after</Text>
                <Text style={styles.afterValue}>{grams(now + change)}</Text>
              </View>
            )}
          </View>

          <Pressable style={[styles.saveBtn, saving && styles.off]} onPress={save} disabled={saving}>
            <Text style={styles.saveText}>{saving ? 'SAVING…' : 'SAVE ADJUSTMENT'}</Text>
          </Pressable>
        </ScrollView>
      </KeyboardScreen>
    </View>
  )
}

function makeStyles(theme) {
  return StyleSheet.create({
    root: { flex: 1, backgroundColor: theme.bg, paddingTop: pageTopPadding },
    content: { padding: 16, paddingBottom: 40, gap: 12 },
    card: { backgroundColor: theme.cardBg, borderRadius: 16, padding: 14, gap: 10 },
    cardTop: { zIndex: 10 },
    label: { fontSize: 12, fontWeight: '700', letterSpacing: 0.4, color: theme.inkSoft },
    picked: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 },
    pickedName: { fontSize: 17, fontWeight: '700', color: theme.ink },
    hint: { fontSize: 13, color: theme.inkSoft },
    segment: { flexDirection: 'row', backgroundColor: theme.border, borderRadius: 12, padding: 3 },
    segBtn: { flex: 1, minHeight: 42, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
    segOn: { backgroundColor: theme.cardBg, elevation: 1 },
    segText: { fontSize: 14, color: theme.inkSoft, fontWeight: '600' },
    segTextOn: { color: theme.ink, fontWeight: '700' },
    input: { borderWidth: 1, borderColor: theme.border, borderRadius: 12, minHeight: 48, paddingHorizontal: 14, fontSize: 16, color: theme.ink },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    chip: { minHeight: 40, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1, borderColor: theme.border, justifyContent: 'center' },
    chipOn: { backgroundColor: theme.accent, borderColor: theme.accent },
    chipText: { fontSize: 13, fontWeight: '600', color: theme.ink },
    chipTextOn: { color: theme.accentInk },
    after: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', backgroundColor: theme.chipBg, borderRadius: 12, padding: 12 },
    afterLabel: { fontSize: 14, color: theme.inkSoft },
    afterValue: { fontSize: 19, fontWeight: '700', color: theme.ink },
    saveBtn: { minHeight: 52, borderRadius: 14, backgroundColor: theme.accent, alignItems: 'center', justifyContent: 'center' },
    saveText: { fontSize: 14, fontWeight: '700', letterSpacing: 0.5, color: theme.accentInk },
    off: { opacity: 0.6 },
  })
}
