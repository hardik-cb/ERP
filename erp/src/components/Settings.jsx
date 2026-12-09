import { useEffect, useState } from 'react'
import { appDownloadUrl, backupNow, getBackupStatus, listAppVersions, listBackups, restoreBackup } from '../api'
import { askConfirm } from './ConfirmHost'
import PageHeader from './PageHeader'
import { getThemeMode, setThemeMode, THEME_MODES } from '../themeMode'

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

// Settings: cloud backup (daily automatic + Back up now), restore from one of
// the last 7 daily backups, and the app/ versions (download only on the web;
// the tablet installs them). onRestored() reloads the screens after a restore.
// The first page lists the sections (App update, Backup & restore, Appearance);
// clicking one opens it as its own page (App.jsx screen { settings, section }).
export default function Settings({ section, onOpen, onBack, onRestored }) {
  // Appearance: 'system' | 'light' | 'dark' (this browser).
  const [themeMode, setMode] = useState(getThemeMode)
  const pickTheme = (mode) => {
    setMode(mode)
    setThemeMode(mode)
  }
  const [status, setStatus] = useState(null)
  const [busy, setBusy] = useState(null) // 'backup' | 'restore:<name>'
  const [message, setMessage] = useState(null) // { ok, text }
  const [backups, setBackups] = useState(null)
  const [backupsError, setBackupsError] = useState('')
  const [apps, setApps] = useState(null) // null | undefined (loading) | list
  const [appsError, setAppsError] = useState('')

  const loadBackups = () => {
    setBackupsError('')
    return listBackups()
      .then(setBackups)
      .catch((e) => setBackupsError(e.message))
  }
  useEffect(() => {
    getBackupStatus()
      .then((s) => {
        setStatus(s)
        if (s.configured) loadBackups()
      })
      .catch((e) => setMessage({ ok: false, text: e.message }))
  }, [])
  const configured = Boolean(status?.configured)

  const doBackup = async () => {
    setBusy('backup')
    setMessage(null)
    try {
      setStatus(await backupNow())
      setMessage({ ok: true, text: 'Backup done: today’s backup is saved in the cloud.' })
      loadBackups()
    } catch (e) {
      setMessage({ ok: false, text: `Backup failed: ${e.message}` })
      getBackupStatus().then(setStatus).catch(() => {})
    } finally {
      setBusy(null)
    }
  }

  const doRestore = async (b) => {
    const ok = await askConfirm({
      title: 'Restore this backup?',
      message: `Backup ${fileLabel(b.name)} (saved ${when(b.uploadedAt)}).\n\nWarning: ALL data in this app (parties, bills, ledger, notes) will be replaced by this backup. Anything entered after it was saved will be lost. A copy of the current data is kept first (data/pre-restore-….db).`,
      confirmLabel: 'Restore',
    })
    if (!ok) return
    setBusy(`restore:${b.name}`)
    setMessage(null)
    try {
      await restoreBackup(b.name)
      setMessage({ ok: true, text: 'Restored. The data from the backup is now in the app.' })
      onRestored?.()
    } catch (e) {
      setMessage({ ok: false, text: `Restore failed: ${e.message}. Nothing was changed.` })
    } finally {
      setBusy(null)
    }
  }

  const loadApps = () => {
    setAppsError('')
    setApps(undefined)
    listAppVersions()
      .then(setApps)
      .catch((e) => {
        setApps(null)
        setAppsError(e.message)
      })
  }

  // Vibration on button clicks (localStorage 'erp-haptics', read by main.jsx).
  const [haptics, setHaptics] = useState(() => localStorage.getItem('erp-haptics') !== '0')
  const pickHaptics = (on) => {
    setHaptics(on)
    localStorage.setItem('erp-haptics', on ? '1' : '0')
  }
  const SECTIONS = [
    { id: 'update', title: 'App update', sub: 'Android app versions in the cloud' },
    { id: 'backup', title: 'Backup & restore', sub: `Last backup ${when(status?.lastAt)}` },
    { id: 'appearance', title: 'Appearance', sub: `${themeMode === 'system' ? 'System' : themeMode === 'light' ? 'Light' : 'Dark'} · vibration ${haptics ? 'on' : 'off'}` },
  ]
  const current = SECTIONS.find((x) => x.id === section)

  return (
    <div className="page">
      <PageHeader title={current ? current.title : 'Settings'} subtitle={current ? 'Settings' : undefined} onBack={onBack} />
      <div className="page-body settings">
        {status && !configured && <p className="form-error">Cloud keys are missing (B2_* in the project .env), so backup and update are off.</p>}
        {message && <p className={`status-line ${message.ok ? '' : 'status-bad'}`}>{message.text}</p>}

        {!section &&
          SECTIONS.map((sec) => (
            <button type="button" key={sec.id} className="settings-row settings-nav" onClick={() => onOpen(sec.id)}>
              <span className="settings-row-main">
                <span className="settings-row-title">{sec.title}</span>
                <span className="settings-row-sub">{sec.sub}</span>
              </span>
              <span className="settings-row-action" aria-hidden="true">›</span>
            </button>
          ))}

        {section === 'update' && (
        <section className="card settings-card">
          <h2>App update</h2>
          <p className="settings-line">Android app versions in the cloud (app/ folder). The tablet installs them from its own Settings; here they can be downloaded.</p>
          <button type="button" className="btn btn-dark btn-lg" onClick={loadApps} disabled={!configured || apps === undefined}>
            {apps === undefined ? 'Checking…' : 'Check for updates'}
          </button>
          {appsError && <p className="form-error">{appsError}</p>}
          {apps?.length === 0 && <p className="empty">No app versions in the cloud yet.</p>}
          {apps?.map((a, i) => (
            <a key={a.name} className="settings-row" href={appDownloadUrl(a.name)} download>
              <span className="settings-row-main">
                <span className="settings-row-title">
                  {fileLabel(a.name)}
                  {i === 0 ? ' (newest)' : ''}
                </span>
                <span className="settings-row-sub">
                  Uploaded {when(a.uploadedAt)} · {size(a.size)}
                </span>
              </span>
              <span className="settings-row-action">Download</span>
            </a>
          ))}
        </section>
        )}

        {section === 'backup' && (
          <>
        <section className="card settings-card">
          <h2>Backup</h2>
          <p className="settings-line">Automatic: once a day while the app server runs. The last 7 days are kept; older backups are deleted.</p>
          <p className="settings-line">
            Last backup: <strong>{when(status?.lastAt)}</strong>
            {status?.lastSize ? ` · ${size(status.lastSize)}` : ''}
          </p>
          {status?.lastError && (status.lastErrorAt || 0) > (status.lastAt || 0) && <p className="form-error">Last try failed: {status.lastError}</p>}
          <button type="button" className="btn btn-dark btn-lg" onClick={doBackup} disabled={!!busy || !configured}>
            {busy === 'backup' ? 'Backing up…' : 'Back up now'}
          </button>
        </section>

        <section className="card settings-card">
          <div className="settings-head">
            <h2>Restore from a backup</h2>
            <button type="button" className="btn btn-ghost btn-pill" onClick={loadBackups} disabled={!configured || !!busy}>
              Refresh
            </button>
          </div>
          {backupsError && <p className="form-error">{backupsError}</p>}
          {backups === null && !backupsError && configured && <p className="empty">Loading…</p>}
          {backups?.length === 0 && <p className="empty">No backups in the cloud yet.</p>}
          {backups?.map((b) => (
            <button type="button" key={b.name} className="settings-row" onClick={() => doRestore(b)} disabled={!!busy}>
              <span className="settings-row-main">
                <span className="settings-row-title">{fileLabel(b.name)}</span>
                <span className="settings-row-sub">
                  Saved {when(b.uploadedAt)} · {size(b.size)}
                </span>
              </span>
              <span className="settings-row-action">{busy === `restore:${b.name}` ? 'Restoring…' : 'Restore'}</span>
            </button>
          ))}
        </section>
          </>
        )}

        {section === 'appearance' && (
        <section className="card settings-card">
          <h2>Appearance</h2>
          <div className="segmented segmented-3" role="radiogroup" aria-label="Theme">
            {THEME_MODES.map((m) => (
              <button type="button" key={m} role="radio" aria-checked={themeMode === m} className={themeMode === m ? 'seg-on' : ''} onClick={() => pickTheme(m)}>
                {m === 'system' ? 'System' : m === 'light' ? 'Light' : 'Dark'}
              </button>
            ))}
          </div>
          <p className="muted">System follows this computer's own light / dark setting.</p>
          <h2>Vibration</h2>
          <div className="segmented" role="radiogroup" aria-label="Vibration">
            {[true, false].map((on) => (
              <button type="button" key={String(on)} role="radio" aria-checked={haptics === on} className={haptics === on ? 'seg-on' : ''} onClick={() => pickHaptics(on)}>
                {on ? 'On' : 'Off'}
              </button>
            ))}
          </div>
          <p className="muted">A light vibration on every button click (phones / tablets whose browser supports it).</p>
        </section>
        )}

      </div>
    </div>
  )
}
