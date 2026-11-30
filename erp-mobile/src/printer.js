import { RECEIPT_PRINTER } from './data'
import { buildBalanceReceipt, buildNotesReceipt, buildReceipt, buildStatementReceipt, buildTxnReceipt, toBase64 } from './receipt'
import { getCachedPrinter, probePrinter, scanForPrinter, sendToPrinter, setCachedPrinter } from '../modules/receipt-printer'

// The receipt printer's address can change (DHCP), so it is found, not fixed:
// the last address that worked (or RECEIPT_PRINTER the first time) is tried
// first, then the Wi-Fi network is scanned on the printer port. The address
// found is remembered for next time.
const PORT = RECEIPT_PRINTER.port
const GIVE_UP_MS = 60000
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

let current = null // { host, port } known to answer in this session
let finding = null // the discovery in progress, shared by everyone waiting

async function discover() {
  const last = getCachedPrinter() || RECEIPT_PRINTER
  if (await probePrinter(last.host, last.port)) return remember(last)
  const host = await scanForPrinter(PORT)
  return host ? remember({ host, port: PORT }) : null
}

function remember(p) {
  current = p
  setCachedPrinter(p.host, p.port)
  return p
}

export function findPrinter() {
  if (!finding) finding = discover().finally(() => (finding = null))
  return finding
}

// Called when the app opens: look for the printer in the background.
export function warmUpPrinter() {
  findPrinter().catch(() => {})
}

// Prints the bill's estimate on the receipt printer. onStatus('finding' |
// 'printing') drives the button; keeps looking for up to a minute.
export const printReceipt = (bill, onStatus) => printBytes(buildReceipt(bill), onStatus)

// The Transactions statement (party / date range) on the receipt printer.
export const printStatement = (data, onStatus) => printBytes(buildStatementReceipt(data), onStatus)

// One Transaction In / Out (as returned by getTransaction).
export const printTransaction = (t, onStatus) => printBytes(buildTxnReceipt(t), onStatus)

// A party's cash and silver balance slip ({ partyName, cash, metal, ts }).
export const printBalance = (data, onStatus) => printBytes(buildBalanceReceipt(data), onStatus)

// Memory: all notes.
export const printNotes = (notes, onStatus) => printBytes(buildNotesReceipt(notes), onStatus)

async function printBytes(bytes, onStatus = () => {}) {
  const data = toBase64(bytes)
  const deadline = Date.now() + GIVE_UP_MS
  let printer = current
  for (;;) {
    if (!printer) {
      onStatus('finding')
      printer = await findPrinter().catch(() => null)
      if (!printer) {
        if (Date.now() > deadline) throw new Error('No receipt printer found on this Wi-Fi. Check that it is on and connected.')
        await sleep(2000)
        continue
      }
    }
    onStatus('printing')
    try {
      await sendToPrinter(printer.host, printer.port, data)
      return printer
    } catch (e) {
      // The address stopped answering: forget it and look again.
      current = null
      printer = null
      if (Date.now() > deadline) throw e
    }
  }
}
