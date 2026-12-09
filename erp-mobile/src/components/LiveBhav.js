import { useEffect, useState } from 'react'
import { ScrollView, StyleSheet, Switch, Text, View } from 'react-native'
import Pressable from './Pressable'
import PageHeader, { pageTopPadding } from './PageHeader'
import { LIVE_WS_URL, subscribeLiveRates } from '../liveRates'
import { fonts, useTheme } from '../theme'
import { AppState } from 'react-native'
import {
  bhavLiveAvailable,
  isBhavLiveEnabled,
  liveUpdateAllowed,
  openLiveUpdateSettings,
  startBhavLive,
  stopBhavLive,
} from '../../modules/bhav-live'

// Temporary test page for the live bhav feed: shows everything the feed returns,
// which transport delivered it (WebSocket, or REST fallback), and lets you force
// the fallback to check it works. Same as the web LiveBhav page.
const STATUS = {
  connecting: { label: 'Connecting…', tone: 'inkSoft' },
  live: { label: 'Live · WebSocket', tone: 'live' },
  fallback: { label: 'REST fallback (every 5 s)', tone: 'naam' },
  offline: { label: 'Offline', tone: 'danger' },
}
const num = (v) => {
  const n = Number(String(v ?? '').replace(/,/g, ''))
  return Number.isFinite(n) && n > 0 ? n : null
}
const inr = (n) => (n == null ? '—' : Math.round(n).toLocaleString('en-IN'))
const product = (data, prefix) => data?.rates?.products?.find((x) => String(x.name).trim().toLowerCase().startsWith(prefix))

const clock = (ms) => (ms ? new Date(ms).toLocaleTimeString() : '—')
const cell = (v) => (v == null || v === '' ? '—' : String(v))

function Table({ styles, title, cols, rows }) {
  if (!rows?.length) return null
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>
        {title.toUpperCase()} ({rows.length})
      </Text>
      <ScrollView horizontal style={styles.tableWrap}>
        <View>
          <View style={[styles.tr, styles.thead]}>
            {cols.map((c) => (
              <Text key={c.key} style={[styles.th, { width: c.w || 80 }, c.first && styles.left]}>
                {c.label}
              </Text>
            ))}
          </View>
          {rows.map((r, i) => (
            <View key={r.id ?? r.symbol ?? i} style={styles.tr}>
              {cols.map((c) => {
                const n = Number(r[c.key])
                return (
                  <Text
                    key={c.key}
                    style={[
                      styles.td,
                      { width: c.w || 80 },
                      c.first && styles.left,
                      c.diff && n > 0 && styles.up,
                      c.diff && n < 0 && styles.down,
                    ]}
                    numberOfLines={1}
                  >
                    {cell(r[c.key])}
                  </Text>
                )
              })}
            </View>
          ))}
        </View>
      </ScrollView>
    </View>
  )
}

