// Web (dev server): cloud backup / restore of data/erp.db and the app/ APK list,
// using the shared B2 client (src/b2.js). Keys: B2_* in the project's ../.env
// (the bucket-limited key; never the master key).
import { DatabaseSync, backup as sqliteBackup } from 'node:sqlite'
import fs from 'node:fs'
import path from 'node:path'
import { createB2, b2Configured, dayKey } from '../src/b2.js'
import { rerunMigrations } from './db.js'

const DATA = path.join(process.cwd(), 'data')
const DB_FILE = path.join(DATA, 'erp.db')
const STATE_FILE = path.join(DATA, 'cloud-backup.json')
const DEVICE = 'web'
const REQUIRED_TABLES = ['party', 'item', 'bill', 'bill_item', 'ledger']

function readEnv() {
  const env = {}
  for (const file of [path.join(process.cwd(), '..', '.env'), path.join(process.cwd(), '.env')]) {
    if (!fs.existsSync(file)) continue
    for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/)
      if (m) env[m[1]] = m[2]
    }
  }
  return env
}
const env = readEnv()
const cfg = { keyId: env.B2_KEY_ID, appKey: env.B2_APP_KEY, bucket: env.B2_BUCKET, bucketId: env.B2_BUCKET_ID }
export const cloudConfigured = b2Configured(cfg)
const b2 = createB2(cfg)

export function getBackupState() {
  try {
    return JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'))
  } catch {
    return {}
  }
}
function setBackupState(patch) {
  const next = { ...getBackupState(), ...patch }
  fs.mkdirSync(DATA, { recursive: true })
  fs.writeFileSync(STATE_FILE, JSON.stringify(next))
  return next
}

// A consistent copy of the live database (VACUUM INTO works while it is in use).
function snapshot(target) {
  if (fs.existsSync(target)) fs.unlinkSync(target)
  const d = new DatabaseSync(DB_FILE)
  try {
    d.exec(`VACUUM INTO '${target.replace(/'/g, "''")}'`)
  } finally {
    d.close()
  }
}

let running = null
export function backupNow() {
  if (!running) {
    running = (async () => {
      const tmp = path.join(DATA, 'backup-upload.tmp.db')
      try {
        snapshot(tmp)
        const bytes = new Uint8Array(fs.readFileSync(tmp))
        const file = await b2.backup(DEVICE, bytes)
        setBackupState({ lastAt: Date.now(), lastDay: dayKey(), lastSize: bytes.length, lastError: null })
        return file
      } catch (e) {
        setBackupState({ lastError: String(e?.message || e), lastErrorAt: Date.now() })
        throw e
      } finally {
        fs.rmSync(tmp, { force: true })
      }
    })().finally(() => {
      running = null
    })
  }
  return running
}

export async function dailyBackupIfDue() {
  if (!cloudConfigured || !fs.existsSync(DB_FILE)) return
  const s = getBackupState()
  if (s.lastDay === dayKey()) return
  if (s.lastErrorAt && Date.now() - s.lastErrorAt < 15 * 60 * 1000) return
  try {
    await backupNow()
  } catch (e) {
    console.warn('[backup] daily backup failed:', e.message)
  }
}

// Checks on server start and every hour.
let timer = null
export function startDailyBackup() {
  if (timer) return
  dailyBackupIfDue()
  timer = setInterval(dailyBackupIfDue, 60 * 60 * 1000)
  timer.unref?.()
}

export const listBackups = () => b2.listBackups(DEVICE)
export const listAppVersions = () => b2.listApps()

async function fetchFile(name) {
  const { url, headers } = await b2.downloadRequest(name)
  const res = await fetch(url, { headers })
  if (!res.ok) throw new Error(`Download failed (${res.status})`)
  return res
}

// Replaces data/erp.db with a backup (checked first; the current data is kept
// as data/pre-restore-<time>.db, newest 3).
export async function restoreBackup(name) {
  const tmp = path.join(DATA, 'restore.tmp.db')
  fs.writeFileSync(tmp, Buffer.from(await (await fetchFile(name)).arrayBuffer()))
  let src
  try {
    src = new DatabaseSync(tmp)
    const check = Object.values(src.prepare('PRAGMA integrity_check').get() || {})[0]
    if (check !== 'ok') throw new Error('The backup file is damaged')
    const tables = src.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map((t) => t.name)
    const missing = REQUIRED_TABLES.filter((t) => !tables.includes(t))
    if (missing.length) throw new Error(`Not a shop backup (missing ${missing.join(', ')})`)

    snapshot(path.join(DATA, `pre-restore-${Date.now()}.db`))
    const old = fs.readdirSync(DATA).filter((f) => /^pre-restore-\d+\.db$/.test(f)).sort().reverse()
    for (const f of old.slice(3)) fs.rmSync(path.join(DATA, f))

    // SQLite's backup API writes into the live file safely; the app's open
    // connection sees the restored data on its next query.
    await sqliteBackup(src, DB_FILE)
    await rerunMigrations()
  } finally {
    src?.close()
    fs.rmSync(tmp, { force: true })
  }
}

// Streams an APK from the bucket to the browser (download only on the web).
export async function streamApp(name, res) {
  if (!name.startsWith('app/') || !name.toLowerCase().endsWith('.apk')) throw new Error('Not an app file')
  const r = await fetchFile(name)
  res.statusCode = 200
  res.setHeader('Content-Type', 'application/vnd.android.package-archive')
  res.setHeader('Content-Disposition', `attachment; filename="${name.split('/').pop().replace(/"/g, '')}"`)
  if (r.headers.get('content-length')) res.setHeader('Content-Length', r.headers.get('content-length'))
  const reader = r.body.getReader()
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    res.write(value)
  }
  res.end()
}
