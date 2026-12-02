import { backupDatabaseAsync, deserializeDatabaseAsync } from 'expo-sqlite'
import { File, Paths, UploadTask, UploadType } from 'expo-file-system'
import { createB2, b2Configured, dayKey } from './b2'
import { getDb, rerunMigrations } from './db'
import { appUpdaterAvailable, canInstallApps, installApk, openInstallPermission } from '../modules/app-updater'

// Cloud backup / restore of the shop database and in-app updates (Backblaze B2).
// Keys come from erp-mobile/.env (EXPO_PUBLIC_B2_*), baked into the build.
const cfg = {
  keyId: process.env.EXPO_PUBLIC_B2_KEY_ID,
  appKey: process.env.EXPO_PUBLIC_B2_APP_KEY,
  bucket: process.env.EXPO_PUBLIC_B2_BUCKET,
  bucketId: process.env.EXPO_PUBLIC_B2_BUCKET_ID,
}
export const cloudConfigured = b2Configured(cfg)
const b2 = createB2(cfg)
const DEVICE = 'tablet'
const REQUIRED_TABLES = ['party', 'item', 'bill', 'bill_item', 'ledger']

// Last backup attempt, kept in a file (not in the database, so a restore does not change it).
const stateFile = () => new File(Paths.document, 'cloud-backup.json')
export function getBackupState() {
  try {
    const f = stateFile()
    return f.exists ? JSON.parse(f.textSync()) : {}
  } catch {
    return {}
  }
}
function setBackupState(patch) {
  const next = { ...getBackupState(), ...patch }
  try {
    const f = stateFile()
    if (!f.exists) f.create()
    f.write(JSON.stringify(next))
  } catch {}
  return next
}

// expo-file-system upload of a file (B2 needs the raw bytes as the body).
function postFile(file) {
  return async (url, headers) => {
    const task = new UploadTask(file, url, { httpMethod: 'POST', uploadType: UploadType.BINARY_CONTENT, headers })
    try {
      return await task.uploadAsync()
    } finally {
      task.release()
    }
  }
}

let running = null
// Uploads today's backup (replaces an earlier one from today), then deletes
// backups older than the newest 7 days. One at a time.
export function backupNow() {
  if (!running) {
    running = (async () => {
      const db = await getDb()
      const bytes = await db.serializeAsync()
      const file = new File(Paths.cache, 'erp-backup-upload.db')
      if (file.exists) file.delete()
      file.create()
      file.write(bytes)
      try {
        const uploaded = await b2.backup(DEVICE, bytes, { post: postFile(file) })
        setBackupState({ lastAt: Date.now(), lastDay: dayKey(), lastSize: bytes.length, lastError: null })
        return uploaded
      } catch (e) {
        setBackupState({ lastError: String(e?.message || e), lastErrorAt: Date.now() })
        throw e
      } finally {
        try {
          file.delete()
        } catch {}
      }
    })().finally(() => {
      running = null
    })
  }
  return running
}

// Daily automatic backup: runs if today has no backup yet. Silent on failure
// (the error shows in Settings; it is tried again on the next check).
export async function dailyBackupIfDue() {
  if (!cloudConfigured) return
  const s = getBackupState()
  if (s.lastDay === dayKey()) return
  if (s.lastErrorAt && Date.now() - s.lastErrorAt < 15 * 60 * 1000) return
  try {
    await backupNow()
  } catch {}
}

export const listBackups = () => b2.listBackups(DEVICE)

// Downloads a cloud file into the cache folder; returns the File.
async function download(name, target, onProgress) {
  const { url, headers } = await b2.downloadRequest(name)
  const dest = new File(Paths.cache, target)
  if (dest.exists) dest.delete()
  return File.downloadFileAsync(url, dest, { headers, idempotent: true, onProgress })
}

// Replaces ALL data on this tablet with a backup. The backup is checked first
// (opens, passes integrity_check, has the shop tables); the current data is
// saved on the tablet (Documents/pre-restore-*.db, newest 3 kept) before it is overwritten.
export async function restoreBackup(name) {
  const file = await download(name, 'erp-restore.db')
  let restored
  try {
    restored = await deserializeDatabaseAsync(await file.bytes())
    const check = await restored.getFirstAsync('PRAGMA integrity_check')
    if (Object.values(check || {})[0] !== 'ok') throw new Error('The backup file is damaged')
    const tables = (await restored.getAllAsync("SELECT name FROM sqlite_master WHERE type = 'table'")).map((t) => t.name)
    const missing = REQUIRED_TABLES.filter((t) => !tables.includes(t))
    if (missing.length) throw new Error(`Not a shop backup (missing ${missing.join(', ')})`)

    const db = await getDb()
    const safety = new File(Paths.document, `pre-restore-${Date.now()}.db`)
    safety.create()
    safety.write(await db.serializeAsync())
    const old = Paths.document.list().filter((f) => f instanceof File && /^pre-restore-\d+\.db$/.test(f.name))
    old.sort((a, b) => b.name.localeCompare(a.name))
    for (const f of old.slice(3)) f.delete()

    await backupDatabaseAsync({ sourceDatabase: restored, destDatabase: db })
    await rerunMigrations()
  } finally {
    try {
      await restored?.closeAsync()
    } catch {}
    try {
      file.delete()
    } catch {}
  }
}

// ---- App update (APK files in the bucket's app/ folder) ----
export const listAppVersions = () => b2.listApps()
export const appUpdateAvailable = appUpdaterAvailable

// Downloads the APK and opens the Android installer. If the tablet does not yet
// allow this app to install apps, opens that setting and returns 'permission'.
export async function downloadAndInstall(name, onProgress) {
  if (!canInstallApps()) {
    openInstallPermission()
    return 'permission'
  }
  const file = await download(name, 'update.apk', onProgress)
  installApk(file.uri)
  return 'installing'
}
