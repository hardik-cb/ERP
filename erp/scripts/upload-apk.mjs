// Uploads the built tablet APK to the cloud bucket's app/ folder, where the
// tablet's Settings > App update lists it. Usage (from erp/):
//   node scripts/upload-apk.mjs [path/to/app.apk]   (default ../erp-mobile/erp-mobile.apk)
// Keys: B2_* in the project's .env (the bucket-limited key).
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createB2, dayKey } from '../src/b2.js'

const here = path.dirname(fileURLToPath(import.meta.url))
const envFile = path.join(here, '..', '..', '.env')
const env = Object.fromEntries(
  fs.readFileSync(envFile, 'utf8').split('\n').map((l) => l.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/)).filter(Boolean).map((m) => [m[1], m[2]])
)
const apk = path.resolve(process.argv[2] || path.join(here, '..', '..', 'erp-mobile', 'erp-mobile.apk'))
const b2 = createB2({ keyId: env.B2_KEY_ID, appKey: env.B2_APP_KEY, bucket: env.B2_BUCKET, bucketId: env.B2_BUCKET_ID })

const d = new Date()
const name = `app/DD-Jewellers-${dayKey(d)}-${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}.apk`
const bytes = new Uint8Array(fs.readFileSync(apk))
console.log(`Uploading ${path.basename(apk)} (${(bytes.length / 1048576).toFixed(1)} MB) as ${name}…`)
const f = await b2.upload(name, bytes, { contentType: 'application/vnd.android.package-archive' })
console.log(`Done: ${f.name}`)
