import { useEffect, useMemo, useState } from 'react'
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native'
import Pressable from './Pressable'
import { WebView } from 'react-native-webview'
import PageHeader, { pageTopPadding } from './PageHeader'
import { getBalances, getStatement } from '../db'
import { buildStatementHtml, saveStatement, shareStatement } from '../statement'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useTheme } from '../theme'
import Icon from './Icon'
import { printStatement } from '../printer'
import Alert from '../alert'

const dayStart = (d) => (d ? new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0).getTime() : undefined)
const dayEnd = (d) => (d ? new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999).getTime() : undefined)

// Preview of the statement for the Transactions screen's current filter (party
// and date range), with Save (print dialog -> Save as PDF) and Share.
export default function Statement({ party, range, onBack }) {
  const theme = useTheme()
  const styles = makeStyles(theme)
  const insets = useSafeAreaInsets()
  const [data, setData] = useState(null)
  const [busy, setBusy] = useState(false)
  const [printed, setPrinted] = useState(false)
  const [printStep, setPrintStep] = useState('') // '' | 'finding' | 'printing'

  useEffect(() => {
    const from = dayStart(range.from)
    const to = dayEnd(range.to)
    Promise.all([getStatement({ partyId: party?.id, from, to }), getBalances({ partyId: party?.id })])
      .then(([items, balances]) => setData({ items, balances, party, from, to }))
      .catch((e) => Alert.alert('Could not open statement', String(e?.message || e)))
  }, [])

  const html = useMemo(() => (data ? buildStatementHtml(data, { preview: true }) : null), [data])

  const run = async (action, failTitle) => {
    setBusy(true)
    try {
      await action(data)
    } catch (e) {
      Alert.alert(failTitle, String(e?.message || e))
    } finally {
      setBusy(false)
    }
  }

  // The whole range on the shop's receipt printer.
  const print = () =>
    run(async (d) => {
      try {
        await printStatement(d, setPrintStep)
      } finally {
        setPrintStep('')
      }
      setPrinted(true)
      setTimeout(() => setPrinted(false), 3000)
    }, 'Could not print')

  const disabled = !data || busy
  return (
    <View style={styles.root}>
      <PageHeader title="Statement" onBack={onBack} />
      {!!printStep && (
        <View style={styles.printBanner}>
          <ActivityIndicator size="small" color={theme.accent} />
          <Text style={styles.printBannerText}>{printStep === 'finding' ? 'Finding printer on this Wi-Fi…' : 'Printing…'}</Text>
        </View>
      )}
      {html ? <WebView originWhitelist={['*']} source={{ html }} style={styles.web} /> : <Text style={styles.loading}>Loading…</Text>}
      <View style={[styles.footer, { paddingBottom: 14 + insets.bottom }]}>
        <View style={styles.footRow}>
          <Pressable style={[styles.iconBtn, disabled && styles.disabled]} disabled={disabled} onPress={() => run(saveStatement, 'Could not download')} hitSlop={6}>
            <Icon name="download" size={20} color={theme.ink} />
          </Pressable>
          <Pressable style={[styles.iconBtn, disabled && styles.disabled]} disabled={disabled} onPress={() => run(shareStatement, 'Could not share')} hitSlop={6}>
            <Icon name="share" size={20} color={theme.ink} />
          </Pressable>
          <Pressable style={[styles.btn, styles.primary, styles.printBtn, disabled && styles.disabled]} disabled={disabled} onPress={print}>
            <Icon name="print" size={18} color={theme.accentInk} />
            <Text style={styles.primaryText}>{busy ? '…' : printed ? 'Printed' : 'Print whole range'}</Text>
          </Pressable>
        </View>
      </View>
    </View>
  )
}

function makeStyles(theme) {
  return StyleSheet.create({
    root: { flex: 1, backgroundColor: theme.bg, paddingTop: pageTopPadding },
    bar: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingRight: 12,
      backgroundColor: theme.cardBg,
      borderBottomWidth: 1,
      borderColor: theme.border,
    },
    barTitle: { flex: 1 },
    btn: { borderRadius: 10, paddingVertical: 9, paddingHorizontal: 18 },
    ghost: { borderWidth: 1, borderColor: theme.borderStrong },
    iconBtn: { width: 52, height: 52, borderRadius: 14, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.cardBg, alignItems: 'center', justifyContent: 'center' },
    printBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 52, borderRadius: 14 },
    footer: { backgroundColor: theme.cardBg, borderTopWidth: 1, borderColor: theme.border, paddingHorizontal: 16, paddingTop: 10 },
    footRow: { flexDirection: 'row', gap: 10 },
    printBanner: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 10, backgroundColor: theme.chipBg, borderBottomWidth: 1, borderColor: theme.border },
    printBannerText: { fontSize: 14, color: theme.ink },
    ghostText: { fontSize: 13, fontWeight: '700', color: theme.ink },
    primary: { backgroundColor: theme.accent },
    primaryText: { fontSize: 15, fontWeight: '700', color: theme.accentInk },
    disabled: { opacity: 0.5 },
    web: { flex: 1, backgroundColor: '#fff' },
    loading: { textAlign: 'center', color: theme.inkSoft, paddingVertical: 60 },
  })
}
