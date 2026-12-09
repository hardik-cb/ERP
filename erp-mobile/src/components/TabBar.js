import { StyleSheet, Text, View } from 'react-native'
import Pressable from './Pressable'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Icon from './Icon'
import { useTheme } from '../theme'

const TABS = [
  { key: 'sales', label: 'Home', icon: 'home' },
  { key: 'ledger', label: 'Ledger', icon: 'ledger' },
  { key: 'parties', label: 'Parties', icon: 'users' },
  { key: 'stock', label: 'Stock', icon: 'box' },
]

// Bottom navigation on the main screens: Home · Ledger · Parties · Stock.
// (The (+) button and its New sheet were removed on 2026-12-09: the same
// buttons now sit on the Home screen, under the two totals — HomeActions.)
export default function TabBar({ active, onTab }) {
  const theme = useTheme()
  const styles = makeStyles(theme)
  const insets = useSafeAreaInsets()
  return (
    <View style={[styles.bar, { paddingBottom: 10 + insets.bottom }]}>
      {TABS.map((t) => (
        <Pressable key={t.key} style={styles.cell} onPress={() => onTab(t.key)} accessibilityRole="tab" accessibilityState={{ selected: active === t.key }}>
          <Icon name={t.icon} size={23} color={active === t.key ? theme.ink : theme.inkSoft} strokeWidth={active === t.key ? 2.1 : 1.8} />
          <Text style={[styles.label, active === t.key && styles.labelOn]}>{t.label}</Text>
        </Pressable>
      ))}
    </View>
  )
}

const ACTIONS = [
  { key: 'payIn', label: 'Payment In', sub: 'Cash or metal received', icon: 'arrowIn', tone: 'jama' },
  { key: 'payOut', label: 'Payment Out', sub: 'Cash or metal given', icon: 'arrowOut', tone: 'naam' },
]
// Retail sale (net g: .1–.5 kept, .6–.9 rounded up) and Memory, as tiles too.
const MORE = [
  { key: 'retail', label: 'Retail', sub: '', icon: 'receipt', bg: 'brassSoft', fg: 'brass' },
  { key: 'note', label: 'Note in Memory', sub: 'Write a note', icon: 'note', bg: 'cardBg', fg: 'ink' },
]

// The Home screen's buttons: New sale | New purchase, Payment In | Out,
// Retail | Note in Memory, then Add party, Add item. onPick(key) with key
// sale | purchase | payIn | payOut | retail | note | addParty | addItem.
export function HomeActions({ onPick }) {
  const theme = useTheme()
  const styles = makeStyles(theme)
  return (
    <View style={styles.actions}>
      <View style={styles.pair}>
        {[
          ['sale', 'receipt', 'New sale', 'Party owes you'],
          ['purchase', 'bag', 'New purchase', 'You owe the party'],
        ].map(([key, icon, label, sub]) => (
          <Pressable key={key} style={styles.primary} onPress={() => onPick(key)}>
            <View style={styles.primaryIcon}>
              <Icon name={icon} size={22} color={theme.heroAccent} />
            </View>
            <Text style={styles.primaryTitle}>{label}</Text>
            <Text style={styles.primarySub}>{sub}</Text>
          </Pressable>
        ))}
      </View>

      <View style={styles.pair}>
        {ACTIONS.map((a) => (
          <Pressable key={a.key} style={[styles.tile, { backgroundColor: theme[`${a.tone}Soft`] }]} onPress={() => onPick(a.key)}>
            <View style={styles.tileIcon}>
              <Icon name={a.icon} size={20} color={theme[a.tone]} strokeWidth={2.2} />
            </View>
            <Text style={styles.tileTitle}>{a.label}</Text>
            <Text style={styles.tileSub}>{a.sub}</Text>
          </Pressable>
        ))}
      </View>

      <View style={styles.pair}>
        {MORE.map((a) => (
          <Pressable key={a.key} style={[styles.tile, { backgroundColor: theme[a.bg] }, a.bg === 'cardBg' && styles.tileLine]} onPress={() => onPick(a.key)}>
            <View style={[styles.tileIcon, a.bg === 'cardBg' && { backgroundColor: theme.chipBg }]}>
              <Icon name={a.icon} size={20} color={theme[a.fg]} strokeWidth={2.1} />
            </View>
            <Text style={styles.tileTitle}>{a.label}</Text>
            {!!a.sub && <Text style={styles.tileSub}>{a.sub}</Text>}
          </Pressable>
        ))}
      </View>

      <View style={styles.list}>
        {[
          ['addParty', 'userPlus', 'Add party'],
          ['addItem', 'box', 'Add item'],
        ].map(([key, icon, label], i) => (
          <Pressable key={key} style={[styles.listRow, i > 0 && styles.listRowLine]} onPress={() => onPick(key)}>
            <Icon name={icon} size={20} color={theme.ink} />
            <Text style={styles.listText}>{label}</Text>
            <Icon name="chevronRight" size={18} color={theme.inkSoft} strokeWidth={2} />
          </Pressable>
        ))}
      </View>
    </View>
  )
}

function makeStyles(theme) {
  return StyleSheet.create({
    flex: { flex: 1 },
    bar: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: theme.cardBg,
      borderTopWidth: 1,
      borderColor: theme.border,
      paddingTop: 6,
      paddingHorizontal: 6,
    },
    cell: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 50, gap: 3 },
    label: { fontSize: 11, color: theme.inkSoft, fontWeight: '500' },
    labelOn: { color: theme.ink, fontWeight: '700' },
    actions: { gap: 10 },
    primary: { flex: 1, padding: 14, borderRadius: 16, gap: 6, minHeight: 112, backgroundColor: theme.hero },
    primaryIcon: { width: 44, height: 44, borderRadius: 12, backgroundColor: theme.heroTint, alignItems: 'center', justifyContent: 'center' },
    primaryTitle: { color: theme.heroInk, fontSize: 16, fontWeight: '700' },
    primarySub: { color: theme.heroSoft, fontSize: 12, marginTop: -2 },
    pair: { flexDirection: 'row', gap: 10 },
    tile: { flex: 1, padding: 14, borderRadius: 16, gap: 8, minHeight: 104 },
    tileLine: { borderWidth: 1, borderColor: theme.border },
    tileIcon: { width: 36, height: 36, borderRadius: 10, backgroundColor: theme.cardBg, alignItems: 'center', justifyContent: 'center' },
    tileTitle: { fontSize: 15, fontWeight: '700', color: theme.ink },
    tileSub: { fontSize: 12, color: theme.inkSoft, marginTop: -4 },
    list: { backgroundColor: theme.cardBg, borderWidth: 1, borderColor: theme.border, borderRadius: 16, overflow: 'hidden' },
    listRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, minHeight: 52 },
    listRowLine: { borderTopWidth: 1, borderColor: theme.border },
    listText: { flex: 1, fontSize: 15, fontWeight: '500', color: theme.ink },
  })
}
