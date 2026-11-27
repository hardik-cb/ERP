import { RECEIPT_PRINTER } from './data'
import { buildReceipt, toBase64 } from './receipt'
import { sendToPrinter } from '../modules/receipt-printer'

// Prints the bill's estimate on the shop's 80 mm receipt printer (raw TCP from the device).
export async function printReceipt(bill) {
  const bytes = buildReceipt(bill)
  await sendToPrinter(RECEIPT_PRINTER.host, RECEIPT_PRINTER.port, toBase64(bytes))
}
