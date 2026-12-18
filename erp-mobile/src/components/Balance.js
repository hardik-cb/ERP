import { useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Image, ScrollView, StyleSheet, Text, View } from 'react-native'
import Pressable from './Pressable'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { captureRef } from 'react-native-view-shot'
import * as Sharing from 'expo-sharing'
import PageHeader, { pageTopPadding } from './PageHeader'
import Icon from './Icon'
import { getParty } from '../db'
import { saveBalancePdf } from '../balance'
import { printBalance } from '../printer'
import { SHOP_NAME } from '../data'
import { DD_LOGO } from '../logo'
import { useTheme } from '../theme'
import Alert from '../alert'

const pad = (n) => String(n).padStart(2, '0')
const fmtDate = (ts) => {
  const d = new Date(ts)
  return `${pad(d.getDate())}-${pad(d.getMonth() + 1)}-${d.getFullYear()}`
}
const fmtTime = (ts) => {
  const d = new Date(ts)
  return `${pad(d.getHours() % 12 || 12)}:${pad(d.getMinutes())} ${d.getHours() >= 12 ? 'PM' : 'AM'}`
}
const num = (n) => Math.round(Math.abs(Number(n) || 0)).toLocaleString('en-IN')
const side = (n) => (n < 0 ? '(Jama)' : '(Naam)')

// A party's balance slip (cash and silver, as of now). The preview is a card
// drawn here; Share sends a picture of that card (PNG), Download saves the A4
// PDF (print dialog), Print sends it to the receipt printer.
export default function Balance({ partyId, onBack }) {
  const theme = useTheme()
  const styles = makeStyles(theme)
  const insets = useSafeAreaInsets()
  const cardRef = useRef(null)
  const [data, setData] = useState(null)
  const [busy, setBusy] = useState(false)
  const [printed, setPrinted] = useState(false)
  const [printStep, setPrintStep] = useState('') // '' | 'finding' | 'printing'

  useEffect(() => {
    getParty(partyId)
      .then((p) => setData({ partyName: p.name, cash: p.cash, metal: p.metal, ts: Date.now() }))
      .catch((e) => Alert.alert('Could not open party', String(e?.message || e)))
  }, [partyId])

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

  // The card as a PNG picture, shared to WhatsApp etc.
  const shareImage = () =>
    run(async () => {
      const uri = await captureRef(cardRef, { format: 'png', quality: 1, result: 'tmpfile' })
      if (!(await Sharing.isAvailableAsync())) throw new Error('Sharing is not available on this device')
      await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: `Balance ${data.partyName}` })
    }, 'Could not share')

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
      <ScrollView contentContainerStyle={styles.scroll}>
        {data ? (
          // collapsable={false}: keep this view in the native tree so it can be captured.
          <View ref={cardRef} collapsable={false} style={styles.sheet}>
            <View style={styles.title}>
              <Text style={styles.om}>{SHOP_NAME}</Text>
              <Image source={{ uri: DD_LOGO }} style={styles.logo} resizeMode="contain" accessibilityLabel="DD Jewellers" />
              <Text style={styles.heading}>BALANCE</Text>
            </View>
            <View style={[styles.box, styles.head]}>
              <View style={styles.headLeft}>
                <Text style={styles.text}>
                  <Text style={styles.bold}>A/C of : </Text>
                  {data.partyName}
                </Text>
              </View>
              <View style={styles.headRight}>
                <Text style={styles.text}>
                  <Text style={styles.bold}>Date : </Text>
                  {fmtDate(data.ts)}
                </Text>
                <Text style={styles.text}>
                  <Text style={styles.bold}>Time : </Text>
                  {fmtTime(data.ts)}
                </Text>
              </View>
            </View>
            <View style={[styles.box, styles.bals]}>
              {[
                ['Cash', `Rs. ${num(data.cash)}`, side(data.cash)],
                ['Silver', `${num(data.metal)} Gm`, side(data.metal)],
              ].map(([label, value, s], i) => (
                <View key={label} style={[styles.balRow, i > 0 && styles.balRowLine]}>
                  <Text style={[styles.text, styles.flex]}>{label}</Text>
                  <View style={styles.balValue}>
                    <Text style={[styles.text, styles.bold]}>{value}</Text>
                    <Text style={styles.small}>{s}</Text>
                  </View>
                </View>
              ))}
            </View>
          </View>
        ) : (
          <Text style={styles.loading}>Loading…</Text>
        )}
      </ScrollView>
      <View style={[styles.footer, { paddingBottom: 14 + insets.bottom }]}>
        <View style={styles.footRow}>
          <Pressable style={[styles.iconBtn, off && styles.disabled]} disabled={off} onPress={() => run(saveBalancePdf, 'Could not download')} hitSlop={6} accessibilityLabel="Download PDF">
            <Icon name="download" size={20} color={theme.ink} />
          </Pressable>
          <Pressable style={[styles.iconBtn, off && styles.disabled]} disabled={off} onPress={shareImage} hitSlop={6} accessibilityLabel="Share as picture">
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

// The card always prints black on white, whatever the app's theme.
const INK = '#111111'

function makeStyles(theme) {
  return StyleSheet.create({
    root: { flex: 1, backgroundColor: theme.bg, paddingTop: pageTopPadding },
    flex: { flex: 1 },
    scroll: { padding: 12 },
    printBanner: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 10, backgroundColor: theme.chipBg, borderBottomWidth: 1, borderColor: theme.border },
    printBannerText: { fontSize: 14, color: theme.ink },
    loading: { textAlign: 'center', color: theme.inkSoft, paddingVertical: 60 },
    sheet: { backgroundColor: '#FFFFFF', padding: 16, borderRadius: 4 },
    title: { alignItems: 'center', marginBottom: 12 },
    om: { fontSize: 13, color: INK, borderBottomWidth: 1, borderColor: INK, paddingHorizontal: 14, paddingBottom: 1 },
    logo: { width: '52%', aspectRatio: 600 / 340, marginTop: 2 },
    heading: { marginTop: 6, fontFamily: 'serif', fontWeight: '700', fontSize: 17, color: INK, textDecorationLine: 'underline' },
    box: { borderWidth: 2, borderColor: INK },
    head: { flexDirection: 'row' },
    headLeft: { flex: 1, padding: 8, borderRightWidth: 2, borderColor: INK },
    headRight: { width: '44%', padding: 8, gap: 4 },
    bals: { marginTop: 8 },
    balRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, paddingHorizontal: 12 },
    balRowLine: { borderTopWidth: 2, borderColor: INK },
    balValue: { alignItems: 'flex-end' },
    text: { fontSize: 14, color: INK },
    bold: { fontWeight: '700' },
    small: { fontSize: 11, color: INK },
    footer: { backgroundColor: theme.cardBg, borderTopWidth: 1, borderColor: theme.border, paddingHorizontal: 16, paddingTop: 10 },
    footRow: { flexDirection: 'row', gap: 10 },
    iconBtn: { width: 52, height: 52, borderRadius: 14, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.cardBg, alignItems: 'center', justifyContent: 'center' },
    printBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 52, borderRadius: 14, backgroundColor: theme.accent },
    primaryText: { fontSize: 15, fontWeight: '700', color: theme.accentInk },
    disabled: { opacity: 0.5 },
  })
}
