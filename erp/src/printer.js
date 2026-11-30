import { findPrinter, printRaw } from './api'
import { buildBalanceReceipt, buildNotesReceipt, buildReceipt, buildStatementReceipt, buildTxnReceipt, toBase64 } from './receipt'

// Web: the dev server finds the receipt printer (last address that worked, else a
// network scan; server/printer.js) and prints. Keeps looking for up to a minute.
const GIVE_UP_MS = 60000
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// Called when the app opens: let the server look for the printer in the background.
export function warmUpPrinter() {
  findPrinter().catch(() => {})
}

// onStatus('finding' | 'printing') drives the Print button.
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
  for (;;) {
    onStatus('finding')
    const p = await findPrinter().catch(() => null)
    if (p) {
      onStatus('printing')
      return printRaw(data)
    }
    if (Date.now() > deadline) throw new Error('No receipt printer found on this network. Check that it is on and connected.')
    await sleep(2000)
  }
}
