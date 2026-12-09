import { useEffect, useState } from 'react'
import { Image, Platform, Pressable, ScrollView, StatusBar, StyleSheet, Text, View } from 'react-native'
import Icon from './Icon'
import { HomeActions } from './TabBar'
import { SHOP_NAME } from '../data'
import { listParties } from '../db'
import { fonts, useTheme } from '../theme'

const money = (n) => Math.round(Math.abs(Number(n) || 0)).toLocaleString('en-IN')
const grams = (n) => `${Math.round(Math.abs(Number(n) || 0)).toLocaleString('en-IN')} g`

// Home (the first tab): header (logo, Settings, Memory), the two totals
// (To collect / To pay; onOwed('collect' | 'pay') opens their parties) and the
// buttons that used to be in the (+) sheet (onPick, see HomeActions). The list
// of sales and purchases was removed on 2026-12-09: the Ledger shows every entry.
export default function SaleList({ onMemory, onSettings, onOwed, onPick }) {
  const theme = useTheme()
  const styles = makeStyles(theme)
  const [totals, setTotals] = useState(null) // { collect: {cash, metal}, pay: {cash, metal} }

  useEffect(() => {
    listParties()
      .then((parties) => {
        const t = { collect: { cash: 0, metal: 0 }, pay: { cash: 0, metal: 0 } }
        for (const p of parties) {
          if (p.cash > 0) t.collect.cash += p.cash
          else t.pay.cash -= p.cash
          if (p.metal > 0) t.collect.metal += p.metal
          else t.pay.metal -= p.metal
        }
        setTotals(t)
      })
      .catch(() => {})
  }, [])

  return (
    <View style={styles.root}>
      <ScrollView contentContainerStyle={styles.list}>
        <View style={styles.headWrap}>
          <View style={styles.header}>
            {/* The app icon (DD Jewellers logo), small copy in assets/logo-home.png. */}
            <Image source={require('../../assets/logo-home.png')} style={styles.logo} accessibilityLabel="DD Jewellers" />
            <View style={styles.flex}>
              <Text style={styles.om}>{SHOP_NAME}</Text>
              <Text style={styles.shop}>DD Jewellers</Text>
            </View>
            {onSettings && (
              <Pressable style={styles.roundBtn} accessibilityLabel="Settings" onPress={onSettings}>
                <Icon name="settings" size={19} color={theme.ink} strokeWidth={2} />
              </Pressable>
            )}
            {onMemory && (
              <Pressable style={styles.roundBtn} accessibilityLabel="Memory and more" onPress={onMemory}>
                <Icon name="note" size={19} color={theme.ink} strokeWidth={2} />
              </Pressable>
            )}
          </View>

          <View style={styles.totals}>
            <Pressable style={styles.totalCard} onPress={() => onOwed?.('collect')} accessibilityLabel="Show parties to collect from">
              <View style={styles.totalHead}>
                <Text style={styles.totalLabel}>To collect · Naam</Text>
                <Icon name="chevronRight" size={16} color={theme.inkSoft} strokeWidth={2} />
              </View>
              <Text style={[styles.totalValue, { color: theme.naam }]}>Rs {totals ? money(totals.collect.cash) : '…'}</Text>
              <Text style={[styles.totalSub, { color: theme.naam }]}>{totals ? grams(totals.collect.metal) : '…'} silver</Text>
            </Pressable>
            <Pressable style={styles.totalCard} onPress={() => onOwed?.('pay')} accessibilityLabel="Show parties to pay">
              <View style={styles.totalHead}>
                <Text style={styles.totalLabel}>To pay · Jama</Text>
                <Icon name="chevronRight" size={16} color={theme.inkSoft} strokeWidth={2} />
              </View>
              <Text style={[styles.totalValue, { color: theme.jama }]}>Rs {totals ? money(totals.pay.cash) : '…'}</Text>
              <Text style={[styles.totalSub, { color: theme.jama }]}>{totals ? grams(totals.pay.metal) : '…'} silver</Text>
            </Pressable>
          </View>

          <HomeActions onPick={onPick} />
        </View>
      </ScrollView>
    </View>
  )
}

function makeStyles(theme) {
  return StyleSheet.create({
    root: { flex: 1, backgroundColor: theme.bg, paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight : 0 },
    flex: { flex: 1 },
    list: { paddingHorizontal: 16, paddingBottom: 24, gap: 10 },
    headWrap: { gap: 12, marginBottom: 2 },
    header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: 14 },
    logo: { width: 48, height: 48, borderRadius: 12 },
    om: { fontSize: 12, color: theme.inkSoft },
    shop: { fontFamily: fonts.display, fontSize: 21, color: theme.ink },
    roundBtn: {
      width: 44,
      height: 44,
      borderRadius: 22,
      borderWidth: 1,
      borderColor: theme.border,
      backgroundColor: theme.cardBg,
      alignItems: 'center',
      justifyContent: 'center',
    },
    searchInput: {
      flex: 1,
      minHeight: 44,
      borderWidth: 1,
      borderColor: theme.borderStrong,
      borderRadius: 14,
      backgroundColor: theme.cardBg,
      paddingHorizontal: 14,
      fontSize: 16,
      color: theme.ink,
    },
    totals: { flexDirection: 'row', gap: 10 },
    totalHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    totalCard: { flex: 1, backgroundColor: theme.cardBg, borderRadius: 14, paddingVertical: 12, paddingHorizontal: 14, gap: 2 },
    totalLabel: { fontSize: 12, color: theme.inkSoft, fontWeight: '500' },
    totalValue: { fontFamily: fonts.displaySemi, fontSize: 19 },
    totalSub: { fontSize: 12 },
    section: { fontFamily: fonts.display, fontSize: 17, color: theme.ink, marginTop: 6 },
    day: { fontSize: 12, fontWeight: '700', letterSpacing: 0.5, textTransform: 'uppercase', color: theme.inkSoft, marginTop: 6, marginBottom: 8 },
    card: { backgroundColor: theme.cardBg, borderRadius: 16, padding: 14, gap: 6 },
    nameRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    party: { flex: 1, fontSize: 16, fontWeight: '700', color: theme.ink },
    pill: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 },
    pillText: { fontSize: 12, fontWeight: '700' },
    amountRow: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
    amount: { fontFamily: fonts.displaySemi, fontSize: 21, color: theme.ink },
    metal: { fontSize: 14, color: theme.inkSoft },
    cardFoot: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    meta: { fontSize: 12, color: theme.inkSoft },
    balance: { fontSize: 12, fontWeight: '700', marginTop: 2 },
    iconBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
    emptyBox: { alignItems: 'center', gap: 14, paddingVertical: 40 },
    empty: { textAlign: 'center', color: theme.inkSoft },
    emptyBtn: { backgroundColor: theme.accent, borderRadius: 14, paddingVertical: 12, paddingHorizontal: 22 },
    emptyBtnText: { color: theme.accentInk, fontWeight: '700' },
    menuBackdrop: { flex: 1, backgroundColor: theme.scrim, alignItems: 'center', justifyContent: 'center', padding: 24 },
    menuCard: { width: '100%', maxWidth: 320, backgroundColor: theme.cardBg, borderRadius: 16, overflow: 'hidden' },
    menuTitle: { fontSize: 13, color: theme.inkSoft, paddingHorizontal: 18, paddingVertical: 12, borderBottomWidth: 1, borderColor: theme.border },
    menuItem: { paddingHorizontal: 18, minHeight: 52, justifyContent: 'center' },
    menuText: { fontSize: 16, color: theme.ink },
    menuDanger: { color: theme.danger },
  })
}
