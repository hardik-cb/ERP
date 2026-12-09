import { useEffect, useMemo, useState } from 'react'
import { FlatList, StyleSheet, Text, TextInput, View } from 'react-native'
import Pressable from './Pressable'
import Icon from './Icon'
import DateTimePicker from '@react-native-community/datetimepicker'
import { pageTopPadding } from './PageHeader'
import { getBalances, getParties, getTransactions } from '../db'
import { kindLabel } from '../txn'
import { fonts, useTheme } from '../theme'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const pad = (n) => String(n).padStart(2, '0')
const fmtDate = (ts) => {
  const d = new Date(ts)
  return `${pad(d.getDate())} ${MONTHS[d.getMonth()]}, ${String(d.getFullYear()).slice(2)}`
}
const fmtDateDMY = (d) => `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`
const fmtTime = (ts) => {
  const d = new Date(ts)
  return `${pad(d.getHours() % 12 || 12)}:${pad(d.getMinutes())} ${d.getHours() >= 12 ? 'PM' : 'AM'}`
}
const sameDay = (a, b) => new Date(a).toDateString() === new Date(b).toDateString()
// Day heading above each day's entries, as on the web Ledger: "Today · 9 Dec",
// "Yesterday · 8 Dec", else "30 Nov 2026".
const dayLabel = (ts) => {
  const d = new Date(ts)
  const dm = `${d.getDate()} ${MONTHS[d.getMonth()]}`
  if (sameDay(ts, Date.now())) return `Today · ${dm}`
  if (sameDay(ts, Date.now() - 86400000)) return `Yesterday · ${dm}`
  return `${dm} ${d.getFullYear()}`
}
const dayStart = (d) => (d ? new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0).getTime() : undefined)
const dayEnd = (d) => (d ? new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999).getTime() : undefined)

const group = (n) => Math.round(Math.abs(n)).toLocaleString('en-IN')
// No +/- sign: the colour (and Transaction In / Out) already says which way it moved.
const signed = (n, text) => text
// Positive = the party owes the shop (Naam), negative = the shop owes the party (Jama).
const owed = (n, text) => `${text}${n < 0 ? ' (Jama)' : n > 0 ? ' (Naam)' : ''}`
const grams = (n) => `${Math.round(Math.abs(n) * 1000) / 1000}g`

