// Backblaze B2 cloud storage (native B2 API, plain fetch: no S3 request signing,
// so it runs the same in Node and React Native). Identical in both apps.
//
// Bucket layout:
//   backup/<device>/erp-YYYY-MM-DD.db    one database backup per day (newest 7 kept)
//   app/<name>.apk                       Android app builds for the in-app update
//
// cfg = { keyId, appKey, bucket, bucketId } — a standard application key limited
// to the bucket (the master key also works with this API, but must not ship).

export const BACKUP_KEEP_DAYS = 7
export const APP_PREFIX = 'app/'
export const backupPrefix = (device) => `backup/${device}/`

const pad = (n) => String(n).padStart(2, '0')
export const dayKey = (ts = Date.now()) => {
  const d = new Date(ts)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}
export const backupFileName = (device, ts = Date.now()) => `${backupPrefix(device)}erp-${dayKey(ts)}.db`

export function b2Configured(cfg) {
  return Boolean(cfg && cfg.keyId && cfg.appKey && cfg.bucket && cfg.bucketId)
}

// Base64 without Buffer/btoa (React Native has neither reliably).
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
function base64(str) {
  const bytes = []
  for (let i = 0; i < str.length; i++) bytes.push(str.charCodeAt(i) & 255)
  let out = ''
  for (let i = 0; i < bytes.length; i += 3) {
    const [a, b = 0, c = 0] = [bytes[i], bytes[i + 1], bytes[i + 2]]
    const n = (a << 16) | (b << 8) | c
    out += B64[(n >> 18) & 63] + B64[(n >> 12) & 63] + (i + 1 < bytes.length ? B64[(n >> 6) & 63] : '=') + (i + 2 < bytes.length ? B64[n & 63] : '=')
  }
  return out
}

// SHA-1 of a Uint8Array as hex. B2 checks it on upload, so a damaged backup is refused.
export function sha1Hex(bytes) {
  const len = bytes.length
  const words = new Uint32Array((((len + 8) >> 6) + 1) * 16)
  for (let i = 0; i < len; i++) words[i >> 2] |= bytes[i] << (24 - (i % 4) * 8)
  words[len >> 2] |= 0x80 << (24 - (len % 4) * 8)
  words[words.length - 1] = len * 8
  words[words.length - 2] = Math.floor((len * 8) / 0x100000000)
  let [h0, h1, h2, h3, h4] = [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476, 0xc3d2e1f0]
  const w = new Uint32Array(80)
  const rol = (x, n) => (x << n) | (x >>> (32 - n))
  for (let i = 0; i < words.length; i += 16) {
    for (let t = 0; t < 16; t++) w[t] = words[i + t]
    for (let t = 16; t < 80; t++) w[t] = rol(w[t - 3] ^ w[t - 8] ^ w[t - 14] ^ w[t - 16], 1)
    let [a, b, c, d, e] = [h0, h1, h2, h3, h4]
    for (let t = 0; t < 80; t++) {
      const f = t < 20 ? (b & c) | (~b & d) : t < 40 ? b ^ c ^ d : t < 60 ? (b & c) | (b & d) | (c & d) : b ^ c ^ d
      const k = t < 20 ? 0x5a827999 : t < 40 ? 0x6ed9eba1 : t < 60 ? 0x8f1bbcdc : 0xca62c1d6
      const tmp = (rol(a, 5) + f + e + k + w[t]) >>> 0
      e = d
      d = c
      c = rol(b, 30) >>> 0
      b = a
      a = tmp
    }
    h0 = (h0 + a) >>> 0
    h1 = (h1 + b) >>> 0
    h2 = (h2 + c) >>> 0
    h3 = (h3 + d) >>> 0
    h4 = (h4 + e) >>> 0
  }
  return [h0, h1, h2, h3, h4].map((h) => h.toString(16).padStart(8, '0')).join('')
}

// File names in B2 upload/download URLs: percent-encode each path segment.
const encodeName = (name) => name.split('/').map(encodeURIComponent).join('/')

