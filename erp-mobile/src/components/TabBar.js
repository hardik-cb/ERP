import { Modal, Pressable, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Icon from './Icon'
import { fonts, useTheme } from '../theme'

const TABS = [
  { key: 'sales', label: 'Sales', icon: 'receipt' },
  { key: 'ledger', label: 'Ledger', icon: 'ledger' },
  { key: 'new' },
  { key: 'parties', label: 'Parties', icon: 'users' },
  { key: 'stock', label: 'Stock', icon: 'box' },
]

// Bottom navigation on the main screens: Sales · Ledger · (+) · Parties · Stock.
// Memory and Live bhav (the old More tab) open from the Sales home header.
export default function TabBar({ active, onTab, onNew }) {
  const theme = useTheme()
  const styles = makeStyles(theme)
  const insets = useSafeAreaInsets()
  return (
    <View style={[styles.bar, { paddingBottom: 10 + insets.bottom }]}>
      {TABS.map((t) =>
        t.key === 'new' ? (
          <View key="new" style={styles.cell}>
            <Pressable style={styles.plus} onPress={onNew} accessibilityRole="button" accessibilityLabel="New">
              <Icon name="plus" size={26} color={theme.brassBright} strokeWidth={2.3} />
            </Pressable>
          </View>
        ) : (
          <Pressable key={t.key} style={styles.cell} onPress={() => onTab(t.key)} accessibilityRole="tab" accessibilityState={{ selected: active === t.key }}>
            <Icon name={t.icon} size={23} color={active === t.key ? theme.ink : theme.inkSoft} strokeWidth={active === t.key ? 2.1 : 1.8} />
            <Text style={[styles.label, active === t.key && styles.labelOn]}>{t.label}</Text>
          </Pressable>
        )
      )}
    </View>
  )
}

const ACTIONS = [
  { key: 'payIn', label: 'Payment In', sub: 'Cash or metal received', icon: 'arrowIn', tone: 'jama' },
  { key: 'payOut', label: 'Payment Out', sub: 'Cash or metal given', icon: 'arrowOut', tone: 'naam' },
]

// The (+) sheet: New sale | New purchase (main), Payment In / Out, then Note, Add party, Add item.
export function NewSheet({ visible, onClose, onPick }) {
  const theme = useTheme()
  const styles = makeStyles(theme)
  const insets = useSafeAreaInsets()
  const pick = (key) => {
    onClose()
    onPick(key)
  }
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={styles.scrim} onPress={onClose} />
      <View style={[styles.sheet, { paddingBottom: 20 + insets.bottom }]}>
        <View style={styles.grabber} />
        <View style={styles.sheetHead}>
          <Text style={styles.sheetTitle}>New</Text>
          <Pressable style={styles.close} onPress={onClose} accessibilityLabel="Close">
            <Icon name="close" size={18} color={theme.ink} strokeWidth={2} />
          </Pressable>
        </View>

        {/* Top: New sale and New purchase side by side (same form; a purchase books the other way). */}
        <View style={styles.pair}>
          {[
            ['sale', 'receipt', 'New sale', 'Party owes you'],
            ['purchase', 'bag', 'New purchase', 'You owe the party'],
          ].map(([key, icon, label, sub]) => (
            <Pressable key={key} style={styles.primary} onPress={() => pick(key)}>
              <View style={styles.primaryIcon}>
                <Icon name={icon} size={22} color={theme.brassBright} />
              </View>
              <Text style={styles.primaryTitle}>{label}</Text>
              <Text style={styles.primarySub}>{sub}</Text>
            </Pressable>
          ))}
        </View>

        <View style={styles.pair}>
          {ACTIONS.map((a) => (
            <Pressable key={a.key} style={[styles.tile, { backgroundColor: theme[`${a.tone}Soft`] }]} onPress={() => pick(a.key)}>
              <View style={styles.tileIcon}>
                <Icon name={a.icon} size={20} color={theme[a.tone]} strokeWidth={2.2} />
              </View>
              <Text style={styles.tileTitle}>{a.label}</Text>
              <Text style={styles.tileSub}>{a.sub}</Text>
            </Pressable>
          ))}
        </View>

        <View style={styles.list}>
          {[
            ['note', 'note', 'Note in Memory'],
            ['addParty', 'userPlus', 'Add party'],
            ['addItem', 'box', 'Add item'],
          ].map(([key, icon, label], i) => (
            <Pressable key={key} style={[styles.listRow, i > 0 && styles.listRowLine]} onPress={() => pick(key)}>
              <Icon name={icon} size={20} color={theme.ink} />
              <Text style={styles.listText}>{label}</Text>
            </Pressable>
          ))}
        </View>
      </View>
    </Modal>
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
    plus: {
      width: 56,
      height: 56,
      borderRadius: 28,
      backgroundColor: theme.hero,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: -28,
      elevation: 8,
      shadowColor: '#000',
      shadowOpacity: 0.25,
      shadowRadius: 10,
      shadowOffset: { width: 0, height: 5 },
    },
    scrim: { ...StyleSheet.absoluteFillObject, backgroundColor: theme.scrim },
    sheet: {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: theme.cardBg,
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
      paddingHorizontal: 16,
      paddingTop: 10,
      gap: 14,
    },
    grabber: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: theme.border },
    sheetHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    sheetTitle: { fontFamily: fonts.display, fontSize: 21, color: theme.ink },
    close: { width: 44, height: 44, borderRadius: 22, backgroundColor: theme.bg, alignItems: 'center', justifyContent: 'center' },
    primary: { flex: 1, padding: 14, borderRadius: 16, gap: 6, minHeight: 112, backgroundColor: theme.hero },
    primaryIcon: { width: 44, height: 44, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.08)', alignItems: 'center', justifyContent: 'center' },
    primaryTitle: { color: theme.heroInk, fontSize: 16, fontWeight: '700' },
    primarySub: { color: theme.heroSoft, fontSize: 12, marginTop: -2 },
    pair: { flexDirection: 'row', gap: 10 },
    tile: { flex: 1, padding: 14, borderRadius: 16, gap: 8, minHeight: 104 },
    tileIcon: { width: 36, height: 36, borderRadius: 10, backgroundColor: theme.cardBg, alignItems: 'center', justifyContent: 'center' },
    tileTitle: { fontSize: 15, fontWeight: '700', color: theme.ink },
    tileSub: { fontSize: 12, color: theme.inkSoft, marginTop: -4 },
    list: { borderWidth: 1, borderColor: theme.border, borderRadius: 16, overflow: 'hidden' },
    listRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, minHeight: 52 },
    listRowLine: { borderTopWidth: 1, borderColor: theme.border },
    listText: { fontSize: 15, fontWeight: '500', color: theme.ink },
  })
}
