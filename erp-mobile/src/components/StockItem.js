import { useEffect, useState } from 'react'
import { FlatList, StyleSheet, Text, View } from 'react-native'
import Pressable from './Pressable'
import Icon from './Icon'
import PageHeader, { pageTopPadding } from './PageHeader'
import { deleteStockAdjustment, getItemStock } from '../db'
import { fonts, useTheme } from '../theme'
import Alert from '../alert'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const pad = (n) => String(n).padStart(2, '0')
const grams = (n) => `${Math.round(Math.abs(Number(n) || 0)).toLocaleString('en-IN')} g`
const signedGrams = (n) => (n < 0 ? `-${grams(n)}` : grams(n))
const when = (ts) => {
  const d = new Date(ts)
  return `${d.getDate()} ${MONTHS[d.getMonth()]} · ${d.getHours() % 12 || 12}:${pad(d.getMinutes())} ${d.getHours() >= 12 ? 'PM' : 'AM'}`
}

// One item's stock: now, totals, and every movement (latest first) with the
// stock after it. A purchase / sale opens its bill; an adjustment can be removed.
export default function StockItem({ name, onBack, onAdjust, onOpenBill }) {
  const theme = useTheme()
  const styles = makeStyles(theme)
  const [data, setData] = useState(null)

  const load = () => getItemStock(name).then(setData).catch((e) => Alert.alert('Could not load stock', String(e?.message || e)))
  useEffect(() => {
    load()
  }, [name])

  const removeAdjustment = (m) =>
    Alert.alert('Remove this adjustment?', `${m.reason} · ${signedGrams(m.grams)}\n\nWarning: the stock changes back by this amount.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteStockAdjustment(m.id)
            await load()
          } catch (e) {
            Alert.alert('Could not remove', String(e?.message || e))
          }
        },
      },
    ])

  const KIND = {
    purchase: { icon: 'arrowIn', color: theme.jama, bg: theme.jamaSoft },
    sale: { icon: 'arrowOut', color: theme.naam, bg: theme.naamSoft },
    adjust: { icon: 'ledger', color: theme.inkSoft, bg: theme.chipBg },
  }

  const header = data && (
    <View style={styles.headWrap}>
      <View style={styles.hero}>
        <Text style={styles.heroLabel}>In stock now (net)</Text>
        <Text style={[styles.heroValue, data.stock < 0 && { color: theme.heroShort }]}>{signedGrams(data.stock)}</Text>
        <View style={styles.heroGrid}>
          {[
            ['Purchased', grams(data.inG)],
            ['Sold', grams(data.outG)],
            ['Adjusted', signedGrams(data.adjG)],
          ].map(([label, v]) => (
            <View key={label} style={styles.heroCell}>
              <Text style={styles.heroCellLabel}>{label}</Text>
              <Text style={styles.heroCellValue}>{v}</Text>
            </View>
          ))}
        </View>
      </View>
      <Pressable style={styles.adjustBtn} onPress={() => onAdjust(name)}>
        <Text style={styles.adjustText}>Adjust stock</Text>
      </Pressable>
      <View style={styles.sectionRow}>
        <Text style={styles.section}>MOVEMENTS</Text>
        <Text style={styles.sectionHint}>Latest first · stock after</Text>
      </View>
    </View>
  )

  return (
    <View style={styles.root}>
      <PageHeader title={name} onBack={onBack} />
      <FlatList
        data={data?.moves || []}
        keyExtractor={(m, i) => `${m.kind}-${m.billNo ?? m.id}-${i}`}
        ListHeaderComponent={header}
        contentContainerStyle={styles.list}
        ListEmptyComponent={data ? <Text style={styles.empty}>No movement yet. Enter the opening stock with Adjust stock.</Text> : <Text style={styles.empty}>Loading…</Text>}
        renderItem={({ item: m, index }) => {
          const k = KIND[m.kind]
          const title = m.kind === 'adjust' ? `Adjustment · ${m.reason}` : `${m.kind === 'purchase' ? 'Purchase' : 'Sale'} #${m.billNo}`
          const sub = m.kind === 'adjust' ? [when(m.ts), m.note].filter(Boolean).join(' · ') : `${m.partyName} · ${when(m.ts)}`
          const last = index === data.moves.length - 1
          return (
            <Pressable
              style={[styles.row, index === 0 && styles.rowFirst, last && styles.rowLast]}
              onPress={m.billNo ? () => onOpenBill(m.billNo) : () => removeAdjustment(m)}
            >
              <View style={[styles.badge, { backgroundColor: k.bg }]}>
                <Icon name={k.icon} size={18} color={k.color} strokeWidth={2.1} />
              </View>
              <View style={styles.flex}>
                <Text style={styles.name} numberOfLines={1}>
                  {title}
                </Text>
                <Text style={styles.sub} numberOfLines={1}>
                  {sub}
                </Text>
              </View>
              <View style={styles.right}>
                <Text style={[styles.amount, { color: k.color }]}>
                  {m.grams < 0 ? 'Out' : 'In'} {grams(m.grams)}
                </Text>
                <Text style={styles.after}>Stock {signedGrams(m.after)}</Text>
              </View>
            </Pressable>
          )
        }}
      />
    </View>
  )
}

function makeStyles(theme) {
  return StyleSheet.create({
    root: { flex: 1, backgroundColor: theme.bg, paddingTop: pageTopPadding },
    flex: { flex: 1 },
    headWrap: { gap: 12, paddingBottom: 12 },
    hero: { backgroundColor: theme.hero, borderRadius: 18, padding: 16, gap: 10 },
    heroLabel: { color: theme.heroSoft, fontSize: 13 },
    heroValue: { fontFamily: fonts.display, fontSize: 34, color: theme.heroInk },
    heroGrid: { flexDirection: 'row', gap: 8 },
    heroCell: { flex: 1, backgroundColor: theme.heroTint, borderRadius: 12, padding: 10, gap: 2 },
    heroCellLabel: { color: theme.heroSoft, fontSize: 11 },
    heroCellValue: { color: theme.heroInk, fontSize: 14, fontWeight: '700' },
    adjustBtn: { minHeight: 48, borderRadius: 14, backgroundColor: theme.accent, alignItems: 'center', justifyContent: 'center' },
    adjustText: { color: theme.accentInk, fontSize: 14, fontWeight: '700' },
    sectionRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
    section: { fontSize: 12, fontWeight: '700', letterSpacing: 0.4, color: theme.inkSoft },
    sectionHint: { fontSize: 12, color: theme.inkSoft },
    list: { paddingHorizontal: 16, paddingBottom: 24 },
    empty: { textAlign: 'center', color: theme.inkSoft, paddingVertical: 32, paddingHorizontal: 20 },
    row: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: theme.cardBg, paddingHorizontal: 14, paddingVertical: 11, borderTopWidth: 1, borderColor: theme.bg },
    rowFirst: { borderTopLeftRadius: 16, borderTopRightRadius: 16, borderTopWidth: 0 },
    rowLast: { borderBottomLeftRadius: 16, borderBottomRightRadius: 16 },
    badge: { width: 38, height: 38, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
    name: { fontSize: 14, fontWeight: '700', color: theme.ink },
    sub: { fontSize: 12, color: theme.inkSoft, marginTop: 1 },
    right: { alignItems: 'flex-end', gap: 2 },
    amount: { fontSize: 14, fontWeight: '700' },
    after: { fontSize: 11, color: theme.inkSoft },
  })
}
