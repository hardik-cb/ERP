import { useEffect, useState } from 'react'
import { leave, useChanged, useLeaveGuard } from '../leaveGuard'
import { Alert, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import Pressable from './Pressable'
import KeyboardScreen from './KeyboardScreen'
import PageHeader, { pageTopPadding } from './PageHeader'
import EditLog from './EditLog'
import TxnMetalPopup from './TxnMetalPopup'
import PartySearch from './PartySearch'
import { addTransaction, deleteTransaction, getPartyDues, getTransaction, getTransactionLog, updateTransaction } from '../db'
import { transactionEffect, groupIN } from '../calc'
import { createId } from '../id'
import { useTheme } from '../theme'
import DateTimePicker from '@react-native-community/datetimepicker'
import { fmtClock, fmtDMY, gramsText, money, sideText } from '../txn'
import { printTransaction } from '../printer'

const isNumber = (v) => v === '' || (Number.isFinite(Number(v)) && Number(v) >= 0)
const round = (n) => Math.round(Number(n) || 0)
const EMPTY_METAL = { rows: [], katnaOn: false, katnaWt: '', rate: '' }

// "100g fine · bhav katna 20g @ Rs 228000 = Rs 4,560", or '' when no metal was entered.
function metalSummary(m, direction) {
  const fx = transactionEffect({ direction, rows: m.rows, katnaWt: m.katnaOn ? m.katnaWt : 0, rate: m.rate })
  const parts = []
  if (fx.fine) parts.push(`${round(fx.fine)}g fine`)
  if (fx.katna) parts.push(`bhav katna ${fx.katna}g @ Rs ${groupIN(round(m.rate))}/kg = Rs ${round(fx.value).toLocaleString('en-IN')}`)
  return parts.join(' · ')
}

// direction 'in': the party pays or hands over, so their balance is deducted.
// direction 'out': the shop pays or hands over, so it is added to their balance.
// With txnId it opens that saved transaction read-only, with Edit and Delete.
export default function TransactionForm({ direction, party: fixedParty, txnId, onBack, onDone }) {
  // Opened from a party's transactions the party is fixed; opened as Payment In/Out
  // (fixedParty null) it is picked here.
  const [picked, setPicked] = useState(null)
  const party = fixedParty || picked
  const theme = useTheme()
  const styles = makeStyles(theme)
  const [mode, setMode] = useState(txnId ? 'view' : 'new') // new | view | edit
  const [loading, setLoading] = useState(Boolean(txnId))
  const [txnNo, setTxnNo] = useState(null) // the saved transaction's number (#)
  const [cash, setCash] = useState('')
  const [remark, setRemark] = useState('')
  const [when, setWhen] = useState(() => new Date()) // the transaction's date and time
  const [picking, setPicking] = useState(null) // 'date' | 'time' while its picker is open
  const [metal, setMetal] = useState(EMPTY_METAL)
  const [popup, setPopup] = useState(false)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  // Unsaved changes: back asks before leaving (leaveGuard.js).
  useLeaveGuard(useChanged(!loading && mode !== 'view', { picked: picked?.id ?? null, cash, remark, when: String(when), metal }))
  const isIn = direction === 'in'
  const readOnly = mode === 'view'
  const [printStep, setPrintStep] = useState('') // '' | 'finding' | 'printing' | 'done'
  const [editLog, setEditLog] = useState([])
  const title = isIn ? 'Transaction In' : 'Transaction Out'
  const summary = metalSummary(metal, direction)

  // The party's cash and metal right now, and (while editing) what they become after this transaction.
  const [dues, setDues] = useState(null)
  const [saved, setSaved] = useState({ cash: 0, metal: 0 }) // effect of the saved version, when editing
  useEffect(() => {
    if (!party) return setDues(null)
    getPartyDues(party.id).then(setDues).catch(() => {})
  }, [party?.id])
  const fx = transactionEffect({ direction, cash, rows: metal.rows, katnaWt: metal.katnaOn ? metal.katnaWt : 0, rate: metal.rate })
  const after =
    dues && !readOnly && (fx.cashPaid || fx.fine || fx.katna)
      ? { cash: dues.rs - saved.cash + fx.cashDelta, metal: dues.metal - saved.metal + fx.metalDelta }
      : null

  const load = async () => {
    const t = await getTransaction(txnId)
    setTxnNo(t.txnNo ?? null)
    const d = t.detail
    const rows = (d.rows || []).map((r) => ({ id: createId('metalrow'), wt: String(r.wt), tunch: String(r.tunch) }))
    if (!rows.length && d.metal) rows.push({ id: createId('metalrow'), wt: String(d.metal), tunch: '100' })
    const e = transactionEffect({ direction, cash: d.cash, rows: d.rows, metal: d.metal, katnaWt: d.katnaWt, rate: d.rate })
    setSaved({ cash: e.cashDelta, metal: e.metalDelta })
    setCash(d.cash ? String(d.cash) : '')
    setRemark(d.remark || '')
    setWhen(new Date(t.ts))
    setMetal({ rows, katnaOn: d.katnaWt > 0, katnaWt: d.katnaWt ? String(d.katnaWt) : '', rate: d.rate || '' })
  }

  useEffect(() => {
    if (!txnId) return
    load()
      .catch((e) => setError(String(e?.message || e)))
      .finally(() => setLoading(false))
  }, [])

  // Edit trail under an opened transaction; refreshed whenever the view is shown again.
  useEffect(() => {
    if (txnId && mode === 'view') getTransactionLog(txnId).then(setEditLog).catch(() => {})
  }, [txnId, mode])

  const payload = () => ({
    cash,
    rows: metal.rows,
    katnaWt: metal.katnaOn ? metal.katnaWt : '',
    rate: metal.katnaOn ? metal.rate : '',
    remark,
    ts: when.getTime(),
  })

  const save = async () => {
    if (!party) return setError('Select a party first.')
    if (when > new Date()) return setError('Pick a date and time (not in the future).')
    if (!isNumber(cash)) return setError('Enter positive numbers only.')
    const fx = transactionEffect({ direction, cash, rows: metal.rows, katnaWt: metal.katnaOn ? metal.katnaWt : 0, rate: metal.rate })
    if (!fx.cashPaid && !fx.fine && !fx.katna) return setError('Enter a cash or metal amount.')
    setError('')
    setSaving(true)
    try {
      const { id } =
        mode === 'edit' ? await updateTransaction(txnId, payload()) : await addTransaction({ partyId: party.id, direction, ...payload() })
      // Offer a receipt; leave the screen once answered (or printed).
      Alert.alert(title, `${mode === 'edit' ? 'Updated' : 'Saved'}. Print a receipt on the shop's printer?`, [
        { text: 'Done', style: 'cancel', onPress: onDone },
        {
          text: 'Print',
          onPress: async () => {
            try {
              await print(id)
            } catch (e) {
              Alert.alert('Saved, but could not print', String(e?.message || e))
            }
            onDone()
          },
        },
      ], { cancelable: false })
    } catch (e) {
      setError(String(e?.message || e))
    } finally {
      setSaving(false)
    }
  }

  // Straight to the shop's receipt printer (80 mm), with the party's balance before and after.
  const print = async (id) => {
    try {
      await printTransaction(await getTransaction(id), setPrintStep)
      setPrintStep('done')
      setTimeout(() => setPrintStep((s) => (s === 'done' ? '' : s)), 3000)
    } catch (e) {
      setPrintStep('')
      throw e
    }
  }
  const printSaved = () => print(txnId).catch((e) => Alert.alert('Could not print', String(e?.message || e)))
  const printing = printStep === 'finding' || printStep === 'printing'
  const printLabel =
    printStep === 'finding' ? 'FINDING PRINTER…' : printStep === 'printing' ? 'PRINTING…' : printStep === 'done' ? 'PRINTED' : 'PRINT'

  const confirmDelete = () => {
    const what = [Number(cash) && `Rs ${cash}`, summary].filter(Boolean).join(' and ')
    const effect = isIn ? 'added back to what they owe' : 'deducted from what they owe'
    Alert.alert(
      `Delete ${title}?`,
      `${what} for ${party.name}\n\nWarning: its effect will be reversed (${isIn ? 'what was received is' : 'what was given is'} ${effect}). This cannot be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            setSaving(true)
            try {
              await deleteTransaction(txnId)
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

  const cancelEdit = async () => {
    setError('')
    await load()
    setMode('view')
  }

  return (
    <View style={styles.root}>
      <PageHeader title={fixedParty || txnId ? `${title}${txnNo ? ` #${txnNo}` : ''}` : isIn ? 'Payment In' : 'Payment Out'} onBack={() => leave(onBack)} />
      {loading ? (
        <Text style={styles.loading}>Loading…</Text>
      ) : (
        <KeyboardScreen>
        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          <View style={styles.field}>
            <Text style={styles.label}>Party name</Text>
            {fixedParty ? (
              <TextInput style={[styles.input, styles.readonly]} value={fixedParty.name} editable={false} />
            ) : (
              <PartySearch value={picked?.name || ''} onSelect={setPicked} onEdit={() => setPicked(null)} />
            )}
          </View>
          <View style={styles.dues}>
            <View style={[styles.field, styles.flex]}>
              <Text style={styles.label}>Date</Text>
              <Pressable style={[styles.input, readOnly && styles.readonly]} onPress={() => setPicking('date')} disabled={readOnly}>
                <Text style={styles.dateText}>{fmtDMY(when)}</Text>
              </Pressable>
            </View>
            <View style={[styles.field, styles.flex]}>
              <Text style={styles.label}>Time</Text>
              <Pressable style={[styles.input, readOnly && styles.readonly]} onPress={() => setPicking('time')} disabled={readOnly}>
                <Text style={styles.dateText}>{fmtClock(when)}</Text>
              </Pressable>
            </View>
          </View>
          {picking && (
            <DateTimePicker
              value={when}
              mode={picking}
              display="default"
              maximumDate={picking === 'date' ? new Date() : undefined}
              onChange={(event, selected) => {
                const which = picking
                setPicking(null)
                if (event.type !== 'set' || !selected) return
                const x = new Date(when)
                if (which === 'date') x.setFullYear(selected.getFullYear(), selected.getMonth(), selected.getDate())
                else x.setHours(selected.getHours(), selected.getMinutes(), 0, 0)
                setWhen(x)
              }}
            />
          )}
          <View style={styles.dues}>
            <View style={styles.due}>
              <Text style={styles.dueLabel}>Current cash</Text>
              <Text style={styles.dueValue}>{dues ? `Rs ${money(dues.rs)} (${sideText(dues.rs)})` : '…'}</Text>
              {after && <Text style={styles.dueAfter}>After: Rs {money(after.cash)} ({sideText(after.cash)})</Text>}
            </View>
            <View style={styles.due}>
              <Text style={styles.dueLabel}>Current metal</Text>
              <Text style={styles.dueValue}>{dues ? `${gramsText(dues.metal)} (${sideText(dues.metal)})` : '…'}</Text>
              {after && <Text style={styles.dueAfter}>After: {gramsText(after.metal)} ({sideText(after.metal)})</Text>}
            </View>
          </View>
          <View style={styles.field}>
            <Text style={styles.label}>Cash (Rs)</Text>
            <TextInput
              style={[styles.input, readOnly && styles.readonly]}
              keyboardType="numeric"
              value={cash}
              onChangeText={setCash}
              editable={!readOnly}
              autoFocus={mode === 'new'}
            />
          </View>
          <View style={styles.field}>
            <Text style={styles.label}>Metal</Text>
            <Pressable
              style={[styles.input, styles.metalBtn, readOnly && styles.readonly]}
              onPress={() => setPopup(true)}
              disabled={readOnly}
            >
              <Text style={[styles.metalBtnText, !summary && styles.metalBtnEmpty]}>
                {summary || (readOnly ? 'No metal' : '+ Add metal (weight, tunch, bhav katna)')}
              </Text>
            </Pressable>
          </View>
          <View style={styles.field}>
            <Text style={styles.label}>Remark</Text>
            <TextInput
              style={[styles.input, readOnly && styles.readonly]}
              value={remark}
              onChangeText={setRemark}
              editable={!readOnly}
              placeholder={readOnly ? '' : 'Optional note'}
              placeholderTextColor={theme.inkSoft}
              multiline
            />
          </View>
          {!readOnly && (
            <Text style={styles.hint}>
              {isIn
                ? 'Received from the party: cash and metal are deducted from what they owe. Bhav katna settles some grams at the bhav — those grams are deducted from the metal owed and their value is added to the cash owed, unless you also enter it as Cash above.'
                : 'Given to the party: cash and metal are added to what they owe. Bhav katna settles some grams at the bhav — those grams are added to the metal owed and their value is deducted from the cash owed, unless you also enter it as Cash above.'}
            </Text>
          )}
          {!!error && <Text style={styles.error}>{error}</Text>}

          {mode === 'view' ? (
            <View style={styles.actions}>
              <Pressable style={[styles.ghost, styles.flex, printing && styles.disabled]} onPress={printSaved} disabled={printing}>
                <Text style={styles.ghostText} numberOfLines={1}>{printLabel}</Text>
              </Pressable>
              <Pressable style={[styles.primary, styles.flex]} onPress={() => setMode('edit')}>
                <Text style={styles.primaryText}>EDIT</Text>
              </Pressable>
              <Pressable style={[styles.danger, styles.flex, saving && styles.disabled]} onPress={confirmDelete} disabled={saving}>
                <Text style={styles.dangerText}>DELETE</Text>
              </Pressable>
            </View>
          ) : (
            <View style={styles.actions}>
              {mode === 'edit' && (
                <Pressable style={[styles.ghost, saving && styles.disabled]} onPress={cancelEdit} disabled={saving}>
                  <Text style={styles.ghostText}>CANCEL</Text>
                </Pressable>
              )}
              <Pressable style={[styles.primary, styles.flex, saving && styles.disabled]} onPress={save} disabled={saving}>
                <Text style={styles.primaryText}>{printing ? printLabel : saving ? 'SAVING…' : mode === 'edit' ? 'SAVE CHANGES' : 'SAVE'}</Text>
              </Pressable>
            </View>
          )}

          {mode === 'view' && <EditLog entries={editLog} />}
        </ScrollView>
        </KeyboardScreen>
      )}

      {popup && <TxnMetalPopup direction={direction} initial={metal} onSave={setMetal} onClose={() => setPopup(false)} />}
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
    dateText: { fontSize: 16, color: theme.ink },
    dues: { flexDirection: 'row', gap: 10 },
    due: {
      flex: 1,
      gap: 2,
      backgroundColor: theme.chipBg,
      borderWidth: 1,
      borderColor: theme.borderStrong,
      borderRadius: 12,
      paddingHorizontal: 14,
      paddingVertical: 10,
    },
    dueLabel: { fontSize: 11, fontWeight: '700', letterSpacing: 0.4, color: theme.inkSoft, textTransform: 'uppercase' },
    dueValue: { fontSize: 16, fontWeight: '600', color: theme.ink },
    dueAfter: { fontSize: 12, color: theme.inkSoft },
    metalBtn: { borderStyle: 'dashed' },
    metalBtnText: { fontSize: 15, color: theme.ink },
    metalBtnEmpty: { color: theme.inkSoft },
    hint: { fontSize: 12, color: theme.inkSoft },
    error: { fontSize: 13, color: theme.danger },
    actions: { flexDirection: 'row', gap: 10 },
    primary: { backgroundColor: theme.accent, borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
    primaryText: { fontSize: 14, fontWeight: '700', letterSpacing: 0.5, color: theme.accentInk },
    danger: { borderWidth: 1, borderColor: theme.danger, borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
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
  })
}
