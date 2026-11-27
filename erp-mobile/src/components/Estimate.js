import { useEffect, useMemo, useState } from 'react'
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from 'react-native'
import { WebView } from 'react-native-webview'
import PageHeader, { pageTopPadding } from './PageHeader'
import { getBill } from '../db'
import { buildEstimateHtml, savePdf, sharePdf } from '../estimate'
import { useTheme } from '../theme'
import Icon from './Icon'
import { printReceipt } from '../printer'

// Preview of the printed estimate, with Download (print dialog -> Save as PDF),
// Share (PDF to WhatsApp etc.) and Print (straight to the shop's receipt printer).
export default function Estimate({ billNo, onBack }) {
  const theme = useTheme()
  const styles = makeStyles(theme)
  const [bill, setBill] = useState(null)
  const [busy, setBusy] = useState(false)
  const [printed, setPrinted] = useState(false)
  const [printStep, setPrintStep] = useState('') // '' | 'finding' | 'printing'

  useEffect(() => {
    getBill(billNo)
      .then(setBill)
      .catch((e) => Alert.alert('Could not open bill', String(e?.message || e)))
  }, [billNo])

  const html = useMemo(() => (bill ? buildEstimateHtml(bill, { preview: true }) : null), [bill])

  const run = async (action, failTitle) => {
    setBusy(true)
    try {
      await action(bill)
    } catch (e) {
      Alert.alert(failTitle, String(e?.message || e))
    } finally {
      setBusy(false)
    }
  }

  const print = () =>
    run(async (b) => {
      try {
        await printReceipt(b, setPrintStep)
      } finally {
        setPrintStep('')
      }
      setPrinted(true)
      setTimeout(() => setPrinted(false), 3000)
    }, 'Could not print')

  const off = !bill || busy
  return (
    <View style={styles.root}>
      <View style={styles.bar}>
        <View style={styles.barTitle}>
          <PageHeader title={`Sale #${billNo}`} onBack={onBack} />
        </View>
        <Pressable style={[styles.iconBtn, off && styles.disabled]} disabled={off} onPress={() => run(savePdf, 'Could not download')} hitSlop={6}>
          <Icon name="download" size={20} color={theme.ink} />
        </Pressable>
        <Pressable style={[styles.iconBtn, off && styles.disabled]} disabled={off} onPress={() => run(sharePdf, 'Could not share')} hitSlop={6}>
          <Icon name="share" size={20} color={theme.ink} />
        </Pressable>
        <Pressable style={[styles.btn, styles.primary, styles.printBtn, off && styles.disabled]} disabled={off} onPress={print}>
          <Icon name="print" size={18} color={theme.accentInk} />
          <Text style={styles.primaryText}>{busy ? '…' : printed ? 'Printed' : 'Print'}</Text>
        </Pressable>
      </View>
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
    printBanner: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 10, backgroundColor: theme.chipBg, borderBottomWidth: 1, borderColor: theme.border },
    printBannerText: { fontSize: 14, color: theme.ink },
    iconBtn: { width: 40, height: 40, borderRadius: 10, borderWidth: 1, borderColor: theme.borderStrong, alignItems: 'center', justifyContent: 'center' },
    printBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14 },
    ghostText: { fontSize: 13, fontWeight: '700', color: theme.ink },
    primary: { backgroundColor: theme.accent },
    primaryText: { fontSize: 13, fontWeight: '700', color: theme.accentInk },
    disabled: { opacity: 0.5 },
    web: { flex: 1, backgroundColor: '#fff' },
    loading: { textAlign: 'center', color: theme.inkSoft, paddingVertical: 60 },
  })
}
