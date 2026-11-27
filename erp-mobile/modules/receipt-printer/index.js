import { Platform } from 'react-native'
import { requireOptionalNativeModule } from 'expo-modules-core'

// Android only: network receipt printer (ESC/POS, raw TCP). Null on web / iOS / Expo Go.
const Native = Platform.OS === 'android' ? requireOptionalNativeModule('ReceiptPrinter') : null

export const receiptPrinterAvailable = Boolean(Native)

const need = () => {
  if (!Native) throw new Error('Direct printing needs the Android app build')
  return Native
}

// Sends base64-encoded printer bytes to host:port. Rejects with the reason.
export async function sendToPrinter(host, port, base64) {
  await need().send(host, port, base64)
}

// True when host:port answers like a receipt printer.
export async function probePrinter(host, port, timeoutMs = 1500) {
  return Native ? Native.probe(host, port, timeoutMs) : false
}

// Scans the device's Wi-Fi network (x.y.z.1-254) for a receipt printer on `port`;
// the first address that answers, or null.
export async function scanForPrinter(port, timeoutMs = 600) {
  return need().scan(port, timeoutMs)
}

export function getCachedPrinter() {
  return Native ? Native.getCached() : null
}

export function setCachedPrinter(host, port) {
  if (Native) Native.setCached(host, port)
}
