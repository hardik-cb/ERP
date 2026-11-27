import { printRaw } from './api'
import { RECEIPT_PRINTER } from './data'
import { buildReceipt, toBase64 } from './receipt'

// Prints the bill's estimate on the shop's 80 mm receipt printer (web: through the dev server).
export async function printReceipt(bill) {
  const bytes = buildReceipt(bill)
  await printRaw({ ...RECEIPT_PRINTER, data: toBase64(bytes) })
}
