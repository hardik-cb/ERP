import { useEffect, useMemo, useState } from 'react'
import { AppState, BackHandler, KeyboardAvoidingView, Platform, ScrollView, StatusBar, StyleSheet, Text, TextInput, useColorScheme, View } from 'react-native'
import Pressable from './src/components/Pressable'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { useFonts, SpaceGrotesk_600SemiBold, SpaceGrotesk_700Bold } from '@expo-google-fonts/space-grotesk'
import TopBar from './src/components/TopBar'
import TabBar from './src/components/TabBar'
import PageTransition from './src/components/PageTransition'
import { setHapticsOn } from './src/components/Pressable'
import SaleList from './src/components/SaleList'
import LiveBhav from './src/components/LiveBhav'
import Memory from './src/components/Memory'
import Settings from './src/components/Settings'
import { dailyBackupIfDue } from './src/backup'
import Stock from './src/components/Stock'
import Owed from './src/components/Owed'
import Balance from './src/components/Balance'
import StockItem from './src/components/StockItem'
import StockAdjust from './src/components/StockAdjust'
import Transactions from './src/components/Transactions'
import TransactionForm from './src/components/TransactionForm'
import TxnPreview from './src/components/TxnPreview'
import Statement from './src/components/Statement'
import Estimate from './src/components/Estimate'
import AddParty from './src/components/AddParty'
import AddItem from './src/components/AddItem'
import AlterParty from './src/components/AlterParty'
import AlterItems from './src/components/AlterItems'
import PartyDetail from './src/components/PartyDetail'
import ItemDetail from './src/components/ItemDetail'
import PartySearch from './src/components/PartySearch'
import AddItemSearch from './src/components/AddItemSearch'
import ItemRow from './src/components/ItemRow'
import LabourPopup from './src/components/LabourPopup'
import PackagingPopup from './src/components/PackagingPopup'
import PasePopup from './src/components/PasePopup'
import MetalPopup from './src/components/MetalPopup'
import SettlementSection from './src/components/SettlementSection'
import { billTitle, netShown, netTotalShown, wt2, grandTotals, fmtRs, fmtWt, paseAmount, metalSettlement, itemTotals, labourRows } from './src/calc'
import { createId } from './src/id'
import EditLog from './src/components/EditLog'
import { leave, useChanged, useLeaveGuard } from './src/leaveGuard'
import { deleteBill, getBill, getBillLog, getNextBillNo, getPartyDues, getPartyItemRates, getPartyItemLabour, getStockMap, saveBill, updateBill, getSetting } from './src/db'
import { applyThemeMode, fonts, sideColor, useTheme } from './src/theme'
import { resumeBhavLive } from './modules/bhav-live'
import { warmUpPrinter } from './src/printer'
import Alert from './src/alert'
import AlertHost from './src/components/AlertHost'

