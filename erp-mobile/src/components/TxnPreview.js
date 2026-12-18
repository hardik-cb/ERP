import { useEffect, useMemo, useState } from 'react'
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native'
import Pressable from './Pressable'
import { WebView } from 'react-native-webview'
import PageHeader, { pageTopPadding } from './PageHeader'
import { getTransaction } from '../db'
import { buildTxnHtml, saveTxn, shareTxn } from '../statement'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useTheme } from '../theme'
import Icon from './Icon'
import { printTransaction } from '../printer'
import Alert from '../alert'

// Preview of a Transaction In/Out voucher before printing (asked 2026-12-18),
// like a sale's Estimate: Download, Share (PDF) and Print (the shop's receipt printer).
export default function TxnPreview({ txnId, onBack }) {
  const theme = useTheme()
  const styles = makeStyles(theme)
  const insets = useSafeAreaInsets()
  const [txn, setTxn] = useState(null)
  const [busy, setBusy] = useState(false)
  const [printed, setPrinted] = useState(false)
  const [printStep, setPrintStep] = useState('') // '' | 'finding' | 'printing'

  useEffect(() => {
    getTransaction(txnId)
      .then(setTxn)
      .catch((e) => Alert.alert('Could not open transaction', String(e?.message || e)))
  }, [txnId])

  const html = useMemo(() => (txn ? buildTxnHtml(txn, { preview: true }) : null), [txn])

  const run = async (action, failTitle) => {
    setBusy(true)
    try {
      await action(txn)
    } catch (e) {
      Alert.alert(failTitle, String(e?.message || e))
    } finally {
      setBusy(false)
    }
  }

  const print = () =>
    run(async (t) => {
      try {
        await printTransaction(t, setPrintStep)
      } finally {
        setPrintStep('')
      }
      setPrinted(true)
      setTimeout(() => setPrinted(false), 3000)
    }, 'Could not print')

  const off = !txn || busy
  const title = txn ? `${txn.kind === 'txn_in' ? 'Transaction In' : 'Transaction Out'}${txn.txnNo ? ` #${txn.txnNo}` : ''}` : 'Transaction'
  return (
    <View style={styles.root}>
      <PageHeader title={title} onBack={onBack} />
      {!!printStep && (
        <View style={styles.printBanner}>
          <ActivityIndicator size="small" color={theme.accent} />
          <Text style={styles.printBannerText}>
            {printStep === 'finding' ? 'Finding printer on this Wi-Fi…' : 'Printing…'}
          </Text>
        </View>
      )}
      {html ? (
        <WebView originWhitelist={['*']} source={{ html }} style={styles.web} />
      ) : (
        <Text style={styles.loading}>Loading…</Text>
      )}
      <View style={[styles.footer, { paddingBottom: 14 + insets.bottom }]}>
        <View style={styles.footRow}>
          <Pressable style={[styles.iconBtn, off && styles.disabled]} disabled={off} onPress={() => run(saveTxn, 'Could not download')} hitSlop={6}>
            <Icon name="download" size={20} color={theme.ink} />
          </Pressable>
          <Pressable style={[styles.iconBtn, off && styles.disabled]} disabled={off} onPress={() => run(shareTxn, 'Could not share')} hitSlop={6}>
            <Icon name="share" size={20} color={theme.ink} />
          </Pressable>
          <Pressable style={[styles.btn, styles.primary, styles.printBtn, off && styles.disabled]} disabled={off} onPress={print}>
            <Icon name="print" size={18} color={theme.accentInk} />
            <Text style={styles.primaryText}>{busy ? '…' : printed ? 'Printed' : PRINT_LABEL}</Text>
          </Pressable>
        </View>
      </View>
    </View>
  )
}

const PRINT_LABEL = 'Print receipt'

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
    printBanner: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 10, backgroundColor: theme.chipBg, borderBottomWidth: 1, borderColor: theme.border },
    printBannerText: { fontSize: 14, color: theme.ink },
    iconBtn: { width: 52, height: 52, borderRadius: 14, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.cardBg, alignItems: 'center', justifyContent: 'center' },
    printBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 52, borderRadius: 14 },
    footer: { backgroundColor: theme.cardBg, borderTopWidth: 1, borderColor: theme.border, paddingHorizontal: 16, paddingTop: 10 },
    footRow: { flexDirection: 'row', gap: 10 },
    ghostText: { fontSize: 13, fontWeight: '700', color: theme.ink },
    primary: { backgroundColor: theme.accent },
    primaryText: { fontSize: 15, fontWeight: '700', color: theme.accentInk },
    disabled: { opacity: 0.5 },
    web: { flex: 1, backgroundColor: '#fff' },
    loading: { textAlign: 'center', color: theme.inkSoft, paddingVertical: 60 },
  })
}
