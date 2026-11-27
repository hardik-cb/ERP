// Finds the shop's receipt printer for the web app (the browser cannot open
// sockets). Same rules as the Android app: the last address that worked (or
// RECEIPT_PRINTER the first time) is tried first, then the local network (/24 of
// each IPv4 interface) is scanned on the printer port. A device counts as the
// printer only if it answers the ESC/POS status query. The address found is
// cached in data/printer.json (git-ignored).
import fs from 'node:fs'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { RECEIPT_PRINTER } from '../src/data.js'

const CACHE = path.join(process.cwd(), 'data', 'printer.json')

function readCache() {
  try {
    return JSON.parse(fs.readFileSync(CACHE, 'utf8'))
  } catch {
    return null
  }
}

function writeCache(p) {
  try {
    fs.mkdirSync(path.dirname(CACHE), { recursive: true })
    fs.writeFileSync(CACHE, JSON.stringify(p))
  } catch {}
}

// Connects, sends DLE EOT 1 and waits for the one-byte status reply.
export function probe(host, port, timeoutMs = 1500) {
  return new Promise((resolve) => {
    const sock = net.createConnection({ host, port })
    let done = false
    const finish = (ok) => {
      if (done) return
      done = true
      sock.destroy()
      resolve(ok)
    }
    sock.setTimeout(timeoutMs, () => finish(false))
    sock.on('connect', () => sock.write(Buffer.from([0x10, 0x04, 0x01])))
    sock.on('data', () => finish(true))
    sock.on('error', () => finish(false))
    sock.on('close', () => finish(false))
  })
}

function localPrefixes() {
  const out = new Set()
  for (const list of Object.values(os.networkInterfaces())) {
    for (const a of list || []) {
      if (a.family === 'IPv4' && !a.internal) out.add(a.address.split('.').slice(0, 3).join('.') + '.')
    }
  }
  return [...out]
}

// First address on the local network(s) that answers like a receipt printer, or null.
export async function scan(port, timeoutMs = 700) {
  const hosts = localPrefixes().flatMap((p) => Array.from({ length: 254 }, (_, i) => p + (i + 1)))
  return new Promise((resolve) => {
    let pending = hosts.length
    let found = false
    if (!pending) return resolve(null)
    let next = 0
    const launch = () => {
      if (found || next >= hosts.length) return
      const host = hosts[next++]
      probe(host, port, timeoutMs).then((ok) => {
        pending--
        if (ok && !found) {
          found = true
          return resolve(host)
        }
        if (pending === 0 && !found) return resolve(null)
        launch()
      })
    }
    for (let i = 0; i < Math.min(64, hosts.length); i++) launch()
  })
}

let finding = null

async function discover() {
  const last = readCache() || RECEIPT_PRINTER
  if (await probe(last.host, last.port)) {
    writeCache(last)
    return last
  }
  const host = await scan(RECEIPT_PRINTER.port)
  if (!host) return null
  const p = { host, port: RECEIPT_PRINTER.port }
  writeCache(p)
  return p
}

export function findPrinter() {
  if (!finding) finding = discover().finally(() => (finding = null))
  return finding
}

// Sends raw bytes to host:port.
export function sendRaw(host, port, bytes) {
  return new Promise((resolve, reject) => {
    const sock = net.createConnection({ host, port: Number(port) })
    sock.setTimeout(6000)
    sock.on('connect', () => sock.end(bytes))
    sock.on('timeout', () => {
      sock.destroy()
      reject(new Error(`Printer ${host}:${port} did not answer`))
    })
    sock.on('error', (e) => reject(new Error(`Printer ${host}:${port}: ${e.message}`)))
    sock.on('close', (hadError) => !hadError && resolve())
  })
}