export default function LiveBhav({ onBack }) {
  const theme = useTheme()
  const styles = makeStyles(theme)
  const [data, setData] = useState(null)
  const [forceRest, setForceRest] = useState(false)
  const [showRaw, setShowRaw] = useState(false)
  // Background live bhav (permanent notification + home-screen widget).
  const [background, setBackground] = useState(() => isBhavLiveEnabled())
  // Lock-screen pill (Android 16+ Live Updates): re-checked when returning from Settings.
  const [pillAllowed, setPillAllowed] = useState(() => liveUpdateAllowed())
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => s === 'active' && setPillAllowed(liveUpdateAllowed()))
    return () => sub.remove()
  }, [])
  const toggleBackground = async (on) => {
    setBackground(on)
    if (on) await startBhavLive()
    else stopBhavLive()
  }

  useEffect(() => {
    setData(null)
    // Forcing REST points the stream at an address that refuses, so the client falls back.
    return subscribeLiveRates(setData, { wsUrl: forceRest ? 'wss://127.0.0.1:9/ws' : LIVE_WS_URL })
  }, [forceRest])

  const st = STATUS[data?.status || 'connecting']
  const silver = product(data, 'silver 99.99')
  const gold = product(data, 'gold 99.5')
  const diff = Number(silver?.diff)

  return (
    <View style={styles.root}>
      <PageHeader title="Live bhav" onBack={onBack} />
      <ScrollView contentContainerStyle={styles.body}>
        <View style={styles.hero}>
          <View style={styles.heroTop}>
            <Text style={styles.heroLabel}>Silver 99.99 · per kg</Text>
            <View style={styles.statusRow}>
              <View style={[styles.dot, { backgroundColor: theme[st.tone] }]} />
              <Text style={styles.heroLabel}>{data?.updatedAt ? new Date(data.updatedAt).toLocaleTimeString() : st.label}</Text>
            </View>
          </View>
          <Text style={styles.heroCaption}>SELL (ASK) — USED FOR BILLING</Text>
          <Text style={styles.heroRate}>Rs {inr(num(silver?.ask))}</Text>
          {Number.isFinite(diff) && diff !== 0 && (
            <Text style={[styles.heroDiff, { color: diff > 0 ? '#86EFAC' : '#FCA5A5' }]}>
              {diff > 0 ? '▲' : '▼'} {inr(Math.abs(diff))} today
            </Text>
          )}
          <View style={styles.heroGrid}>
            <View style={styles.flex1}>
              <Text style={styles.heroLabel}>Buy (bid)</Text>
              <Text style={styles.heroValue}>Rs {inr(num(silver?.bid))}</Text>
            </View>
            <View style={styles.flex1}>
              <Text style={styles.heroLabel}>Gold 99.50 · sell</Text>
              <Text style={styles.heroValue}>Rs {inr(num(gold?.ask))}</Text>
            </View>
          </View>
        </View>

        <View style={styles.status}>
          <View style={styles.statusRow}>
            <View style={[styles.dot, { backgroundColor: theme[st.tone] }]} />
            <Text style={styles.statusLabel}>{st.label}</Text>
          </View>
          <Text style={styles.meta}>
            Feed time {data?.updatedAt ? new Date(data.updatedAt).toLocaleTimeString() : '—'} · received {clock(data?.receivedAt)} ·{' '}
            {data?.messages || 0} updates
          </Text>
          {!!data?.error && <Text style={styles.error}>{data.error}</Text>}
          <View style={styles.statusRow}>
            <Switch value={forceRest} onValueChange={setForceRest} />
            <Text style={styles.meta}>Test REST fallback</Text>
          </View>
          {bhavLiveAvailable && (
            <View style={styles.statusRow}>
              <Switch value={background} onValueChange={toggleBackground} />
              <Text style={styles.meta}>Live bhav in background (notification + home-screen widget)</Text>
            </View>
          )}
          {bhavLiveAvailable && pillAllowed !== null && (
            <View style={styles.statusRow}>
              <Text style={[styles.meta, { flex: 1 }]}>
                Lock-screen pill (Live notification): {pillAllowed ? 'on' : 'off — turn it on in Settings'}
              </Text>
              {!pillAllowed && (
                <Pressable style={styles.rawBtn} onPress={openLiveUpdateSettings}>
                  <Text style={styles.rawBtnText}>Turn on</Text>
                </Pressable>
              )}
            </View>
          )}
        </View>

        {!data?.rates && !data?.coins && <Text style={styles.empty}>Waiting for data…</Text>}

        <Table
          styles={styles}
          title="Rates"
          rows={data?.rates?.products}
          cols={[
            { key: 'name', label: 'Name', w: 150, first: true },
            { key: 'buy', label: 'Buy' },
            { key: 'sell', label: 'Sell' },
            { key: 'bid', label: 'Bid' },
            { key: 'ask', label: 'Ask' },
            { key: 'high', label: 'High' },
            { key: 'low', label: 'Low' },
            { key: 'diff', label: 'Diff', diff: true },
            { key: 'time', label: 'Time', w: 100 },
          ]}
        />
        <Table
          styles={styles}
          title="Reference (market)"
          rows={data?.rates?.refProduct}
          cols={[
            { key: 'symbol', label: 'Symbol', w: 100, first: true },
            { key: 'Bid', label: 'Bid' },
            { key: 'Ask', label: 'Ask' },
            { key: 'LTP', label: 'LTP' },
            { key: 'High', label: 'High' },
            { key: 'Low', label: 'Low' },
            { key: 'Open', label: 'Open' },
            { key: 'Close', label: 'Close' },
            { key: 'Difference', label: 'Diff', diff: true },
            { key: 'Time', label: 'Time', w: 100 },
          ]}
        />
        <Table
          styles={styles}
          title="Coins"
          rows={data?.coins?.products}
          cols={[
            { key: 'name', label: 'Name', w: 230, first: true },
            { key: 'bid', label: 'Bid' },
            { key: 'ask', label: 'Ask' },
            { key: 'time', label: 'Time', w: 100 },
          ]}
        />

        <Pressable style={styles.rawBtn} onPress={() => setShowRaw((v) => !v)}>
          <Text style={styles.rawBtnText}>{showRaw ? 'Hide' : 'Show'} raw data (everything returned)</Text>
        </Pressable>
        {showRaw && (
          <ScrollView horizontal style={styles.raw}>
            <Text style={styles.rawText} selectable>
              {JSON.stringify({ rates: data?.rates, coins: data?.coins, other: data?.extra, lastMessage: data?.lastMessage }, null, 2)}
            </Text>
          </ScrollView>
        )}
      </ScrollView>
    </View>
  )
}