// billNo given: opens that bill read-only, with an Edit button.
// kind: 'sale' or 'purchase' for a new bill (a saved bill keeps its own kind).
// A purchase is the same form; only its effect on the party is the opposite.
// retail: a Retail sale (weights kept to 2 decimals, not rounded to grams; sales only).
function SaleForm({ billNo, kind: newKind = 'sale', retail: newRetail = false, startEditing, initialParty, onBack, onSaved, onPrint }) {
  const [mode, setMode] = useState(billNo ? (startEditing ? 'edit' : 'view') : 'new') // new | view | edit
  const [loading, setLoading] = useState(Boolean(billNo))
  const theme = useTheme()
  const scheme = useColorScheme()
  const styles = makeStyles(theme)

  const [kind, setKind] = useState(newKind)
  const [retail, setRetail] = useState(newKind === 'sale' && newRetail)
  const title = retail ? 'Retail sale' : billTitle(kind)
  const [partyId, setPartyId] = useState(null)
  const [partyName, setPartyName] = useState('')
  const [previousDues, setPreviousDues] = useState({ rs: 0, metal: 0 })
  const [invoiceNo, setInvoiceNo] = useState('')
  const [saving, setSaving] = useState(false)
  const [date, setDate] = useState(() => new Date())
  const [time, setTime] = useState(() => new Date())
  const [items, setItems] = useState([])
  // % last billed to the selected party per item (lower-case name -> %).
  const [partyRates, setPartyRates] = useState({})
  const [partyLabour, setPartyLabour] = useState({}) // last labour billed to the party, per item
  const [settlement, setSettlement] = useState(null)
  const [received, setReceived] = useState('')
  const [remark, setRemark] = useState('')

  // Unsaved changes: back asks before leaving (leaveGuard.js). A new bill counts
  // from what was typed (a party chosen beforehand does not); an edit from the
  // moment Edit was pressed.
  const changed = useChanged(!loading && mode !== 'view', {
    party: initialParty ? null : partyId,
    items,
    settlement,
    received,
    remark,
    date: String(date),
    time: String(time),
  })
  useLeaveGuard(changed)

  // popup state: { kind: 'labour'|'packaging'|'pase'|'metal', itemId? }
  const [popup, setPopup] = useState(null)

  const totals = useMemo(() => grandTotals(items), [items])
  // Purchase only: current stock per item (this bill left out), to show
  // "Stock before -> after" under each line. Sales change stock without showing it.
  const [stockMap, setStockMap] = useState(null)
  useEffect(() => {
    if (kind === 'purchase') getStockMap({ excludeBillNo: billNo }).then(setStockMap).catch(() => {})
  }, [kind, billNo])
  const stockLines = useMemo(() => {
    if (kind !== 'purchase' || !stockMap) return {}
    const running = { ...stockMap }
    const out = {}
    for (const it of items) {
      const key = String(it.name).trim().toLowerCase()
      const before = running[key] || 0
      const add = netShown(it, itemTotals(it).netWt)
      running[key] = before + add
      out[it.id] = { before, after: before + add, add }
    }
    return out
  }, [kind, stockMap, items])
  // Metal totals for the summary card: gross, packing (less), net and fine silver,
  // each item rounded like the bill.
  const metal = useMemo(
    () =>
      items.reduce(
        (a, it) => {
          const t = itemTotals(it)
          a.gross += Number(it.qty) || 0
          a.less += t.packWt
          a.net += netShown(it, t.netWt)
          return a
        },
        { gross: 0, less: 0, net: 0 }
      ),
    [items]
  )
  // Retail sale: the Net total follows the retail rounding too, with its decimals shown.
  const netTotal = netTotalShown(items, metal.net)

  // Totals shown and saved always follow the current items, even if an item
  // was changed after the Pase/Metal popup was last saved.
  const liveSettlement = useMemo(() => {
    if (!settlement) return null
    if (settlement.mode === 'pase') {
      return {
        ...settlement,
        amount: paseAmount({ rate: settlement.rate, weightTotal: totals.wt, labourTotal: totals.rs }).total,
      }
    }
    const m = metalSettlement({
      rate: settlement.rate,
      rows: settlement.rows,
      weightTotal: totals.wt,
      labourTotal: totals.rs,
      bhavKatna: settlement.bhavKatna,
      katnaWt: settlement.katnaWt,
    })
    return { ...settlement, amount: m.total, metalBalance: m.metalBalance }
  }, [settlement, totals])

  const loadBill = async () => {
    const b = await getBill(billNo)
    setKind(b.kind)
    setRetail(Boolean(b.retail))
    setPartyId(b.partyId)
    setPartyName(b.partyName)
    setPreviousDues(b.prevDues)
    getPartyItemRates(b.partyId, b.kind).then(setPartyRates).catch(() => {})
    getPartyItemLabour(b.partyId, b.kind).then(setPartyLabour).catch(() => {})
    setInvoiceNo(b.billNo)
    setDate(new Date(b.billTs))
    setTime(new Date(b.billTs))
    setItems(b.items)
    setSettlement(b.settlement)
    setReceived(b.received === 0 ? '' : String(b.received))
    setRemark(b.remark || '')
  }

  useEffect(() => {
    if (billNo) {
      loadBill()
        .catch((e) => Alert.alert('Could not open bill', String(e?.message || e)))
        .finally(() => setLoading(false))
    } else {
      getNextBillNo().then(setInvoiceNo)
      // Opened from a party's transactions: that party is already chosen.
      if (initialParty) handleSelectParty(initialParty)
    }
  }, [])

  const handleSelectParty = async (party) => {
    setPartyId(party.id)
    setPartyName(party.name)
    const [dues, rates, labours] = await Promise.all([
      getPartyDues(party.id),
      getPartyItemRates(party.id, kind).catch(() => ({})),
      getPartyItemLabour(party.id, kind).catch(() => ({})),
    ])
    setPreviousDues(dues)
    setPartyRates(rates)
    setPartyLabour(labours)
    // Items already on the form take this party's last % and labour too (a
    // piece count already typed is kept).
    setItems((list) =>
      list.map((it) => {
        const key = String(it.name).trim().toLowerCase()
        const pct = rates[key]
        const next = pct == null ? it : { ...it, pct }
        return labours[key] ? { ...next, labour: lastLabour(labours[key], it.labour) } : next
      })
    )
  }

  const handleEditParty = () => {
    setPartyId(null)
    setPartyName('')
    setPreviousDues({ rs: 0, metal: 0 })
    setPartyRates({})
    setPartyLabour({})
  }

  const handleSave = async () => {
    if (!partyId) return Alert.alert('Select a party', 'Pick a party from the list before saving.')
    if (items.length === 0) return Alert.alert('No items', 'Add at least one item before saving.')

    // Date and time are separate pickers; combine them into one timestamp.
    const billTs = new Date(
      date.getFullYear(),
      date.getMonth(),
      date.getDate(),
      time.getHours(),
      time.getMinutes()
    ).getTime()

    setSaving(true)
    try {
      const payload = { partyId, billTs, items, totals, settlement: liveSettlement, received, remark, kind, retail }
      if (mode === 'edit') {
        await updateBill(billNo, payload)
        Alert.alert('Updated', `${title} #${billNo} updated.`)
        await loadBill()
        setMode('view')
      } else {
        const savedNo = await saveBill(payload)
        Alert.alert('Saved', `${title} #${savedNo} saved.`)
        onSaved()
      }
    } catch (e) {
      Alert.alert('Could not save', String(e?.message || e))
    } finally {
      setSaving(false)
    }
  }

  const cancelEdit = async () => {
    await loadBill()
    setMode('view')
  }

  const readOnly = mode === 'view'

  // Edit trail under an opened sale; refreshed whenever the view is shown again.
  const [editLog, setEditLog] = useState([])
  useEffect(() => {
    if (billNo && mode === 'view') getBillLog(billNo).then(setEditLog).catch(() => {})
  }, [billNo, mode])

  const confirmDelete = () =>
    Alert.alert(
      `Delete ${title.toLowerCase()} #${billNo}?`,
      `${partyName}\n\nWarning: its entries are reversed and the party balance is restored. This cannot be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            setSaving(true)
            try {
              await deleteBill(billNo)
              onBack()
            } catch (e) {
              setSaving(false)
              Alert.alert('Could not delete', String(e?.message || e))
            }
          },
        },
      ]
    )

  // The % prefilled is the one last billed to this party for the item, else the item's default.
  // The labour prefilled is likewise the one last billed to this party for the item.
  const addItem = (master) => {
    const last = partyLabour[master.name.trim().toLowerCase()]
    const labour = last
      ? lastLabour(last)
      : master.rate == null
        ? []
        : master.rateMode === 'piece'
          ? [{ id: createId('labour'), mode: 'piece', rate: master.rate, qty: '', ratePerKg: '' }]
          : [{ id: createId('labour'), mode: 'weight', rate: '', qty: '', ratePerKg: master.rate }]
    setItems((list) => [
      ...list,
      { id: createId('item'), ...(retail ? { retail: true } : {}), name: master.name, qty: '', pct: partyRates[master.name.trim().toLowerCase()] ?? master.pct ?? 100, packaging: [], labour },
    ])
  }

  const updateItem = (id, next) => {
    setItems((list) => list.map((it) => (it.id === id ? next : it)))
  }

  const removeItem = (id) => {
    setItems((list) => list.filter((it) => it.id !== id))
  }

  const openPopup = (kind, itemId) => setPopup({ kind, itemId })
  const closePopup = () => setPopup(null)

  const activeItem = popup?.itemId ? items.find((it) => it.id === popup.itemId) : null

  if (loading) {
    return (
      <View style={styles.root}>
        <Text style={styles.loading}>Loading…</Text>
      </View>
    )
  }

  return (
    <View style={styles.root}>
      <StatusBar barStyle={scheme === 'dark' ? 'light-content' : 'dark-content'} />
      <TopBar title={title} readOnly={readOnly} onBack={() => leave(onBack)} onPrint={billNo && mode === 'view' ? onPrint : undefined} invoiceNo={invoiceNo} date={date} onDateChange={setDate} time={time} onTimeChange={setTime} />

      <KeyboardAvoidingView
        style={styles.flex}
        // Edge-to-edge Android does not resize for the keyboard, so pad on both platforms.
        behavior="padding"
      >
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          <View style={[styles.card, styles.cardTop]}>
            <Text style={styles.fieldLabel}>Party</Text>
            <PartySearch
              readOnly={Boolean(billNo)}
              value={partyName}
              onSelect={handleSelectParty}
              onEdit={handleEditParty}
            />
            {partyId ? (
              <View style={styles.duesRow}>
                <Text style={styles.duesLabel}>Previous dues</Text>
                <View style={[styles.duePill, { backgroundColor: previousDues.rs < 0 ? theme.jamaSoft : theme.naamSoft }]}>
                  <Text style={[styles.duePillText, { color: sideColor(theme, previousDues.rs) }]}>
                    Rs {Math.round(Math.abs(previousDues.rs)).toLocaleString('en-IN')} · {Math.round(Math.abs(previousDues.metal))} g
                    {previousDues.rs < 0 || previousDues.metal < 0 ? ' Jama' : previousDues.rs > 0 || previousDues.metal > 0 ? ' Naam' : ''}
                  </Text>
                </View>
              </View>
            ) : null}
          </View>

          <View style={[styles.card, styles.itemsCard]}>
            <View style={styles.itemsHead}>
              <Text style={[styles.itemsHeadText, styles.itemsHeadName]}>Item</Text>
              <Text style={styles.itemsHeadText}>Qnt g</Text>
              <Text style={styles.itemsHeadText}>Net g</Text>
              <Text style={[styles.itemsHeadText, styles.itemsHeadNarrow]}>%</Text>
              <View style={styles.itemsHeadRemove} />
            </View>

            {items.map((item, idx) => (
              <ItemRow
                key={item.id}
                item={item}
                index={idx}
                onChange={(next) => updateItem(item.id, next)}
                onOpenLabour={() => openPopup('labour', item.id)}
                onOpenPackaging={() => openPopup('packaging', item.id)}
                onRemove={() => removeItem(item.id)}
                readOnly={readOnly}
                stock={stockLines[item.id]}
              />
            ))}

            {!readOnly && <AddItemSearch onAdd={addItem} />}
          </View>

          <View style={styles.card}>
            <View style={styles.metalGrid}>
              {[
                ['Gross', metal.gross],
                ['Less', metal.less],
                ['Net', netTotal],
              ].map(([label, v]) => (
                <View key={label} style={styles.metalCell}>
                  <Text style={styles.metalLabel}>{label}</Text>
                  <Text style={styles.metalValue}>{label === 'Less' || (label === 'Net' && retail) ? `${wt2(v)}g` : fmtWt(v)}</Text>
                </View>
              ))}
              <View style={[styles.metalCell, styles.metalCellSilver]}>
                <Text style={[styles.metalLabel, { color: theme.brass }]}>Silver</Text>
                <Text style={[styles.metalValue, { color: theme.brass }]}>{retail ? `${wt2(totals.wt)}g` : fmtWt(totals.wt)}</Text>
              </View>
            </View>
            <View style={styles.totalLine}>
              <Text style={styles.totalLineLabel}>Labour total</Text>
              <Text style={styles.totalLineValue}>{fmtRs(totals.rs)}</Text>
            </View>
            {kind === 'purchase' && metal.net > 0 && (
              <View style={styles.stockTotal}>
                <Text style={styles.stockTotalLabel}>{readOnly ? 'Added to stock' : 'Adds to stock on save'}</Text>
                <Text style={styles.stockTotalValue}>+{fmtWt(metal.net)}</Text>
              </View>
            )}

            <SettlementSection
              kind={kind}
              readOnly={readOnly}
              totalWeight={totals.wt}
              labourTotal={totals.rs}
              settlement={liveSettlement}
              received={received}
              onReceivedChange={setReceived}
              onOpenPase={() => openPopup('pase')}
              onOpenMetal={() => openPopup('metal')}
              onReopenSettlement={() => openPopup(settlement?.mode === 'pase' ? 'pase' : 'metal')}
              onClearSettlement={() => setSettlement(null)}
            />
          </View>

          <View style={styles.card}>
            <Text style={styles.fieldLabel}>Remark</Text>
            <TextInput
              style={[styles.remarkInput, readOnly && styles.remarkReadOnly]}
              placeholder="Printed on the receipt"
              placeholderTextColor={theme.inkSoft}
              value={remark}
              onChangeText={setRemark}
              editable={!readOnly}
              multiline
            />
          </View>

            {mode === 'view' ? (
              <View style={styles.formActions}>
                <Pressable style={[styles.saveBtn, styles.flex]} onPress={() => setMode('edit')}>
                  <Text style={styles.saveBtnText}>EDIT</Text>
                </Pressable>
                <Pressable style={[styles.deleteBtn, styles.flex, saving && styles.saveBtnDisabled]} onPress={confirmDelete} disabled={saving}>
                  <Text style={styles.deleteBtnText}>DELETE</Text>
                </Pressable>
              </View>
            ) : (
              <View style={styles.formActions}>
                {mode === 'edit' && (
                  <Pressable style={[styles.cancelBtn, saving && styles.saveBtnDisabled]} onPress={cancelEdit} disabled={saving}>
                    <Text style={styles.cancelBtnText}>CANCEL</Text>
                  </Pressable>
                )}
                <Pressable
                  style={[styles.saveBtn, styles.flex, saving && styles.saveBtnDisabled]}
                  onPress={handleSave}
                  disabled={saving}
                >
                  <Text style={styles.saveBtnText}>
                    {saving ? 'SAVING…' : mode === 'edit' ? 'SAVE CHANGES' : 'SAVE'}
                  </Text>
                </Pressable>
              </View>
            )}

            {mode === 'view' && <EditLog entries={editLog} />}
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Mounted only while open, so each open starts from the saved data. */}
      {popup?.kind === 'labour' && activeItem && (
        <LabourPopup
          visible
          initial={labourRows(activeItem)}
          netWt={itemTotals(activeItem).netWt}
          onSave={(labour) => updateItem(activeItem.id, { ...activeItem, labour })}
          onClose={closePopup}
        />
      )}

      {popup?.kind === 'packaging' && activeItem && (
        <PackagingPopup
          visible
          initial={activeItem.packaging}
          onSave={(rows) => updateItem(activeItem.id, { ...activeItem, packaging: rows })}
          onClose={closePopup}
        />
      )}

      {popup?.kind === 'pase' && (
        <PasePopup
          visible
          totals={totals}
          initial={settlement?.mode === 'pase' ? settlement : null}
          onSave={setSettlement}
          onClose={closePopup}
        />
      )}

      {popup?.kind === 'metal' && (
        <MetalPopup
          visible
          totals={totals}
          initial={settlement?.mode === 'metal' ? settlement : null}
          onSave={setSettlement}
          onClose={closePopup}
        />
      )}
    </View>
  )
}

function makeStyles(theme) {
  return StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: theme.bg,
      paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight : 0,
    },
    flex: { flex: 1 },
    scroll: { flex: 1 },
    scrollContent: { padding: 16, paddingBottom: 40, gap: 12 },
    card: {
      backgroundColor: theme.cardBg,
      borderRadius: 16,
      padding: 14,
      gap: 12,
    },
    cardTop: { zIndex: 20 },
    itemsCard: { zIndex: 10, gap: 10 },
    duePill: { borderRadius: 999, paddingVertical: 4, paddingHorizontal: 10 },
    duePillText: { fontSize: 12, fontWeight: '700' },
    metalGrid: { flexDirection: 'row', gap: 6 },
    metalCell: { flex: 1, backgroundColor: theme.chipBg, borderRadius: 10, paddingVertical: 8, alignItems: 'center', gap: 1 },
    metalCellSilver: { backgroundColor: theme.brassSoft },
    metalLabel: { fontSize: 11, color: theme.inkSoft, fontWeight: '600' },
    metalValue: { fontFamily: fonts.displaySemi, fontSize: 15, color: theme.ink },
    totalLine: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
    stockTotal: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: theme.jamaSoft, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 12 },
    stockTotalLabel: { fontSize: 13, fontWeight: '600', color: theme.jama },
    stockTotalValue: { fontFamily: fonts.displaySemi, fontSize: 16, color: theme.jama },
    totalLineLabel: { fontSize: 14, color: theme.inkSoft },
    totalLineValue: { fontSize: 15, fontWeight: '700', color: theme.ink },
    duesRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    duesLabel: {
      fontSize: 11,
      fontWeight: '700',
      letterSpacing: 0.4,
      color: theme.inkSoft,
      textTransform: 'uppercase',
    },
    duesValues: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    chip: {
      borderWidth: 1,
      borderColor: theme.borderStrong,
      borderRadius: 8,
      paddingVertical: 5,
      paddingHorizontal: 12,
      backgroundColor: theme.chipBg,
    },
    chipText: { fontSize: 13, color: theme.ink },
    itemsHead: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 2 },
    itemsHeadName: { flex: 1, width: 'auto', textAlign: 'left' },
    itemsHeadText: {
      width: 52,
      fontSize: 10,
      fontWeight: '700',
      color: theme.inkSoft,
      textTransform: 'uppercase',
      textAlign: 'center',
    },
    itemsHeadNarrow: { width: 44 },
    itemsHeadRemove: { width: 20 },
    saveBtn: {
      backgroundColor: theme.accent,
      borderRadius: 14,
      minHeight: 52,
      justifyContent: 'center',
      alignItems: 'center',
    },
    saveBtnDisabled: { opacity: 0.6 },
    formActions: { flexDirection: 'row', gap: 10 },
    remarkInput: {
      borderWidth: 1,
      borderColor: theme.border,
      borderRadius: 12,
      minHeight: 48,
      paddingVertical: 8,
      paddingHorizontal: 12,
      fontSize: 15,
      color: theme.ink,
    },
    remarkReadOnly: { opacity: 0.85 },
    deleteBtn: {
      borderWidth: 1,
      borderColor: theme.danger,
      borderRadius: 14,
      minHeight: 52,
      justifyContent: 'center',
      alignItems: 'center',
    },
    deleteBtnText: { fontSize: 14, fontWeight: '700', letterSpacing: 0.5, color: theme.danger },
    cancelBtn: {
      borderWidth: 1,
      borderColor: theme.borderStrong,
      borderRadius: 14,
      minHeight: 52,
      justifyContent: 'center',
      paddingHorizontal: 22,
      alignItems: 'center',
    },
    cancelBtnText: { fontSize: 14, fontWeight: '700', letterSpacing: 0.5, color: theme.ink },
    loading: { textAlign: 'center', color: theme.inkSoft, paddingVertical: 60 },
    saveBtnText: { fontSize: 14, fontWeight: '700', letterSpacing: 0.5, color: theme.accentInk },
    fieldLabel: {
      fontSize: 12,
      fontWeight: '700',
      letterSpacing: 0.4,
      color: theme.inkSoft,
      textTransform: 'uppercase',
    },
  })
}

// A party's last labour rows for an item as fresh form rows; a piece count
// already typed on the line (same row, per piece) is kept.
function lastLabour(rows, current = []) {
  return rows.map((l, i) => ({
    ...l,
    id: createId('labour'),
    qty: l.mode === 'piece' && current[i]?.mode === 'piece' ? current[i].qty ?? '' : '',
  }))
}

export default function App() {
  const [fontsLoaded] = useFonts({ SpaceGrotesk_600SemiBold, SpaceGrotesk_700Bold })
  // AlertHost draws every Alert.alert as the app's own card (src/alert.js).
  return (
    <SafeAreaProvider>
      {fontsLoaded ? (
        <>
          <Main />
          <AlertHost />
        </>
      ) : null}
    </SafeAreaProvider>
  )
}

// Which bottom tab a screen belongs to (main screens only).
const TAB_OF = { list: 'sales', transactions: 'ledger', alterParty: 'parties', alterItem: 'parties', stock: 'stock' }
const TAB_SCREEN = { sales: 'list', ledger: 'transactions', parties: 'alterParty', stock: 'stock' }

function Main() {
  const theme = useTheme()
  // Android: keep the live bhav running in the background (notification + home-screen
  // widget) unless the user turned it off.
  useEffect(() => {
    // The saved Light / Dark / System choice (Settings > Appearance).
    getSetting('theme', 'system')
      .then(applyThemeMode)
      .catch(() => {})
    // Button vibration on / off (Settings > Appearance).
    getSetting('haptics', '1')
      .then((v) => setHapticsOn(v !== '0'))
      .catch(() => {})
    resumeBhavLive().catch(() => {})
    // Look for the receipt printer in the background, so Print is instant later.
    warmUpPrinter()
    // Daily cloud backup: on start, whenever the app comes back to the screen, and hourly.
    dailyBackupIfDue()
    const sub = AppState.addEventListener('change', (s) => s === 'active' && dailyBackupIfDue())
    const timer = setInterval(dailyBackupIfDue, 60 * 60 * 1000)
    return () => {
      sub.remove()
      clearInterval(timer)
    }
  }, [])

  // 'list' | 'new' | 'alterParty' | 'addParty' | 'alterItem' | 'addItem' | { billNo, edit? } to view (or edit) a bill
  const [screen, setScreen] = useState('list')
  // Party picked on the Transactions screen; kept while its sub-screens are open.
  const [txnParty, setTxnParty] = useState(null)
  const [txnRange, setTxnRange] = useState({ from: null, to: null })

  // Android's back button goes up one level: Add Party/Items -> Alter Party/Items -> list.
  useEffect(() => {
    // Every way back goes through leave(): a form with unsaved changes asks first.
    const go = (to) => leave(() => setScreen(to))
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (screen.partyDetail && screen.back) {
        go(screen.back)
        return true
      }
      if (screen === 'addParty' || screen.partyDetail) {
        go('alterParty')
        return true
      }
      if (screen === 'addItem' || screen.itemDetail) {
        go('alterItem')
        return true
      }
      if (screen.stockItem) {
        go('stock')
        return true
      }
      if (screen.stockAdjust) {
        go(screen.back || 'stock')
        return true
      }
      if (screen.txn || screen.newFor) {
        go(screen.back || (screen.txn && !screen.party ? 'list' : 'transactions'))
        return true
      }
      if (screen !== 'list') {
        go(screen.back || 'list')
        return true
      }
      return false
    })
    return () => sub.remove()
  }, [screen])

  const pickNew = (key) => {
    const to = { sale: 'new', purchase: 'newPurchase', retail: 'newRetail', payIn: { txn: 'in', party: null }, payOut: { txn: 'out', party: null }, note: 'memory', addParty: 'addParty', addItem: 'addItem' }[key]
    if (to) setScreen(to)
  }
  // Main screens sit above the bottom tab bar (Home · Ledger · Parties · Stock).
  // The New buttons (sale, purchase, payments, note, party, item) are on Home.
  const withTabs = (content) => (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <View style={{ flex: 1 }}>{content}</View>
      <TabBar active={TAB_OF[screen]} onTab={(t) => setScreen(TAB_SCREEN[t])} />
    </View>
  )

  // Every page goes through PageTransition (slide + fade when the screen changes).
  const renderPage = () => {
    // The list refetches every time it mounts, so changes show up on return.
    if (screen === 'list') {
      return withTabs(
        <SaleList
          onPick={pickNew}
          onSettings={() => setScreen('settings')}
          onOwed={(side) => setScreen({ owed: side })}
        />
      )
    }
    if (screen === 'transactions') {
      return withTabs(
        <Transactions
          party={txnParty}
          onPartyChange={setTxnParty}
          range={txnRange}
          onRangeChange={setTxnRange}
          onPrint={() => setScreen({ statement: true, back: 'transactions' })}
          onBack={() => setScreen('list')}
          onTxn={(direction, party) => setScreen({ txn: direction, party })}
          onAddSale={(party) => setScreen({ newFor: party })}
          onAddPurchase={(party) => setScreen({ newFor: party, kind: 'purchase' })}
          onPartyInfo={(party) => setScreen({ partyDetail: party.id, back: 'transactions' })}
          onOpenBill={(billNo) => setScreen({ billNo, back: 'transactions' })}
          onOpenTxn={(t) => setScreen({ txn: t.kind === 'txn_in' ? 'in' : 'out', party: { id: t.partyId, name: t.partyName }, txnId: t.id })}
        />
      )
    }
    if (screen.txn) {
      const done = screen.back || (screen.party ? 'transactions' : 'list')
      return (
        <TransactionForm
          direction={screen.txn}
          party={screen.party}
          txnId={screen.txnId}
          onBack={() => setScreen(done)}
          onDone={() => setScreen(done)}
          // The voucher preview; back returns to the open transaction, or after a
          // save to where Done would go (an edit gives the transaction a new id).
          onView={(id, { saved } = {}) => setScreen({ txnPreview: id, back: saved ? done : screen })}
        />
      )
    }
    if (screen.txnPreview) {
      return <TxnPreview txnId={screen.txnPreview} onBack={() => setScreen(screen.back || 'list')} />
    }
    if (screen.statement) {
      return <Statement party={txnParty} range={txnRange} onBack={() => setScreen(screen.back || 'transactions')} />
    }
    if (screen.estimate) {
      return <Estimate billNo={screen.estimate} onBack={() => setScreen(screen.back || 'list')} />
    }
    if (screen.balance) {
      return <Balance partyId={screen.balance} onBack={() => setScreen(screen.back || 'list')} />
    }
    if (screen.owed) {
      return <Owed side={screen.owed} onBack={() => setScreen('list')} onOpenParty={(p) => setScreen({ partyDetail: p.id, back: { owed: screen.owed } })} />
    }
    if (screen === 'stock') {
      return withTabs(<Stock onOpen={(name) => setScreen({ stockItem: name })} onAdjust={() => setScreen({ stockAdjust: true, back: 'stock' })} />)
    }
    if (screen.stockItem) {
      const here = { stockItem: screen.stockItem }
      return (
        <StockItem
          name={screen.stockItem}
          onBack={() => setScreen('stock')}
          onAdjust={(name) => setScreen({ stockAdjust: true, name, back: here })}
          onOpenBill={(billNo) => setScreen({ billNo, back: here })}
        />
      )
    }
    if (screen.stockAdjust) {
      return (
        <StockAdjust
          name={screen.name}
          onBack={() => setScreen(screen.back || 'stock')}
          onDone={(name) => setScreen(screen.name ? screen.back : { stockItem: name })}
        />
      )
    }
    if (screen === 'memory') {
      return withTabs(
        <Memory
          onBack={() => setScreen('list')}
          onItems={() => setScreen('alterItem')}
          onLiveBhav={() => setScreen({ liveBhav: true, back: 'memory' })}
          onSettings={() => setScreen({ settings: true, back: 'memory' })}
        />
      )
    }
    if (screen === 'settings' || screen.settings) {
      return <Settings
          section={screen.section}
          onOpen={(section) => setScreen({ settings: true, section, back: screen })}
          onBack={() => setScreen(screen.back || 'list')}
          onRestored={() => setScreen('list')}
        />
    }
    if (screen.liveBhav) {
      return <LiveBhav onBack={() => setScreen(screen.back || 'list')} />
    }
    if (screen === 'liveBhav') {
      return <LiveBhav onBack={() => setScreen('list')} />
    }
    if (screen === 'alterParty') {
      return withTabs(
        <AlterParty
          onSwitch={() => setScreen('alterItem')}
          onBack={() => setScreen('list')}
          onAdd={() => setScreen('addParty')}
          onOpen={(p) => setScreen({ partyDetail: p.id })}
        />
      )
    }
    if (screen === 'addParty') {
      return <AddParty onBack={() => setScreen('alterParty')} onDone={() => setScreen('alterParty')} />
    }
    if (screen.partyDetail) {
      // Opened from To collect / To pay: back returns there (kept through its sub-screens).
      const here = { partyDetail: screen.partyDetail, back: screen.back }
      return (
        <PartyDetail
          partyId={screen.partyDetail}
          onBack={() => setScreen(screen.back || 'alterParty')}
          onDone={() => setScreen(screen.back || 'alterParty')}
          onSale={(p) => setScreen({ newFor: p, back: here })}
          onPurchase={(p) => setScreen({ newFor: p, kind: 'purchase', back: here })}
          onPrintBalance={() => setScreen({ balance: screen.partyDetail, back: here })}
          onOpenBill={(billNo) => setScreen({ billNo, back: here })}
          onOpenTxn={(t) => setScreen({ txn: t.kind === 'txn_in' ? 'in' : 'out', party: { id: t.partyId, name: t.partyName }, txnId: t.id, back: here })}
          onTxn={(direction, p) => setScreen({ txn: direction, party: p, back: here })}
          onStatement={(p) => {
            setTxnParty(p)
            setTxnRange({ from: null, to: null })
            setScreen({ statement: true, back: here })
          }}
        />
      )
    }
    if (screen === 'alterItem') {
      return withTabs(
        <AlterItems
          onSwitch={() => setScreen('alterParty')}
          onBack={() => setScreen('list')}
          onAdd={() => setScreen('addItem')}
          onOpen={(item) => setScreen({ itemDetail: item })}
        />
      )
    }
    if (screen === 'addItem') {
      return <AddItem onBack={() => setScreen('alterItem')} onDone={() => setScreen('alterItem')} />
    }
    if (screen.itemDetail) {
      return <ItemDetail item={screen.itemDetail} onBack={() => setScreen('alterItem')} onDone={() => setScreen('alterItem')} />
    }
    // 'new' / 'newPurchase' / 'newRetail' / { newFor, kind? } start a bill; { billNo } opens one.
    const fresh = screen === 'new' || screen === 'newPurchase' || screen === 'newRetail' || Boolean(screen.newFor)
    const newKind = screen === 'newPurchase' || screen.kind === 'purchase' ? 'purchase' : 'sale'
    const newRetail = screen === 'newRetail'
    return (
      <SaleForm
        key={fresh ? `new-${newKind}-${newRetail ? 'retail' : ''}-${screen.newFor?.id ?? ''}` : screen.billNo}
        billNo={fresh ? undefined : screen.billNo}
        kind={newKind}
        retail={newRetail}
        startEditing={!fresh && screen.edit}
        initialParty={screen.newFor}
        onPrint={() => setScreen({ estimate: screen.billNo, back: screen })}
        onBack={() => setScreen(screen.back || (screen.newFor ? 'transactions' : 'list'))}
        onSaved={() => setScreen(screen.back || (screen.newFor ? 'transactions' : 'list'))}
      />
    )
  }
  return <PageTransition screen={screen}>{renderPage()}</PageTransition>
}
