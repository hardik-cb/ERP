import { useEffect, useState } from 'react'
import { Alert, FlatList, Image, Modal, Platform, Pressable, StatusBar, StyleSheet, Text, TextInput, View } from 'react-native'
import Icon from './Icon'
import { SHOP_NAME } from '../data'
import { deleteBill, getBills, listParties } from '../db'
import { shareEstimate } from '../estimate'
import { fonts, useTheme } from '../theme'

// There is no due-date field on a bill yet, so it is shown as the sale date
// plus a fixed credit period.
const DUE_DAYS = 30

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const pad = (n) => String(n).padStart(2, '0')
const fmtDay = (ts) => {
  const d = new Date(ts)
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`
}
const fmtTime = (ts) => {
  const d = new Date(ts)
  return `${d.getHours() % 12 || 12}:${pad(d.getMinutes())} ${d.getHours() >= 12 ? 'PM' : 'AM'}`
}
const sameDay = (a, b) => new Date(a).toDateString() === new Date(b).toDateString()
const dayLabel = (ts) => (sameDay(ts, Date.now()) ? `Today · ${fmtDay(ts)}` : sameDay(ts, Date.now() - 86400000) ? `Yesterday · ${fmtDay(ts)}` : fmtDay(ts))
const money = (n) => Math.round(Math.abs(Number(n) || 0)).toLocaleString('en-IN')
const grams = (n) => `${Math.round(Math.abs(Number(n) || 0)).toLocaleString('en-IN')} g`

function statusOf(bill) {
  if (bill.balance <= 0 && bill.metalDue <= 0) return 'paid'
  if (bill.received > 0) return 'partial'
  return 'unpaid'
}
const STATUS = { unpaid: 'Unpaid', partial: 'Partly paid', paid: 'Paid' }

// onOwed('collect' | 'pay') opens the list of parties behind a total.
export default function SaleList({ onAdd, onOpen, onEdit, onPrint, onMemory, onSettings, onOwed }) {
  const theme = useTheme()
  const styles = makeStyles(theme)
  const [bills, setBills] = useState([])
  const [loaded, setLoaded] = useState(false)
  const [searching, setSearching] = useState(false)
  const [query, setQuery] = useState('')
  const [menuBill, setMenuBill] = useState(null) // bill whose ⋮ menu is open
  const [totals, setTotals] = useState(null) // { collect: {cash, metal}, pay: {cash, metal} }

  const load = () =>
    Promise.all([getBills(), listParties()])
      .then(([b, parties]) => {
        setBills(b)
        const t = { collect: { cash: 0, metal: 0 }, pay: { cash: 0, metal: 0 } }
        for (const p of parties) {
          if (p.cash > 0) t.collect.cash += p.cash
          else t.pay.cash -= p.cash
          if (p.metal > 0) t.collect.metal += p.metal
          else t.pay.metal -= p.metal
        }
        setTotals(t)
      })
      .finally(() => setLoaded(true))

  useEffect(() => {
    load()
  }, [])

  const share = async (billNo) => {
    try {
      await shareEstimate(billNo)
    } catch (e) {
      Alert.alert('Could not share', String(e?.message || e))
    }
  }

  const confirmDelete = (b) => {
    setMenuBill(null)
    Alert.alert(`Delete ${b.kind === 'purchase' ? 'purchase' : 'sale'} #${b.billNo}?`, `${b.partyName}. Its entries are reversed and the party balance is restored.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteBill(b.billNo)
            await load()
          } catch (e) {
            Alert.alert('Could not delete', String(e?.message || e))
          }
        },
      },
    ])
  }

  const q = query.trim().toLowerCase()
  const shown = q ? bills.filter((b) => b.partyName.toLowerCase().includes(q) || String(b.billNo).includes(q.replace('#', ''))) : bills

  const header = (
    <View style={styles.headWrap}>
      <View style={styles.header}>
        {searching ? (
          <TextInput
            style={styles.searchInput}
            autoFocus
            placeholder="Search party or sale no."
            placeholderTextColor={theme.inkSoft}
            value={query}
            onChangeText={setQuery}
          />
        ) : (
          <>
            {/* The app icon (DD Jewellers logo), small copy in assets/logo-home.png. */}
            <Image source={require('../../assets/logo-home.png')} style={styles.logo} accessibilityLabel="DD Jewellers" />
            <View style={styles.flex}>
              <Text style={styles.om}>{SHOP_NAME}</Text>
              <Text style={styles.shop}>DD Jewellers</Text>
            </View>
          </>
        )}
        {!searching && onSettings && (
          <Pressable style={styles.roundBtn} accessibilityLabel="Settings" onPress={onSettings}>
            <Icon name="settings" size={19} color={theme.ink} strokeWidth={2} />
          </Pressable>
        )}
        {!searching && onMemory && (
          <Pressable style={styles.roundBtn} accessibilityLabel="Memory and more" onPress={onMemory}>
            <Icon name="note" size={19} color={theme.ink} strokeWidth={2} />
          </Pressable>
        )}
        <Pressable
          style={styles.roundBtn}
          accessibilityLabel={searching ? 'Close search' : 'Search sales'}
          onPress={() => {
            setSearching((s) => !s)
            setQuery('')
          }}
        >
          <Icon name={searching ? 'close' : 'search'} size={19} color={theme.ink} strokeWidth={2} />
        </Pressable>
      </View>

      {!searching && (
        <>
          {totals && (
            <View style={styles.totals}>
              <Pressable style={styles.totalCard} onPress={() => onOwed?.('collect')} accessibilityLabel="Show parties to collect from">
                <View style={styles.totalHead}>
                  <Text style={styles.totalLabel}>To collect · Naam</Text>
                  <Icon name="chevronRight" size={16} color={theme.inkSoft} strokeWidth={2} />
                </View>
                <Text style={[styles.totalValue, { color: theme.naam }]}>Rs {money(totals.collect.cash)}</Text>
                <Text style={[styles.totalSub, { color: theme.naam }]}>{grams(totals.collect.metal)} silver</Text>
              </Pressable>
              <Pressable style={styles.totalCard} onPress={() => onOwed?.('pay')} accessibilityLabel="Show parties to pay">
                <View style={styles.totalHead}>
                  <Text style={styles.totalLabel}>To pay · Jama</Text>
                  <Icon name="chevronRight" size={16} color={theme.inkSoft} strokeWidth={2} />
                </View>
                <Text style={[styles.totalValue, { color: theme.jama }]}>Rs {money(totals.pay.cash)}</Text>
                <Text style={[styles.totalSub, { color: theme.jama }]}>{grams(totals.pay.metal)} silver</Text>
              </Pressable>
            </View>
          )}
        </>
      )}
      <Text style={styles.section}>{q ? 'Matching bills' : 'Sales & purchases'}</Text>
    </View>
  )

  return (
    <View style={styles.root}>
      <FlatList
        data={shown}
        keyExtractor={(b) => String(b.billNo)}
        ListHeaderComponent={header}
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={
          loaded ? (
            <View style={styles.emptyBox}>
              <Text style={styles.empty}>{bills.length === 0 ? 'No sales yet.' : 'No matching sales.'}</Text>
              {bills.length === 0 && (
                <Pressable style={styles.emptyBtn} onPress={onAdd}>
                  <Text style={styles.emptyBtnText}>New sale</Text>
                </Pressable>
              )}
            </View>
          ) : null
        }
        renderItem={({ item: b, index }) => {
          const st = statusOf(b)
          const showDay = !q && (index === 0 || !sameDay(b.billTs, shown[index - 1].billTs))
          const purchase = b.kind === 'purchase'
          // A purchase's balance is what the shop still owes the party (Jama).
          const tone = st === 'paid' ? (purchase ? 'naam' : 'jama') : st === 'partial' ? 'brass' : purchase ? 'jama' : 'naam'
          return (
            <View>
              {showDay && <Text style={styles.day}>{dayLabel(b.billTs)}</Text>}
              <Pressable style={styles.card} onPress={() => onOpen(b.billNo)}>
                <View style={styles.nameRow}>
                  <Text style={styles.party} numberOfLines={1}>
                    {b.partyName}
                  </Text>
                  <View style={[styles.pill, { backgroundColor: theme[`${tone}Soft`] }]}>
                    <Text style={[styles.pillText, { color: theme[tone] }]}>{STATUS[st]}</Text>
                  </View>
                </View>
                <View style={styles.amountRow}>
                  {Math.round(b.amount) || !b.metalDue ? <Text style={styles.amount}>Rs {money(b.amount)}</Text> : null}
                  {b.metalDue ? (
                    Math.round(b.amount) ? <Text style={styles.metal}>· {grams(b.metalDue)} silver</Text> : <Text style={styles.amount}>{grams(b.metalDue)} silver</Text>
                  ) : null}
                </View>
                <View style={styles.cardFoot}>
                  <View style={styles.flex}>
                    <Text style={styles.meta}>
                      {purchase ? 'Purchase' : 'Sale'} #{b.billNo} · {fmtTime(b.billTs)}
                      {st !== 'paid' && !purchase ? ` · Due ${fmtDay(b.billTs + DUE_DAYS * 86400000)}` : ''}
                    </Text>
                    {st !== 'paid' ? (
                      <Text style={[styles.balance, { color: purchase ? theme.jama : theme.naam }]}>
                        Balance {[Math.round(b.balance) > 0 && `Rs ${money(b.balance)}`, b.metalDue > 0 && grams(b.metalDue)].filter(Boolean).join(' · ')} {purchase ? 'Jama' : 'Naam'}
                      </Text>
                    ) : (
                      <Text style={styles.meta}>Settled</Text>
                    )}
                  </View>
                  <Pressable style={styles.iconBtn} accessibilityLabel="Print or download" onPress={() => onPrint(b.billNo)}>
                    <Icon name="print" size={19} color={theme.ink} />
                  </Pressable>
                  <Pressable style={styles.iconBtn} accessibilityLabel="Share PDF" onPress={() => share(b.billNo)}>
                    <Icon name="share" size={19} color={theme.ink} />
                  </Pressable>
                  <Pressable style={styles.iconBtn} accessibilityLabel="Edit or delete" onPress={() => setMenuBill(b)}>
                    <Icon name="more" size={19} color={theme.ink} />
                  </Pressable>
                </View>
              </Pressable>
            </View>
          )
        }}
      />

      <Modal visible={!!menuBill} transparent animationType="fade" onRequestClose={() => setMenuBill(null)}>
        <Pressable style={styles.menuBackdrop} onPress={() => setMenuBill(null)}>
          <View style={styles.menuCard}>
            <Text style={styles.menuTitle} numberOfLines={1}>
              {menuBill?.kind === 'purchase' ? 'Purchase' : 'Sale'} #{menuBill?.billNo} · {menuBill?.partyName}
            </Text>
            <Pressable
              style={styles.menuItem}
              onPress={() => {
                const no = menuBill.billNo
                setMenuBill(null)
                onEdit(no)
              }}
            >
              <Text style={styles.menuText}>Edit</Text>
            </Pressable>
            <Pressable style={styles.menuItem} onPress={() => confirmDelete(menuBill)}>
              <Text style={[styles.menuText, styles.menuDanger]}>Delete</Text>
            </Pressable>
          </View>
        </Pressable>
      </Modal>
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
