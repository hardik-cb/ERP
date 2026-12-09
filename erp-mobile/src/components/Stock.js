import { useEffect, useMemo, useState } from 'react'
import { FlatList, StyleSheet, Text, TextInput, View } from 'react-native'
import Pressable from './Pressable'
import Icon from './Icon'
import { pageTopPadding } from './PageHeader'
import { getStock } from '../db'
import { fonts, useTheme } from '../theme'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const grams = (n) => `${Math.round(Number(n) || 0).toLocaleString('en-IN')} g`
const initials = (name) =>
  String(name)
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('') || '?'
const sameDay = (a, b) => new Date(a).toDateString() === new Date(b).toDateString()
const dayText = (ts) => {
  if (sameDay(ts, Date.now())) return 'today'
  if (sameDay(ts, Date.now() - 86400000)) return 'yesterday'
  const d = new Date(ts)
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`
}
// "Last: sale today" / "Last: Damaged 26 Nov" / "No movement yet".
const lastText = (it) =>
  !it.last ? 'No movement yet' : `Last: ${it.last.kind === 'adjust' ? it.last.reason : it.last.kind} ${dayText(it.last.ts)}`

const FILTERS = ['All', 'In stock', 'Short']

// Stock tab: how much of each item is in stock (net grams). Purchases add,
// sales take away, adjustments correct; see getStock in db.js.
export default function Stock({ onOpen, onAdjust }) {
  const theme = useTheme()
  const styles = makeStyles(theme)
  const [data, setData] = useState(null)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('All')

  useEffect(() => {
    getStock().then(setData).catch(() => setData({ items: [], total: 0, monthIn: 0, monthOut: 0, short: 0 }))
  }, [])

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase()
    return (data?.items || []).filter(
      (it) =>
        (!q || it.name.toLowerCase().includes(q)) &&
        (filter === 'All' || (filter === 'Short' ? it.stock < 0 : it.stock > 0))
    )
  }, [data, query, filter])

  const header = (
    <View style={styles.headWrap}>
      <View style={styles.header}>
        <Text style={styles.title}>Stock</Text>
        <Pressable style={styles.addBtn} onPress={() => onAdjust()}>
          <Icon name="plus" size={16} color={theme.heroAccent} strokeWidth={2.4} />
          <Text style={styles.addText}>Adjust stock</Text>
        </Pressable>
      </View>

      <View style={styles.hero}>
        <View style={styles.heroTop}>
          <Text style={styles.heroLabel}>Total silver in stock (net)</Text>
          <Text style={styles.heroCount}>{data ? `${data.items.length} items` : ''}</Text>
        </View>
        <Text style={styles.heroValue}>{data ? grams(data.total) : '…'}</Text>
        <View style={styles.heroGrid}>
          <View style={styles.heroCell}>
            <Text style={styles.heroCellLabel}>In this month</Text>
            <Text style={styles.heroCellValue}>{data ? grams(data.monthIn) : '…'}</Text>
          </View>
          <View style={styles.heroCell}>
            <Text style={styles.heroCellLabel}>Out this month</Text>
            <Text style={styles.heroCellValue}>{data ? grams(data.monthOut) : '…'}</Text>
          </View>
          <View style={[styles.heroCell, styles.heroCellShort]}>
            <Text style={[styles.heroCellLabel, { color: theme.heroShort }]}>Short</Text>
            <Text style={styles.heroCellValue}>{data ? `${data.short} item${data.short === 1 ? '' : 's'}` : '…'}</Text>
          </View>
        </View>
      </View>

      <View style={styles.searchBox}>
        <Icon name="search" size={18} color={theme.inkSoft} />
        <TextInput style={styles.search} placeholder="Search items" placeholderTextColor={theme.inkSoft} value={query} onChangeText={setQuery} />
      </View>
      <View style={styles.chips}>
        {FILTERS.map((f) => (
          <Pressable key={f} style={[styles.chip, filter === f && styles.chipOn]} onPress={() => setFilter(f)}>
            <Text style={[styles.chipText, filter === f && styles.chipTextOn]}>{f}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  )

  return (
    <View style={styles.root}>
      <FlatList
        data={shown}
        keyExtractor={(it) => it.name.toLowerCase()}
        ListHeaderComponent={header}
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={
          data ? (
            <Text style={styles.empty}>
              {data.items.length === 0 ? 'No items yet. Add items, then enter their opening stock with Adjust stock.' : 'No match.'}
            </Text>
          ) : null
        }
        renderItem={({ item: it, index }) => {
          const short = it.stock < 0
          return (
            <Pressable style={[styles.row, index === 0 && styles.rowFirst, index === shown.length - 1 && styles.rowLast]} onPress={() => onOpen(it.name)}>
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>{initials(it.name)}</Text>
              </View>
              <View style={styles.flex}>
                <Text style={styles.name} numberOfLines={1}>
                  {it.name}
                </Text>
                <Text style={styles.sub} numberOfLines={1}>
                  {short ? 'Sold more than bought' : lastText(it)}
                </Text>
              </View>
              <View style={styles.right}>
                <Text style={[styles.qty, short && { color: theme.danger }]}>{short ? `-${grams(-it.stock)}` : grams(it.stock)}</Text>
                {short && (
                  <View style={styles.badge}>
                    <Text style={styles.badgeText}>Short</Text>
                  </View>
                )}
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
    header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingTop: 14 },
    title: { flex: 1, fontFamily: fonts.display, fontSize: 25, color: theme.ink },
    addBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40, paddingHorizontal: 14, borderRadius: 999, backgroundColor: theme.hero },
    addText: { color: theme.heroInk, fontSize: 14, fontWeight: '700' },
    hero: { backgroundColor: theme.hero, borderRadius: 18, padding: 16, gap: 10 },
    heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
    heroLabel: { color: theme.heroSoft, fontSize: 13 },
    heroCount: { color: theme.heroAccent, fontSize: 12, fontWeight: '600' },
    heroValue: { fontFamily: fonts.display, fontSize: 32, color: theme.heroInk },
    heroGrid: { flexDirection: 'row', gap: 8 },
    heroCell: { flex: 1, backgroundColor: theme.heroTint, borderRadius: 12, padding: 10, gap: 2 },
    heroCellShort: { backgroundColor: 'rgba(138,28,19,0.14)' },
    heroCellLabel: { color: theme.heroSoft, fontSize: 11 },
    heroCellValue: { color: theme.heroInk, fontSize: 14, fontWeight: '700' },
    searchBox: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: theme.cardBg, borderWidth: 1, borderColor: theme.border, borderRadius: 14, paddingHorizontal: 14, minHeight: 46 },
    search: { flex: 1, fontSize: 15, color: theme.ink, paddingVertical: 8 },
    chips: { flexDirection: 'row', gap: 8 },
    chip: { minHeight: 36, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.cardBg, justifyContent: 'center' },
    chipOn: { backgroundColor: theme.accent, borderColor: theme.accent },
    chipText: { fontSize: 13, fontWeight: '600', color: theme.ink },
    chipTextOn: { color: theme.accentInk },
    list: { paddingHorizontal: 16, paddingBottom: 24 },
    empty: { textAlign: 'center', color: theme.inkSoft, paddingVertical: 40, paddingHorizontal: 20 },
    row: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: theme.cardBg, paddingHorizontal: 14, paddingVertical: 12, borderTopWidth: 1, borderColor: theme.bg },
    rowFirst: { borderTopLeftRadius: 16, borderTopRightRadius: 16, borderTopWidth: 0 },
    rowLast: { borderBottomLeftRadius: 16, borderBottomRightRadius: 16 },
    avatar: { width: 40, height: 40, borderRadius: 12, backgroundColor: theme.brassSoft, alignItems: 'center', justifyContent: 'center' },
    avatarText: { fontSize: 13, fontWeight: '800', color: theme.brass },
    name: { fontSize: 15, fontWeight: '700', color: theme.ink },
    sub: { fontSize: 12, color: theme.inkSoft, marginTop: 1 },
    right: { alignItems: 'flex-end', gap: 3 },
    qty: { fontFamily: fonts.displaySemi, fontSize: 16, color: theme.ink },
    badge: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, backgroundColor: theme.naamSoft },
    badgeText: { fontSize: 11, fontWeight: '700', color: theme.danger },
  })
}
