import { useEffect, useState } from 'react'
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native'
import Pressable, { setHapticsOn, tapHaptic } from './Pressable'
import PageHeader, { pageTopPadding } from './PageHeader'
import Icon from './Icon'
import {
  appUpdateAvailable,
  backupNow,
  cloudConfigured,
  downloadAndInstall,
  getBackupState,
  listAppVersions,
  listBackups,
  restoreBackup,
} from '../backup'
import { getAppInfo } from '../../modules/app-updater'
import { applyThemeMode, fonts, THEME_MODES, useTheme } from '../theme'
import { getSetting, setSetting } from '../db'
import Alert from '../alert'

// How long ago, e.g. "2 days 3 h ago", "4 h 10 min ago", "12 min ago".
const when = (ts) => {
  if (!ts) return '—'
  const min = Math.max(0, Math.floor((Date.now() - ts) / 60000))
  const d = Math.floor(min / 1440)
  const h = Math.floor((min % 1440) / 60)
  const m = min % 60
  if (d) return `${d} day${d === 1 ? '' : 's'}${h ? ` ${h} h` : ''} ago`
  if (h) return `${h} h${m ? ` ${m} min` : ''} ago`
  return m ? `${m} min ago` : 'just now'
}
const size = (n) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round((n || 0) / 1024))} KB`)
const fileLabel = (name) => name.split('/').pop()
const msg = (e) => String(e?.message || e)

// Settings: cloud backup (daily automatic + Back up now), restore from one of
// the last 7 daily backups, and app update from the cloud's app/ folder.
// onRestored() is called after a restore so the app reloads its screens.
// The first page lists the sections (App update, Backup & restore, Appearance);
// tapping one opens it as its own page (App.js screen { settings, section }).
export default function Settings({ section, onOpen, onBack, onRestored }) {
  const theme = useTheme()
  const styles = makeStyles(theme)
  const [state, setState] = useState(getBackupState())
  // Appearance: 'system' | 'light' | 'dark' (saved as setting 'theme').
  const [themeMode, setThemeMode] = useState('system')
  useEffect(() => {
    getSetting('theme', 'system').then(setThemeMode).catch(() => {})
  }, [])
  // Vibration on button presses (setting 'haptics': '1' on, '0' off).
  const [haptics, setHaptics] = useState(true)
  useEffect(() => {
    getSetting('haptics', '1').then((v) => setHaptics(v !== '0')).catch(() => {})
  }, [])
  const pickHaptics = (on) => {
    setHaptics(on)
    setHapticsOn(on)
    if (on) tapHaptic()
    setSetting('haptics', on ? '1' : '0').catch((e) => Alert.alert('Could not save', msg(e)))
  }
  const pickTheme = (mode) => {
    setThemeMode(mode)
    applyThemeMode(mode)
    setSetting('theme', mode).catch((e) => Alert.alert('Could not save', msg(e)))
  }
  const [busy, setBusy] = useState(null) // 'backup' | 'restore:<name>' | 'install:<name>'
  const [backups, setBackups] = useState(null) // null = not loaded
  const [backupsError, setBackupsError] = useState('')
  const [apps, setApps] = useState(null)
  const [appsError, setAppsError] = useState('')
  const [progress, setProgress] = useState(null) // 0..1 while downloading an update
  const info = getAppInfo()

  const loadBackups = () => {
    setBackupsError('')
    return listBackups()
      .then(setBackups)
      .catch((e) => setBackupsError(msg(e)))
  }
  useEffect(() => {
    if (cloudConfigured) loadBackups()
  }, [])

  const doBackup = async () => {
    setBusy('backup')
    try {
      await backupNow()
      Alert.alert('Backup done', 'Today’s backup is saved in the cloud.')
      loadBackups()
    } catch (e) {
      Alert.alert('Backup failed', msg(e))
    } finally {
      setState(getBackupState())
      setBusy(null)
    }
  }

  const doRestore = (b) =>
    Alert.alert(
      'Restore this backup?',
      `Backup of ${fileLabel(b.name).replace(/^erp-|\.db$/g, '')} (saved ${when(b.uploadedAt)}).\n\nWarning: ALL data on this tablet (parties, bills, ledger, notes) will be replaced by this backup. Anything entered after it was saved will be lost. A copy of the current data is kept on the tablet first.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Restore',
          style: 'destructive',
          onPress: async () => {
            setBusy(`restore:${b.name}`)
            try {
              await restoreBackup(b.name)
              Alert.alert('Restored', 'The data from the backup is now on this tablet.', [{ text: 'OK', onPress: onRestored }])
            } catch (e) {
              Alert.alert('Restore failed', `${msg(e)}\n\nNothing was changed.`)
            } finally {
              setBusy(null)
            }
          },
        },
      ]
    )

  const loadApps = () => {
    setAppsError('')
    setApps(undefined) // loading
    listAppVersions()
      .then(setApps)
      .catch((e) => {
        setApps(null)
        setAppsError(msg(e))
      })
  }

  const doInstall = (a) =>
    Alert.alert('Install this version?', `${fileLabel(a.name)}\nUploaded ${when(a.uploadedAt)} · ${size(a.size)}\n\nIt is downloaded and the Android installer opens. Your data stays.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Download & install',
        onPress: async () => {
          setBusy(`install:${a.name}`)
          setProgress(0)
          try {
            const r = await downloadAndInstall(a.name, (p) => p.totalBytes && setProgress(p.bytesWritten / p.totalBytes))
            if (r === 'permission') Alert.alert('Allow installs', 'Turn on “Allow from this source” for DD Jewellers, come back and tap the version again.')
          } catch (e) {
            Alert.alert('Update failed', msg(e))
          } finally {
            setBusy(null)
            setProgress(null)
          }
        },
      },
    ])

  const SECTIONS = [
    { id: 'update', title: 'App update', icon: 'bolt', sub: info ? `Version ${info.versionName} · updated ${when(info.lastUpdateTime)}` : 'Install a newer version' },
    { id: 'backup', title: 'Backup & restore', icon: 'cloud', sub: `Last backup ${when(state.lastAt)}` },
    { id: 'appearance', title: 'Appearance', icon: 'settings', sub: `${themeMode === 'system' ? 'System' : themeMode === 'light' ? 'Light' : 'Dark'} · vibration ${haptics ? 'on' : 'off'}` },
  ]
  const current = SECTIONS.find((x) => x.id === section)

  return (
    <View style={styles.root}>
      <PageHeader title={current ? current.title : 'Settings'} subtitle={current ? 'Settings' : undefined} onBack={onBack} />
      <ScrollView contentContainerStyle={styles.body}>
        {!cloudConfigured && section !== 'appearance' && <Text style={styles.error}>Cloud keys are missing in this build (erp-mobile/.env), so backup and update are off.</Text>}

        {!section &&
          SECTIONS.map((sec) => (
            <Pressable key={sec.id} style={styles.navRow} onPress={() => onOpen(sec.id)} accessibilityRole="button">
              <Icon name={sec.icon} size={22} color={theme.ink} strokeWidth={2} />
              <View style={{ flex: 1 }}>
                <Text style={styles.navTitle}>{sec.title}</Text>
                <Text style={styles.rowSub}>{sec.sub}</Text>
              </View>
              <Icon name="chevronRight" size={20} color={theme.inkSoft} strokeWidth={2} />
            </Pressable>
          ))}

        {section === 'update' && (
        <View style={styles.card}>
          <View style={styles.cardHead}>
            <Icon name="bolt" size={20} color={theme.ink} strokeWidth={2} />
            <Text style={styles.cardTitle}>App update</Text>
          </View>
          {info && (
            <Text style={styles.line}>
              Installed: version {info.versionName} · updated {when(info.lastUpdateTime)}
            </Text>
          )}
          {!appUpdateAvailable && <Text style={styles.error}>Updating needs the Android app build.</Text>}
          <Pressable style={[styles.primaryBtn, (busy || !cloudConfigured) && styles.disabled]} disabled={!!busy || !cloudConfigured} onPress={loadApps}>
            {apps === undefined ? <ActivityIndicator color={theme.accentInk} /> : <Text style={styles.primaryText}>CHECK FOR UPDATES</Text>}
          </Pressable>
          {!!appsError && <Text style={styles.error}>{appsError}</Text>}
          {apps?.length === 0 && <Text style={styles.empty}>No app versions in the cloud (app/ folder).</Text>}
          {apps?.map((a, i) => (
            <Pressable key={a.name} style={[styles.row, busy && styles.disabled]} disabled={!!busy || !appUpdateAvailable} onPress={() => doInstall(a)}>
              <View style={{ flex: 1 }}>
                <Text style={styles.rowTitle}>
                  {fileLabel(a.name)}
                  {i === 0 ? '  (newest)' : ''}
                </Text>
                <Text style={styles.rowSub}>
                  Uploaded {when(a.uploadedAt)} · {size(a.size)}
                </Text>
              </View>
              {busy === `install:${a.name}` ? (
                <Text style={styles.rowAction}>{progress != null ? `${Math.round(progress * 100)}%` : '…'}</Text>
              ) : (
                <Text style={styles.rowAction}>Install</Text>
              )}
            </Pressable>
          ))}
        </View>
        )}

        {section === 'backup' && (
          <>
        <View style={styles.card}>
          <View style={styles.cardHead}>
            <Icon name="cloud" size={20} color={theme.ink} strokeWidth={2} />
            <Text style={styles.cardTitle}>Backup</Text>
          </View>
          <Text style={styles.line}>Automatic: once a day when the app is open. The last 7 days are kept; older backups are deleted.</Text>
          <Text style={styles.line}>
            Last backup: <Text style={styles.strong}>{when(state.lastAt)}</Text>
            {state.lastSize ? ` · ${size(state.lastSize)}` : ''}
          </Text>
          {!!state.lastError && (state.lastErrorAt || 0) > (state.lastAt || 0) && <Text style={styles.error}>Last try failed: {state.lastError}</Text>}
          <Pressable style={[styles.primaryBtn, (busy || !cloudConfigured) && styles.disabled]} disabled={!!busy || !cloudConfigured} onPress={doBackup}>
            {busy === 'backup' ? <ActivityIndicator color={theme.accentInk} /> : <Text style={styles.primaryText}>BACK UP NOW</Text>}
          </Pressable>
        </View>

        <View style={styles.card}>
          <View style={styles.cardHead}>
            <Icon name="download" size={20} color={theme.ink} strokeWidth={2} />
            <Text style={styles.cardTitle}>Restore from a backup</Text>
            <Pressable style={styles.smallBtn} onPress={loadBackups} disabled={!cloudConfigured || !!busy}>
              <Text style={styles.smallText}>Refresh</Text>
            </Pressable>
          </View>
          {!!backupsError && <Text style={styles.error}>{backupsError}</Text>}
          {backups === null && !backupsError && cloudConfigured && <Text style={styles.empty}>Loading…</Text>}
          {backups?.length === 0 && <Text style={styles.empty}>No backups in the cloud yet.</Text>}
          {backups?.map((b) => (
            <Pressable key={b.name} style={[styles.row, busy && styles.disabled]} disabled={!!busy} onPress={() => doRestore(b)}>
              <View style={{ flex: 1 }}>
                <Text style={styles.rowTitle}>{fileLabel(b.name)}</Text>
                <Text style={styles.rowSub}>
                  Saved {when(b.uploadedAt)} · {size(b.size)}
                </Text>
              </View>
              {busy === `restore:${b.name}` ? <ActivityIndicator color={theme.accent} /> : <Text style={styles.rowAction}>Restore</Text>}
            </Pressable>
          ))}
        </View>
          </>
        )}

        {section === 'appearance' && (
        <View style={styles.card}>
          <View style={styles.cardHead}>
            <Icon name="settings" size={20} color={theme.ink} strokeWidth={2} />
            <Text style={styles.cardTitle}>Appearance</Text>
          </View>
          <View style={styles.segment} accessibilityRole="radiogroup">
            {THEME_MODES.map((m) => (
              <Pressable
                key={m}
                style={[styles.segBtn, themeMode === m && styles.segOn]}
                onPress={() => pickTheme(m)}
                accessibilityRole="radio"
                accessibilityState={{ checked: themeMode === m }}
              >
                <Text style={[styles.segText, themeMode === m && styles.segTextOn]}>{m === 'system' ? 'System' : m === 'light' ? 'Light' : 'Dark'}</Text>
              </Pressable>
            ))}
          </View>
          <Text style={styles.line}>System follows the tablet's own light / dark setting.</Text>
          <Text style={[styles.cardTitle, { marginTop: 8 }]}>Vibration</Text>
          <View style={styles.segment} accessibilityRole="radiogroup">
            {[true, false].map((on) => (
              <Pressable
                key={String(on)}
                style={[styles.segBtn, haptics === on && styles.segOn]}
                onPress={() => pickHaptics(on)}
                accessibilityRole="radio"
                accessibilityState={{ checked: haptics === on }}
              >
                <Text style={[styles.segText, haptics === on && styles.segTextOn]}>{on ? 'On' : 'Off'}</Text>
              </Pressable>
            ))}
          </View>
          <Text style={styles.line}>A light vibration on every button press.</Text>
        </View>
        )}

      </ScrollView>
    </View>
  )
}

function makeStyles(theme) {
  return StyleSheet.create({
    root: { flex: 1, backgroundColor: theme.bg, paddingTop: pageTopPadding },
    body: { padding: 16, gap: 14, paddingBottom: 40 },
    segment: { flexDirection: 'row', backgroundColor: theme.border, borderRadius: 12, padding: 3 },
    segBtn: { flex: 1, minHeight: 42, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
    segOn: { backgroundColor: theme.cardBg, elevation: 1 },
    segText: { fontSize: 14, color: theme.inkSoft, fontWeight: '600' },
    segTextOn: { color: theme.ink, fontWeight: '700' },
    card: { backgroundColor: theme.cardBg, borderWidth: 1, borderColor: theme.border, borderRadius: 12, padding: 14, gap: 10 },
    cardHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    cardTitle: { flex: 1, fontFamily: fonts.display, fontSize: 18, color: theme.ink },
    line: { fontSize: 14, color: theme.inkSoft },
    strong: { color: theme.ink, fontWeight: '700' },
    primaryBtn: { backgroundColor: theme.accent, borderRadius: 12, paddingVertical: 13, alignItems: 'center', minHeight: 46, justifyContent: 'center' },
    primaryText: { fontSize: 13, fontWeight: '700', letterSpacing: 0.5, color: theme.accentInk },
    smallBtn: { borderWidth: 1, borderColor: theme.borderStrong, borderRadius: 10, paddingVertical: 5, paddingHorizontal: 12 },
    smallText: { fontSize: 13, fontWeight: '700', color: theme.ink },
    navRow: { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: theme.cardBg, borderRadius: 12, paddingHorizontal: 16, paddingVertical: 16, borderWidth: 1, borderColor: theme.border },
    navTitle: { fontFamily: fonts.semi, fontSize: 17, color: theme.ink },
    row: { flexDirection: 'row', alignItems: 'center', gap: 10, borderTopWidth: 1, borderColor: theme.border, paddingTop: 10 },
    rowTitle: { fontSize: 15, color: theme.ink, fontWeight: '600' },
    rowSub: { fontSize: 12, color: theme.inkSoft, marginTop: 2 },
    rowAction: { fontSize: 14, fontWeight: '700', color: theme.accent },
    error: { fontSize: 13, color: theme.danger },
    empty: { color: theme.inkSoft, paddingVertical: 6 },
    disabled: { opacity: 0.5 },
  })
}
