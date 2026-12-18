import { useEffect, useState } from 'react'
import { leave, useChanged, useLeaveGuard } from '../leaveGuard'
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import Pressable from './Pressable'
import KeyboardScreen from './KeyboardScreen'
import PageHeader, { pageTopPadding } from './PageHeader'
import Icon from './Icon'
import { deleteParty, getItems, getParty, getPartyItemRates, getTransactions, updateParty } from '../db'
import { fonts, sideColor, useTheme } from '../theme'
import { gramsText, kindLabel, money, sideText } from '../txn'
import Alert from '../alert'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const fmtDay = (ts) => {
  const d = new Date(ts)
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`
}
const initials = (name) =>
  String(name)
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('')

const isNumber = (v) => v === '' || Number.isFinite(Number(v))

// A party opened from Alter Party: read-only with Edit and Delete; Edit changes
// the name, description and the opening cash and metal.
// onOpenBill(billNo) / onOpenTxn(entry): a Recent entry was tapped.
// onPrintBalance(): the print button beside the name (balance slip preview).
export default function PartyDetail({ partyId, onBack, onDone, onSale, onPurchase, onTxn, onStatement, onOpenBill, onOpenTxn, onPrintBalance }) {
  const theme = useTheme()
  const styles = makeStyles(theme)
  const [mode, setMode] = useState('view') // view | edit
  const [loading, setLoading] = useState(true)
  const [info, setInfo] = useState(null)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [cash, setCash] = useState('')
  const [metal, setMetal] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  // Unsaved changes: back asks before leaving (leaveGuard.js).
  useLeaveGuard(useChanged(mode === 'edit', { name, description, cash, metal }))
  const readOnly = mode === 'view'
  const [rates, setRates] = useState([]) // [[item name, %]]
  // Last rates billed: always starts collapsed; tap the header to show them.
  const [ratesOpen, setRatesOpen] = useState(false)
  const [recent, setRecent] = useState([])

  const load = async () => {
    const p = await getParty(partyId)
    setInfo(p)
    const [r, items, txns] = await Promise.all([getPartyItemRates(partyId), getItems(), getTransactions({ partyId })])
    const names = new Map(items.map((i) => [i.name.trim().toLowerCase(), i.name]))
    setRates(Object.entries(r).map(([k, pct]) => [names.get(k) || k, pct]))
    setRecent(txns.slice(0, 5))
    setName(p.name)
    setDescription(p.description)
    setCash(p.openingCash ? String(p.openingCash) : '')
    setMetal(p.openingMetal ? String(p.openingMetal) : '')
  }

  useEffect(() => {
    load()
      .catch((e) => setError(String(e?.message || e)))
      .finally(() => setLoading(false))
  }, [])

  const save = async () => {
    if (!name.trim()) return setError('Name is required.')
    if (!isNumber(cash) || !isNumber(metal)) return setError('Cash and metal must be numbers.')
    setError('')
    setSaving(true)
    try {
      await updateParty(partyId, { name, description, openingCash: cash, openingMetal: metal })
      await load()
      setMode('view')
    } catch (e) {
      setError(String(e?.message || e))
    } finally {
      setSaving(false)
    }
  }

  const remove = () => {
    if (info.bills || info.txns) {
      const parts = [info.bills && `${info.bills} bill${info.bills > 1 ? 's' : ''}`, info.txns && `${info.txns} transaction${info.txns > 1 ? 's' : ''}`].filter(Boolean)
      return setError(`This party still has ${parts.join(' and ')}. Delete ${parts.length > 1 ? 'those' : 'it'} first.`)
    }
    Alert.alert(
      `Delete ${info.name}?`,
      'Warning: the party and its opening balance are removed from the lists. This cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            setSaving(true)
            try {
              await deleteParty(partyId)
              onDone()
            } catch (e) {
              setSaving(false)
              setError(String(e?.message || e))
            }
          },
        },
      ]
    )
  }

  const field = (label, value, set, opts = {}) => (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        style={[styles.input, readOnly && styles.readonly]}
        value={value}
        onChangeText={set}
        editable={!readOnly}
        autoCorrect={false}
        {...opts}
      />
    </View>
  )

  const party = info && { id: partyId, name: info.name }

  if (readOnly && info) {
    return (
      <View style={styles.root}>
        <View style={styles.topBar}>
          <Pressable style={styles.round} onPress={onBack} accessibilityLabel="Back">
            <Icon name="chevronLeft" size={22} color={theme.ink} strokeWidth={2} />
          </Pressable>
          <View style={styles.flex} />
          <Pressable style={styles.editBtn} onPress={() => setMode('edit')}>
            <Text style={styles.editText}>Edit</Text>
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={styles.view}>
          <View style={styles.profile}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{initials(info.name)}</Text>
            </View>
            <View style={styles.flex}>
              <Text style={styles.name}>{info.name}</Text>
              {!!info.description && <Text style={styles.desc}>{info.description}</Text>}
            </View>
            {onPrintBalance && (
              <Pressable style={styles.printBal} onPress={onPrintBalance} accessibilityLabel="Print balance">
                <Icon name="print" size={18} color={theme.ink} />
                <Text style={styles.printBalText}>Balance</Text>
              </Pressable>
            )}
          </View>

          <View style={styles.balances}>
            {[
              ['Cash', `Rs ${money(info.cash)}`, info.cash],
              ['Silver', gramsText(info.metal), info.metal],
            ].map(([label, value, n]) => (
              <View key={label} style={styles.balance}>
                <Text style={styles.balanceLabel}>{label}</Text>
                <Text style={[styles.balanceValue, { color: sideColor(theme, n) }]}>{value}</Text>
                <Text style={[styles.balanceSide, { color: sideColor(theme, n) }]}>
                  {n > 0 ? 'Naam · owes you' : n < 0 ? 'Jama · you owe' : 'Settled'}
                </Text>
              </View>
            ))}
          </View>

          <View style={styles.quick}>
            <Pressable style={[styles.quickBtn, styles.quickMain]} onPress={() => onSale?.(party)}>
              <Icon name="receipt" size={20} color={theme.heroAccent} />
              <Text style={[styles.quickText, { color: theme.heroInk }]}>Sale</Text>
            </Pressable>
            <Pressable style={styles.quickBtn} onPress={() => onPurchase?.(party)}>
              <Icon name="bag" size={20} color={theme.ink} />
              <Text style={styles.quickText}>Purchase</Text>
            </Pressable>
            <Pressable style={styles.quickBtn} onPress={() => onTxn?.('in', party)}>
              <Icon name="arrowIn" size={20} color={theme.jama} strokeWidth={2.2} />
              <Text style={styles.quickText}>In</Text>
            </Pressable>
            <Pressable style={styles.quickBtn} onPress={() => onTxn?.('out', party)}>
              <Icon name="arrowOut" size={20} color={theme.naam} strokeWidth={2.2} />
              <Text style={styles.quickText}>Out</Text>
            </Pressable>
            <Pressable style={styles.quickBtn} onPress={() => onStatement?.(party)}>
              <Icon name="doc" size={20} color={theme.ink} />
              <Text style={styles.quickText}>Statement</Text>
            </Pressable>
          </View>

          {rates.length > 0 && (
            <View style={styles.card}>
              <Pressable style={styles.collapseHead} onPress={() => setRatesOpen((o) => !o)} accessibilityRole="button" accessibilityState={{ expanded: ratesOpen }}>
                <Text style={[styles.label, styles.flex1]}>Last rates billed · {rates.length}</Text>
                <Icon name="chevronRight" size={18} color={theme.inkSoft} strokeWidth={2} style={{ transform: [{ rotate: ratesOpen ? '90deg' : '0deg' }] }} />
              </Pressable>
              {ratesOpen && rates.map(([item, pct]) => (
                <View key={item} style={styles.line}>
                  <Text style={styles.lineText}>{item}</Text>
                  <Text style={styles.lineValue}>{pct}%</Text>
                </View>
              ))}
            </View>
          )}

          <View style={styles.card}>
            <Text style={styles.label}>Recent</Text>
            {recent.length === 0 && <Text style={styles.hint}>Nothing yet.</Text>}
            {recent.map((t) => {
              // A sale / purchase opens its bill; a Transaction In / Out opens the transaction.
              const open = t.billNo
                ? () => onOpenBill?.(t.billNo)
                : t.kind === 'txn_in' || t.kind === 'txn_out'
                  ? () => onOpenTxn?.(t)
                  : undefined
              const purchase = t.billKind === 'purchase'
              return (
                <Pressable key={`${t.id}-${t.kind}`} style={styles.entry} onPress={open} disabled={!open}>
                  <View style={styles.entryHead}>
                    <Text style={styles.entryTitle} numberOfLines={1}>
                      {kindLabel(t)}
                    </Text>
                    <Text style={styles.entryDate}>{fmtDay(t.ts)}</Text>
                    {open && <Icon name="chevronRight" size={16} color={theme.inkSoft} strokeWidth={2} />}
                  </View>
                  {!!t.remark && <Text style={styles.entryRemark}>{t.remark}</Text>}
                  <View style={styles.entryGrid}>
                    <View style={styles.entryCell}>
                      <Text style={styles.entryLabel}>Cash</Text>
                      <Text style={[styles.entryValue, { color: sideColor(theme, t.cash || 0) }]}>
                        {t.cash != null ? `Rs ${money(t.cash)} ${sideText(t.cash)}` : '—'}
                      </Text>
                      {t.received != null && (
                        <Text style={[styles.entrySmall, { color: purchase ? theme.naam : theme.jama }]}>
                          {purchase ? 'Paid' : 'Received'} Rs {money(t.received)}
                        </Text>
                      )}
                    </View>
                    <View style={styles.entryCell}>
                      <Text style={styles.entryLabel}>Metal</Text>
                      <Text style={[styles.entryValue, { color: sideColor(theme, t.metal || 0) }]}>
                        {t.metal != null ? `${gramsText(t.metal)} ${sideText(t.metal)}` : '—'}
                      </Text>
                    </View>
                  </View>
                  {(t.cashAfter != null || t.metalAfter != null) && (
                    <Text style={styles.entrySmall}>
                      Balance after:{t.cashAfter != null ? ` Rs ${money(t.cashAfter)} ${sideText(t.cashAfter)}` : ''}
                      {t.cashAfter != null && t.metalAfter != null ? ' ·' : ''}
                      {t.metalAfter != null ? ` ${gramsText(t.metalAfter)} ${sideText(t.metalAfter)}` : ''}
                    </Text>
                  )}
                </Pressable>
              )
            })}
            <Text style={styles.hint}>
              Opening balance: Rs {money(info.openingCash || 0)} · {gramsText(info.openingMetal || 0)}
            </Text>
          </View>

          {!!error && <Text style={styles.error}>{error}</Text>}
          <Pressable style={[styles.danger, saving && styles.disabled]} onPress={remove} disabled={saving}>
            <Text style={styles.dangerText}>Delete party…</Text>
          </Pressable>
        </ScrollView>
      </View>
    )
  }

  return (
    <View style={styles.root}>
      <PageHeader title={info ? `Edit ${info.name}` : 'Party'} onBack={readOnly ? onBack : () => leave(async () => { setError(''); await load(); setMode('view') })} />
      {loading ? (
        <Text style={styles.loading}>{error || 'Loading…'}</Text>
      ) : (
        <KeyboardScreen>
        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          {field('Name', name, setName)}
          {field('Description', description, setDescription)}
          {field('Opening cash (Rs)', cash, setCash, { keyboardType: 'numeric' })}
          {field('Opening metal (g)', metal, setMetal, { keyboardType: 'numeric' })}
          <Text style={styles.hint}>
            {readOnly
              ? `Current balance: Rs ${money(info.cash)} (${sideText(info.cash)}) · ${gramsText(info.metal)} (${sideText(info.metal)})`
              : 'Changing the opening balance changes the current balance by the same amount.'}
          </Text>
          {!!error && <Text style={styles.error}>{error}</Text>}

          {readOnly ? (
            <View style={styles.actions}>
              <Pressable style={[styles.primary, styles.flex]} onPress={() => setMode('edit')}>
                <Text style={styles.primaryText}>EDIT</Text>
              </Pressable>
              <Pressable style={[styles.danger, styles.flex, saving && styles.disabled]} onPress={remove} disabled={saving}>
                <Text style={styles.dangerText}>DELETE</Text>
              </Pressable>
            </View>
          ) : (
            <View style={styles.actions}>
              <Pressable
                style={[styles.ghost, saving && styles.disabled]}
                disabled={saving}
                onPress={async () => {
                  setError('')
                  await load()
                  setMode('view')
                }}
              >
                <Text style={styles.ghostText}>CANCEL</Text>
              </Pressable>
              <Pressable style={[styles.primary, styles.flex, saving && styles.disabled]} onPress={save} disabled={saving}>
                <Text style={styles.primaryText}>{saving ? 'SAVING…' : 'SAVE CHANGES'}</Text>
              </Pressable>
            </View>
          )}
        </ScrollView>
        </KeyboardScreen>
      )}
    </View>
  )
}

function makeStyles(theme) {
  return StyleSheet.create({
    root: { flex: 1, backgroundColor: theme.bg, paddingTop: pageTopPadding },
    flex: { flex: 1 },
    loading: { textAlign: 'center', color: theme.inkSoft, paddingVertical: 60 },
    body: { padding: 16, gap: 14 },
    field: { gap: 6 },
    label: { fontSize: 12, fontWeight: '700', letterSpacing: 0.4, color: theme.inkSoft, textTransform: 'uppercase' },
    input: {
      backgroundColor: theme.cardBg,
      borderWidth: 1,
      borderColor: theme.borderStrong,
      borderRadius: 10,
      paddingHorizontal: 14,
      paddingVertical: 10,
      fontSize: 16,
      color: theme.ink,
    },
    readonly: { opacity: 0.7 },
    hint: { fontSize: 12, color: theme.inkSoft },
    error: { fontSize: 13, color: theme.danger },
    actions: { flexDirection: 'row', gap: 10 },
    primary: { backgroundColor: theme.accent, borderRadius: 14, minHeight: 52, justifyContent: 'center', alignItems: 'center' },
    primaryText: { fontSize: 14, fontWeight: '700', letterSpacing: 0.5, color: theme.accentInk },
    danger: { borderWidth: 1, borderColor: theme.danger, borderRadius: 14, minHeight: 50, justifyContent: 'center', alignItems: 'center', backgroundColor: theme.cardBg },
    dangerText: { fontSize: 14, fontWeight: '700', letterSpacing: 0.5, color: theme.danger },
    ghost: {
      borderWidth: 1,
      borderColor: theme.borderStrong,
      borderRadius: 12,
      paddingVertical: 14,
      paddingHorizontal: 22,
      alignItems: 'center',
    },
    ghostText: { fontSize: 14, fontWeight: '700', letterSpacing: 0.5, color: theme.ink },
    disabled: { opacity: 0.6 },
    topBar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingTop: 10 },
    round: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
    editBtn: { minHeight: 40, paddingHorizontal: 16, borderRadius: 999, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.cardBg, justifyContent: 'center' },
    editText: { fontSize: 14, fontWeight: '600', color: theme.ink },
    view: { padding: 16, paddingTop: 4, gap: 12, paddingBottom: 32 },
    profile: { flexDirection: 'row', alignItems: 'center', gap: 14 },
    avatar: { width: 56, height: 56, borderRadius: 28, backgroundColor: theme.brassSoft, alignItems: 'center', justifyContent: 'center' },
    avatarText: { fontSize: 18, fontWeight: '800', color: theme.brass },
    name: { fontFamily: fonts.display, fontSize: 23, color: theme.ink },
    desc: { fontSize: 13, color: theme.inkSoft, marginTop: 2 },
    balances: { flexDirection: 'row', gap: 10 },
    balance: { flex: 1, backgroundColor: theme.cardBg, borderRadius: 14, padding: 12, gap: 2 },
    balanceLabel: { fontSize: 12, color: theme.inkSoft },
    balanceValue: { fontFamily: fonts.displaySemi, fontSize: 21 },
    balanceSide: { fontSize: 12, fontWeight: '700' },
    quick: { flexDirection: 'row', gap: 8 },
    quickBtn: { flex: 1, minHeight: 70, borderRadius: 14, backgroundColor: theme.cardBg, alignItems: 'center', justifyContent: 'center', gap: 6 },
    quickMain: { backgroundColor: theme.hero },
    quickText: { fontSize: 12, fontWeight: '700', color: theme.ink },
    card: { backgroundColor: theme.cardBg, borderRadius: 16, padding: 14, gap: 8 },
    line: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 4 },
    lineBorder: { borderTopWidth: 1, borderColor: theme.bg, paddingTop: 8 },
    printBal: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1, borderColor: theme.borderStrong, backgroundColor: theme.cardBg },
    printBalText: { fontSize: 13, fontWeight: '700', color: theme.ink },
    collapseHead: { flexDirection: 'row', alignItems: 'center', minHeight: 32 },
    flex1: { flex: 1 },
    entry: { borderTopWidth: 1, borderColor: theme.bg, paddingTop: 10, paddingBottom: 4, gap: 6 },
    entryHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    entryTitle: { flex: 1, fontSize: 15, fontWeight: '700', color: theme.ink },
    entryDate: { fontSize: 12, color: theme.inkSoft },
    entryRemark: { fontSize: 12, color: theme.inkSoft, fontStyle: 'italic' },
    entryGrid: { flexDirection: 'row', gap: 8 },
    entryCell: { flex: 1, backgroundColor: theme.chipBg, borderRadius: 10, paddingVertical: 8, paddingHorizontal: 10, gap: 1 },
    entryLabel: { fontSize: 11, fontWeight: '600', color: theme.inkSoft },
    entryValue: { fontSize: 14, fontWeight: '700' },
    entrySmall: { fontSize: 12, color: theme.inkSoft },
    lineText: { flex: 1, fontSize: 14, color: theme.ink },
    lineValue: { fontSize: 14, fontWeight: '700', color: theme.ink },
  })
}
