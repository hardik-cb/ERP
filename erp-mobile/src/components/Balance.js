import { useEffect, useMemo, useState } from 'react'
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from 'react-native'
import { WebView } from 'react-native-webview'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import PageHeader, { pageTopPadding } from './PageHeader'
import Icon from './Icon'
import { getParty } from '../db'
import { buildBalanceHtml, saveBalancePdf, shareBalancePdf } from '../balance'
import { printBalance } from '../printer'
import { useTheme } from '../theme'

// A party's balance slip (cash and silver, as of now): preview first, then
// Download (print dialog -> Save as PDF), Share (PDF) or Print (receipt printer).
// Same flow as the bill preview (Estimate.js).
export default function Balance({ partyId, onBack }) {
  const theme = useTheme()
  const styles = makeStyles(theme)
  const insets = useSafeAreaInsets()
  const [data, setData] = useState(null)
  const [busy, setBusy] = useState(false)
  const [printed, setPrinted] = useState(false)
  const [printStep, setPrintStep] = useState('') // '' | 'finding' | 'printing'

  useEffect(() => {
    getParty(partyId)
      .then((p) => setData({ partyName: p.name, cash: p.cash, metal: p.metal, ts: Date.now() }))
      .catch((e) => Alert.alert('Could not open party', String(e?.message || e)))
  }, [partyId])

  const html = useMemo(() => (data ? buildBalanceHtml(data, { preview: true }) : null), [data])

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

  const print = () =>
    run(async (d) => {
      try {
        await printBalance(d, setPrintStep)
      } finally {
        setPrintStep('')
      }
      setPrinted(true)
      setTimeout(() => setPrinted(false), 3000)
    }, 'Could not print')

  const off = !data || busy
  return (
    <View style={styles.root}>
      <PageHeader title="Balance" subtitle={data?.partyName} onBack={onBack} />
      {!!printStep && (
        <View style={styles.printBanner}>
          <ActivityIndicator size="small" color={theme.accent} />
          <Text style={styles.printBannerText}>{printStep === 'finding' ? 'Finding printer on this Wi-Fi…' : 'Printing…'}</Text>
        </View>
      )}
      {html ? <WebView originWhitelist={['*']} source={{ html }} style={styles.web} /> : <Text style={styles.loading}>Loading…</Text>}
      <View style={[styles.footer, { paddingBottom: 14 + insets.bottom }]}>
        <View style={styles.footRow}>
          <Pressable style={[styles.iconBtn, off && styles.disabled]} disabled={off} onPress={() => run(saveBalancePdf, 'Could not download')} hitSlop={6} accessibilityLabel="Download PDF">
            <Icon name="download" size={20} color={theme.ink} />
          </Pressable>
          <Pressable style={[styles.iconBtn, off && styles.disabled]} disabled={off} onPress={() => run(shareBalancePdf, 'Could not share')} hitSlop={6} accessibilityLabel="Share PDF">
            <Icon name="share" size={20} color={theme.ink} />
          </Pressable>
          <Pressable style={[styles.printBtn, off && styles.disabled]} disabled={off} onPress={print}>
            <Icon name="print" size={18} color={theme.accentInk} />
            <Text style={styles.primaryText}>{busy ? '…' : printed ? 'Printed' : 'Print receipt'}</Text>
          </Pressable>
        </View>
      </View>
    </View>
  )
}

function makeStyles(theme) {
  return StyleSheet.create({
    root: { flex: 1, backgroundColor: theme.bg, paddingTop: pageTopPadding },
    printBanner: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 10, backgroundColor: theme.chipBg, borderBottomWidth: 1, borderColor: theme.border },
    printBannerText: { fontSize: 14, color: theme.ink },
    web: { flex: 1, backgroundColor: '#fff' },
    loading: { textAlign: 'center', color: theme.inkSoft, paddingVertical: 60 },
    footer: { backgroundColor: theme.cardBg, borderTopWidth: 1, borderColor: theme.border, paddingHorizontal: 16, paddingTop: 10 },
    footRow: { flexDirection: 'row', gap: 10 },
    iconBtn: { width: 52, height: 52, borderRadius: 14, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.cardBg, alignItems: 'center', justifyContent: 'center' },
    printBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 52, borderRadius: 14, backgroundColor: theme.accent },
    primaryText: { fontSize: 15, fontWeight: '700', color: theme.accentInk },
    disabled: { opacity: 0.5 },
  })
}