export function createB2(cfg) {
  let session = null // { apiUrl, downloadUrl, token, at }

  async function authorize(force) {
    if (!b2Configured(cfg)) throw new Error('Cloud backup is not set up (B2 keys missing)')
    if (session && !force && Date.now() - session.at < 20 * 3600 * 1000) return session
    const res = await fetch('https://api.backblazeb2.com/b2api/v3/b2_authorize_account', {
      headers: { Authorization: `Basic ${base64(`${cfg.keyId}:${cfg.appKey}`)}` },
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(`Cloud login failed: ${data.message || res.status}`)
    session = { apiUrl: data.apiInfo.storageApi.apiUrl, downloadUrl: data.apiInfo.storageApi.downloadUrl, token: data.authorizationToken, at: Date.now() }
    return session
  }

  // POST to a B2 API call; logs in again once if the token expired.
  async function call(name, body, retried) {
    const s = await authorize()
    const res = await fetch(`${s.apiUrl}/b2api/v3/${name}`, {
      method: 'POST',
      headers: { Authorization: s.token, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    const data = await res.json().catch(() => ({}))
    if (res.status === 401 && !retried) {
      session = null
      return call(name, body, true)
    }
    if (!res.ok) throw new Error(`Cloud ${name}: ${data.message || res.status}`)
    return data
  }

  // Every version of every file under `prefix` (newest version of a name first).
  async function listVersions(prefix) {
    const out = []
    let start = {}
    for (;;) {
      const page = await call('b2_list_file_versions', { bucketId: cfg.bucketId, prefix, maxFileCount: 1000, ...start })
      for (const f of page.files) {
        if (f.action !== 'upload') continue
        out.push({ fileId: f.fileId, name: f.fileName, size: f.contentLength, uploadedAt: f.uploadTimestamp })
      }
      if (!page.nextFileName) return out
      start = { startFileName: page.nextFileName, startFileId: page.nextFileId }
    }
  }

  // Newest version of each file under `prefix`, newest upload first.
  async function listLatest(prefix) {
    const seen = new Map()
    for (const f of await listVersions(prefix)) {
      const had = seen.get(f.name)
      if (!had || f.uploadedAt > had.uploadedAt) seen.set(f.name, f)
    }
    return [...seen.values()].sort((a, b) => b.uploadedAt - a.uploadedAt)
  }

  const deleteVersion = (f) => call('b2_delete_file_version', { fileName: f.name, fileId: f.fileId })

  // Uploads bytes (Uint8Array). `post(url, headers, bytes)` sends the request and
  // resolves { status, body } — plain fetch by default; React Native passes a file upload.
  async function upload(name, bytes, { contentType = 'application/octet-stream', post } = {}) {
    const target = await call('b2_get_upload_url', { bucketId: cfg.bucketId })
    const headers = {
      Authorization: target.authorizationToken,
      'X-Bz-File-Name': encodeName(name),
      'Content-Type': contentType,
      'X-Bz-Content-Sha1': sha1Hex(bytes),
    }
    const send =
      post ||
      (async (url, h, b) => {
        const res = await fetch(url, { method: 'POST', headers: h, body: b })
        return { status: res.status, body: await res.text() }
      })
    const res = await send(target.uploadUrl, headers, bytes)
    let data = {}
    try {
      data = JSON.parse(res.body || '{}')
    } catch {}
    if (res.status < 200 || res.status >= 300) throw new Error(`Cloud upload failed: ${data.message || res.status}`)
    return { fileId: data.fileId, name, size: data.contentLength, uploadedAt: data.uploadTimestamp }
  }

  // URL + headers to download a file (the bucket is private).
  async function downloadRequest(name) {
    const s = await authorize()
    return { url: `${s.downloadUrl}/file/${encodeURIComponent(cfg.bucket)}/${encodeName(name)}`, headers: { Authorization: s.token } }
  }

  // Daily backups: one file per day (a second backup the same day replaces it);
  // keep the newest BACKUP_KEEP_DAYS days, delete older days and replaced versions.
  async function listBackups(device) {
    return (await listLatest(backupPrefix(device))).filter((f) => /erp-\d{4}-\d{2}-\d{2}\.db$/.test(f.name))
  }

  async function pruneBackups(device) {
    const all = (await listVersions(backupPrefix(device))).filter((f) => /erp-\d{4}-\d{2}-\d{2}\.db$/.test(f.name))
    const names = [...new Set(all.map((f) => f.name))].sort().reverse() // newest day first
    const keepNames = new Set(names.slice(0, BACKUP_KEEP_DAYS))
    const newest = new Map()
    for (const f of all) if (!newest.has(f.name) || f.uploadedAt > newest.get(f.name).uploadedAt) newest.set(f.name, f)
    const doomed = all.filter((f) => !keepNames.has(f.name) || newest.get(f.name).fileId !== f.fileId)
    for (const f of doomed) await deleteVersion(f)
    return doomed.length
  }

  async function backup(device, bytes, opts) {
    const file = await upload(backupFileName(device), bytes, opts)
    await pruneBackups(device)
    return file
  }

  // Android builds in app/, newest upload first.
  const listApps = async () => (await listLatest(APP_PREFIX)).filter((f) => f.name.toLowerCase().endsWith('.apk'))

  return { authorize, listVersions, listLatest, upload, deleteVersion, downloadRequest, listBackups, pruneBackups, backup, listApps }
}
