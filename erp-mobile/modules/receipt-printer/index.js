import { Platform } from 'react-native'
import { requireOptionalNativeModule } from 'expo-modules-core'

// Android only: raw TCP to a network receipt printer. Null on web / iOS / Expo Go.
const Native = Platform.OS === 'android' ? requireOptionalNativeModule('ReceiptPrinter') : null

export const receiptPrinterAvailable = Boolean(Native)

// Sends base64-encoded printer bytes to host:port. Rejects with the reason.
export async function sendToPrinter(host, port, base64) {
  if (!Native) throw new Error('Direct printing needs the Android app build')
  await Native.send(host, port, base64)
}