function makeStyles(theme) {
  return StyleSheet.create({
    root: { flex: 1, backgroundColor: theme.bg, paddingTop: pageTopPadding },
    body: { padding: 16, gap: 14, paddingBottom: 40 },
    flex1: { flex: 1 },
    hero: { backgroundColor: theme.hero, borderRadius: 20, padding: 18, gap: 4 },
    heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
    heroLabel: { fontSize: 12, color: theme.heroSoft },
    heroCaption: { fontSize: 11, color: theme.heroSoft, letterSpacing: 0.6 },
    heroRate: { fontFamily: fonts.displaySemi, fontSize: 40, color: theme.heroAccent },
    heroDiff: { fontSize: 14, fontWeight: '700' },
    heroGrid: { flexDirection: 'row', gap: 12, borderTopWidth: 1, borderColor: theme.heroTint, paddingTop: 12, marginTop: 10 },
    heroValue: { fontSize: 17, fontWeight: '700', color: theme.heroInk, marginTop: 2 },
    status: { gap: 8, padding: 14, borderRadius: 16, backgroundColor: theme.cardBg },
    statusRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    dot: { width: 10, height: 10, borderRadius: 5 },
    statusLabel: { fontSize: 15, fontWeight: '700', color: theme.ink },
    meta: { fontSize: 12, color: theme.inkSoft },
    error: { fontSize: 12, color: theme.danger },
    empty: { textAlign: 'center', color: theme.inkSoft, paddingVertical: 30 },
    section: { gap: 8 },
    sectionTitle: { fontSize: 12, fontWeight: '700', letterSpacing: 0.4, color: theme.inkSoft },
    tableWrap: { borderWidth: 1, borderColor: theme.border, borderRadius: 10 },
    tr: { flexDirection: 'row', borderBottomWidth: 1, borderColor: theme.border },
    thead: { backgroundColor: theme.cardBg },
    th: { paddingVertical: 8, paddingHorizontal: 8, fontSize: 11, fontWeight: '700', color: theme.inkSoft, textAlign: 'right' },
    td: { paddingVertical: 7, paddingHorizontal: 8, fontSize: 13, color: theme.ink, textAlign: 'right' },
    left: { textAlign: 'left' },
    up: { color: theme.live },
    down: { color: theme.danger },
    rawBtn: { alignSelf: 'flex-start', borderWidth: 1, borderColor: theme.borderStrong, borderRadius: 10, paddingVertical: 8, paddingHorizontal: 14 },
    rawBtnText: { fontSize: 13, fontWeight: '600', color: theme.ink },
    raw: { maxHeight: 420, borderWidth: 1, borderColor: theme.border, borderRadius: 10, padding: 10, backgroundColor: theme.cardBg },
    rawText: { fontSize: 11, color: theme.ink, fontFamily: 'monospace' },
  })
}
