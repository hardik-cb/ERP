import { useEffect, useMemo, useState } from 'react'
import { FlatList, StyleSheet, Text, View } from 'react-native'
import Pressable from './Pressable'
import PageHeader, { pageTopPadding } from './PageHeader'
import { listParties } from '../db'
import { fonts, useTheme } from '../theme'

const money = (n) => Math.round(Math.abs(Number(n) || 0)).toLocaleString('en-IN')
const grams = (n) => `${Math.round(Math.abs(Number(n) || 0)).toLocaleString('en-IN')} g`
const initials = (name) =>
  String(name)
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('') || '?'

// Parties behind a Sales-home total. side 'collect': what each party owes the
// shop (Naam, positive balances); 'pay': what the shop owes (Jama, negative).
// Cash and metal are taken separately, so a party can be on both lists.
export default function Owed({ side, onBack, onOpenParty }) {
  const theme = useTheme()
  const styles = makeStyles(theme)
  const [parties, setParties] = useState(null)
  const collect = side === 'collect'
  const tone = collect ? theme.naam : theme.jama

  useEffect(() => {
    listParties().then(setParties).catch(() => setParties([]))
  }, [])

  const rows = useMemo(() => {
    const pick = (n) => (collect ? Math.max(n, 0) : Math.max(-n, 0))
    return (parties || [])
      .map((p) => ({ ...p, rs: pick(p.cash), g: pick(p.metal) }))
      .filter((p) => Math.round(p.rs) > 0 || Math.round(p.g) > 0)
      .sort((a, b) => b.rs - a.rs || b.g - a.g)
  }, [parties, collect])
  const total = rows.reduce((t, p) => ({ rs: t.rs + p.rs, g: t.g + p.g }), { rs: 0, g: 0 })

  const header = parties && (
    <View style={[styles.hero, { backgroundColor: collect ? theme.naamSoft : theme.jamaSoft }]}>
      <Text style={[styles.heroLabel, { color: tone }]}>
        {collect ? 'Parties owe you (Naam)' : 'You owe parties (Jama)'} · {rows.length} part{rows.length === 1 ? 'y' : 'ies'}
      </Text>
      <Text style={[styles.heroValue, { color: tone }]}>Rs {money(total.rs)}</Text>
      <Text style={[styles.heroSub, { color: tone }]}>{grams(total.g)} silver</Text>
    </View>
  )

  return (
    <View style={styles.root}>
      <PageHeader title={collect ? 'To collect' : 'To pay'} onBack={onBack} />
      <FlatList
        data={rows}
        keyExtractor={(p) => p.id}
        ListHeaderComponent={header}
        contentContainerStyle={styles.list}
        ListEmptyComponent={parties ? <Text style={styles.empty}>{collect ? 'Nobody owes you anything.' : 'You owe nobody anything.'}</Text> : <Text style={styles.empty}>Loading…</Text>}
        renderItem={({ item: p, index }) => (
          <Pressable style={[styles.row, index === 0 && styles.rowFirst, index === rows.length - 1 && styles.rowLast]} onPress={() => onOpenParty(p)}>
            <View style={[styles.avatar, { backgroundColor: collect ? theme.naamSoft : theme.jamaSoft }]}>
              <Text style={[styles.avatarText, { color: tone }]}>{initials(p.name)}</Text>
            </View>
            <Text style={styles.name} numberOfLines={1}>
              {p.name}
            </Text>
            <View style={styles.right}>
              {Math.round(p.rs) > 0 && <Text style={[styles.amount, { color: tone }]}>Rs {money(p.rs)}</Text>}
              {Math.round(p.g) > 0 && <Text style={[Math.round(p.rs) > 0 ? styles.sub : styles.amount, { color: tone }]}>{grams(p.g)}</Text>}
            </View>
          </Pressable>
        )}
      />
    </View>
  )
}

function makeStyles(theme) {
  return StyleSheet.create({
    root: { flex: 1, backgroundColor: theme.bg, paddingTop: pageTopPadding },
    list: { paddingHorizontal: 16, paddingBottom: 24 },
    hero: { borderRadius: 18, padding: 16, gap: 2, marginBottom: 12 },
    heroLabel: { fontSize: 13, fontWeight: '600' },
    heroValue: { fontFamily: fonts.display, fontSize: 30 },
    heroSub: { fontSize: 14, fontWeight: '600' },
    empty: { textAlign: 'center', color: theme.inkSoft, paddingVertical: 40 },
    row: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: theme.cardBg, paddingHorizontal: 14, paddingVertical: 12, borderTopWidth: 1, borderColor: theme.bg },
    rowFirst: { borderTopLeftRadius: 16, borderTopRightRadius: 16, borderTopWidth: 0 },
    rowLast: { borderBottomLeftRadius: 16, borderBottomRightRadius: 16 },
    avatar: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
    avatarText: { fontSize: 13, fontWeight: '800' },
    name: { flex: 1, fontSize: 15, fontWeight: '700', color: theme.ink },
    right: { alignItems: 'flex-end', gap: 1 },
    amount: { fontSize: 15, fontWeight: '700' },
    sub: { fontSize: 12, fontWeight: '600' },
  })
}