// onPartyInfo(party): the Info button (opens the party's page, as from To collect / To pay).
export default function Transactions({ party, onPartyChange, onBack, onTxn, onAddSale, onAddPurchase, onPartyInfo, onOpenBill, onOpenTxn, range, onRangeChange, onPrint }) {
  const theme = useTheme()
  const styles = makeStyles(theme)
  const [parties, setParties] = useState([])
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  // The date range lives in App so it survives opening a bill or a transaction.
  const { from, to } = range
  const setFrom = (v) => onRangeChange({ ...range, from: v })
  const setTo = (v) => onRangeChange({ ...range, to: v })
  const [picking, setPicking] = useState(null) // 'from' | 'to'
  const [rows, setRows] = useState([])
  const [loaded, setLoaded] = useState(false)
  const [balances, setBalances] = useState({ cash: 0, metal: 0 })

  useEffect(() => {
    getParties().then(setParties)
  }, [])

  useEffect(() => {
    let live = true
    getTransactions({
      partyId: party?.id,
      query: party ? undefined : query.trim(),
      from: dayStart(from),
      to: dayEnd(to),
    })
      .then((r) => live && setRows(r))
      .catch(() => live && setRows([]))
      .finally(() => live && setLoaded(true))
    return () => {
      live = false
    }
  }, [party, query, from, to])

  // Current totals for the selected party, or for every party.
  useEffect(() => {
    getBalances({ partyId: party?.id })
      .then(setBalances)
      .catch(() => {})
  }, [party, rows])

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase()
    return parties.filter((p) => !q || p.name.toLowerCase().includes(q)).slice(0, 6)
  }, [parties, query])

  // Sale entries open that bill (unless it was deleted); live Transaction In/Out
  // entries open for viewing, editing and deleting. Everything else is history.
  const openFor = (t) => {
    if (t.billNo) return t.billDeleted ? undefined : () => onOpenBill(t.billNo)
    if ((t.kind === 'txn_in' || t.kind === 'txn_out') && !t.voided) return () => onOpenTxn(t)
    return undefined
  }

  const pick = (p) => {
    onPartyChange(p)
    setQuery('')
    setOpen(false)
  }

  const dateButton = (label, value, which) => (
    <View style={styles.dateWrap}>
      <Text style={styles.dateLabel}>{label}</Text>
      <View style={styles.dateBtn}>
        <Pressable style={styles.dateBtnMain} onPress={() => setPicking(which)}>
          <Text style={value ? styles.dateText : styles.datePlaceholder}>{value ? fmtDateDMY(value) : 'dd/mm/yyyy'}</Text>
        </Pressable>
        {value && (
          <Pressable hitSlop={8} onPress={() => (which === 'from' ? setFrom(null) : setTo(null))}>
            <Icon name="close" size={16} color={theme.inkSoft} />
          </Pressable>
        )}
      </View>
    </View>
  )

  const kindIcon = (t) =>
    t.billNo ? ['receipt', theme.brass, theme.brassSoft] : t.kind === 'txn_in' ? ['arrowIn', theme.jama, theme.jamaSoft] : t.kind === 'txn_out' ? ['arrowOut', theme.naam, theme.naamSoft] : ['ledger', theme.inkSoft, theme.chipBg]
  const tone = (n) => (n > 0 ? theme.naam : n < 0 ? theme.jama : theme.inkSoft)

  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <Text style={styles.title}>Ledger</Text>
        <Pressable style={[styles.statementBtn, rows.length === 0 && styles.off]} disabled={rows.length === 0} onPress={onPrint}>
          <Icon name="print" size={16} color={theme.heroAccent} strokeWidth={2} />
          <Text style={styles.statementText}>Statement</Text>
        </Pressable>
      </View>

      <View style={styles.filters}>
        {party ? (
          <View style={styles.partyChip}>
            <Icon name="users" size={18} color={theme.inkSoft} />
            <Text style={styles.partyChipText} numberOfLines={1}>
              {party.name}
            </Text>
            <Pressable hitSlop={10} onPress={() => onPartyChange(null)} accessibilityLabel="Show all parties">
              <Icon name="close" size={16} color={theme.inkSoft} />
            </Pressable>
          </View>
        ) : (
          <View style={styles.searchBox}>
            <Icon name="search" size={18} color={theme.inkSoft} />
            <TextInput
              style={styles.search}
              placeholder="Filter by party"
              placeholderTextColor={theme.inkSoft}
              value={query}
              onChangeText={(t) => {
                setQuery(t)
                setOpen(true)
              }}
              onFocus={() => setOpen(true)}
            />
          </View>
        )}
        {open && !party && !!query.trim() && (
          <View style={styles.dropdown}>
            {matches.length === 0 && <Text style={styles.dropdownEmpty}>No matching party</Text>}
            {matches.map((p) => (
              <Pressable key={p.id} style={styles.dropdownItem} onPress={() => pick(p)}>
                <Text style={styles.dropdownText}>{p.name}</Text>
              </Pressable>
            ))}
          </View>
        )}
        <View style={styles.dates}>
          {dateButton('From', from, 'from')}
          {dateButton('To', to, 'to')}
        </View>
        <View style={styles.totals}>
          <View style={styles.total}>
            <Text style={styles.totalLabel}>{party ? 'Cash now' : 'Total cash'}</Text>
            <Text style={[styles.totalValue, { color: tone(balances.cash) }]} numberOfLines={1} adjustsFontSizeToFit>{owed(balances.cash, `Rs ${group(balances.cash)}`)}</Text>
          </View>
          <View style={styles.total}>
            <Text style={styles.totalLabel}>{party ? 'Metal now' : 'Total metal'}</Text>
            <Text style={[styles.totalValue, { color: tone(balances.metal) }]} numberOfLines={1} adjustsFontSizeToFit>{owed(balances.metal, grams(balances.metal))}</Text>
          </View>
        </View>
        {party && (
          <View style={styles.partyActions}>
            {onPartyInfo && (
              <Pressable style={styles.actionBtn} onPress={() => onPartyInfo(party)} accessibilityLabel="Party info">
                <Icon name="info" size={17} color={theme.ink} strokeWidth={2.2} />
                <Text style={styles.actionText}>Info</Text>
              </Pressable>
            )}
            <Pressable style={styles.actionBtn} onPress={() => onTxn('in', party)}>
              <Icon name="arrowIn" size={17} color={theme.jama} strokeWidth={2.2} />
              <Text style={styles.actionText}>In</Text>
            </Pressable>
            <Pressable style={styles.actionBtn} onPress={() => onTxn('out', party)}>
              <Icon name="arrowOut" size={17} color={theme.naam} strokeWidth={2.2} />
              <Text style={styles.actionText}>Out</Text>
            </Pressable>
            <Pressable style={[styles.actionBtn, styles.actionMain]} onPress={() => onAddSale(party)}>
              <Icon name="receipt" size={17} color={theme.accentInk} />
              <Text style={[styles.actionText, { color: theme.accentInk }]}>New sale</Text>
            </Pressable>
            {onAddPurchase && (
              <Pressable style={styles.actionBtn} onPress={() => onAddPurchase(party)}>
                <Icon name="bag" size={17} color={theme.ink} />
                <Text style={styles.actionText}>Purchase</Text>
              </Pressable>
            )}
          </View>
        )}
      </View>

      {picking && (
        <DateTimePicker
          value={(picking === 'from' ? from : to) || new Date()}
          mode="date"
          display="default"
          maximumDate={picking === 'from' ? to || undefined : undefined}
          minimumDate={picking === 'to' ? from || undefined : undefined}
          onChange={(event, selected) => {
            const which = picking
            setPicking(null)
            if (event.type === 'set' && selected) (which === 'from' ? setFrom : setTo)(selected)
          }}
        />
      )}

      <FlatList
        data={rows}
        keyExtractor={(t) => `${t.id}-${t.kind}`}
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={loaded ? <Text style={styles.empty}>No transactions found.</Text> : null}
        renderItem={({ item: t, index }) => {
          const [icon, color, bg] = kindIcon(t)
          const showDay = index === 0 || !sameDay(t.ts, rows[index - 1].ts)
          return (
            <View style={styles.dayGroup}>
            {showDay && <Text style={styles.day}>{dayLabel(t.ts)}</Text>}
            <Pressable style={styles.row} disabled={!openFor(t)} onPress={openFor(t)}>
              <View style={[styles.badge, { backgroundColor: bg }]}>
                <Icon name={icon} size={18} color={color} strokeWidth={2.1} />
              </View>
              <View style={styles.flex}>
                <Text style={styles.party} numberOfLines={1}>
                  {t.partyName}
                </Text>
                <Text style={styles.kind}>
                  {kindLabel(t)} · {fmtDate(t.ts)}, {fmtTime(t.ts)}
                </Text>
                {!!t.remark && <Text style={styles.remark}>{t.remark}</Text>}
              </View>
              <View style={styles.amounts}>
                {t.cash != null && <Text style={[styles.amount, { color: tone(t.cash) }]}>{signed(t.cash, `Rs ${group(t.cash)}`)}</Text>}
                {t.received != null && (
                  <Text style={[styles.sub, { color: t.billKind === 'purchase' ? theme.naam : theme.jama }]}>
                    {t.billKind === 'purchase' ? 'paid' : 'received'} Rs {group(t.received)}
                  </Text>
                )}
                {t.metal != null && <Text style={[styles.sub, { color: tone(t.metal), fontWeight: '700' }]}>{signed(t.metal, grams(t.metal))}</Text>}
                {/* Balance after this entry, with its side (Naam = owes the shop, Jama = shop owes). */}
                {t.cashAfter != null && (
                  <Text style={styles.balance}>
                    Bal Rs {group(t.cashAfter)}
                    {t.cashAfter < 0 ? ' Jama' : t.cashAfter > 0 ? ' Naam' : ''}
                  </Text>
                )}
                {t.metal != null && t.metalAfter != null && (
                  <Text style={styles.balance}>
                    Bal {grams(t.metalAfter)}
                    {t.metalAfter < 0 ? ' Jama' : t.metalAfter > 0 ? ' Naam' : ''}
                  </Text>
                )}
              </View>
            </Pressable>
            </View>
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
    header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 10 },
    title: { flex: 1, fontFamily: fonts.display, fontSize: 25, color: theme.ink },
    statementBtn: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 40, paddingHorizontal: 14, borderRadius: 999, backgroundColor: theme.hero },
    statementText: { color: theme.heroInk, fontSize: 14, fontWeight: '700' },
    off: { opacity: 0.4 },
    filters: { paddingHorizontal: 16, gap: 10, zIndex: 5 },
    searchBox: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: theme.cardBg, borderWidth: 1, borderColor: theme.border, borderRadius: 14, paddingHorizontal: 14, minHeight: 46 },
    search: { flex: 1, fontSize: 15, color: theme.ink, paddingVertical: 8 },
    partyChip: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: theme.cardBg, borderWidth: 1, borderColor: theme.accent, borderRadius: 14, paddingHorizontal: 14, minHeight: 46 },
    partyChipText: { flex: 1, fontSize: 15, fontWeight: '700', color: theme.ink },
    dropdown: { backgroundColor: theme.cardBg, borderWidth: 1, borderColor: theme.border, borderRadius: 14, overflow: 'hidden' },
    dropdownItem: { paddingHorizontal: 14, minHeight: 46, justifyContent: 'center', borderBottomWidth: 1, borderColor: theme.border },
    dropdownText: { fontSize: 15, color: theme.ink },
    dropdownEmpty: { padding: 12, fontSize: 13, color: theme.inkSoft },
    dates: { flexDirection: 'row', gap: 10 },
    dateWrap: { flex: 1, gap: 4 },
    dateLabel: { fontSize: 11, fontWeight: '700', letterSpacing: 0.4, color: theme.inkSoft, textTransform: 'uppercase' },
    dateBtn: { flexDirection: 'row', alignItems: 'center', backgroundColor: theme.cardBg, borderWidth: 1, borderColor: theme.border, borderRadius: 12, paddingHorizontal: 12 },
    dateBtnMain: { flex: 1, minHeight: 42, justifyContent: 'center' },
    dateText: { fontSize: 14, color: theme.ink },
    datePlaceholder: { fontSize: 14, color: theme.inkSoft },
    totals: { flexDirection: 'row', gap: 10 },
    total: { flex: 1, gap: 2, backgroundColor: theme.cardBg, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 10 },
    totalLabel: { fontSize: 12, fontWeight: '500', color: theme.inkSoft },
    totalValue: { fontFamily: fonts.displaySemi, fontSize: 16 },
    partyActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    actionBtn: { flexGrow: 1, flexBasis: 96, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 44, borderRadius: 12, backgroundColor: theme.cardBg, borderWidth: 1, borderColor: theme.border },
    actionMain: { flex: 1.4, backgroundColor: theme.accent, borderColor: theme.accent },
    actionText: { fontSize: 14, fontWeight: '700', color: theme.ink },
    list: { padding: 16, paddingTop: 12, gap: 8, paddingBottom: 24 },
    empty: { textAlign: 'center', color: theme.inkSoft, paddingVertical: 48 },
    row: { flexDirection: 'row', gap: 12, backgroundColor: theme.cardBg, borderRadius: 14, padding: 12 },
    dayGroup: { gap: 8 },
    day: { fontSize: 12, fontWeight: '700', letterSpacing: 0.4, color: theme.inkSoft, textTransform: 'uppercase', marginTop: 6 },
    badge: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
    party: { fontSize: 15, fontWeight: '700', color: theme.ink },
    kind: { fontSize: 12, color: theme.inkSoft, marginTop: 2 },
    remark: { fontSize: 12, color: theme.inkSoft, fontStyle: 'italic', marginTop: 2 },
    amounts: { alignItems: 'flex-end', gap: 2 },
    amount: { fontSize: 15, fontWeight: '700' },
    sub: { fontSize: 12 },
    balance: { fontSize: 11, color: theme.inkSoft },
  })
}
