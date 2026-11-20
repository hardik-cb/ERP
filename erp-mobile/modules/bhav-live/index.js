import { PermissionsAndroid, Platform } from 'react-native'
import { requireOptionalNativeModule } from 'expo-modules-core'

// Android only: a background service keeps the live bhav stream open and shows
// the Silver 99.99 ask in a permanent notification and the home-screen widget.
// Missing (null) on web, iOS and Expo Go - every call is then a no-op.
const Native = Platform.OS === 'android' ? requireOptionalNativeModule('BhavLive') : null

export const bhavLiveAvailable = Boolean(Native)

async function askNotificationPermission() {
  if (Platform.OS !== 'android' || Platform.Version < 33) return
  try {
    await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS)
  } catch {}
}

// Turns the background live bhav on (remembered across app restarts and reboots).
export async function startBhavLive() {
  if (!Native) return
  await askNotificationPermission()
  Native.start()
}

// Turns it off (also possible from the notification's Stop button).
export function stopBhavLive() {
  if (Native) Native.stop()
}

// Android 16+: true / false = Live Updates (lock-screen pill) allowed or not for the app;
// null = not available on this device.
export function liveUpdateAllowed() {
  return Native ? Native.liveUpdateAllowed() : null
}

export function openLiveUpdateSettings() {
  if (Native) Native.openLiveUpdateSettings()
}

export function isBhavLiveEnabled() {
  return Native ? Native.isEnabled() : false
}

// Called when the app opens: (re)starts the service unless the user turned it off.
export async function resumeBhavLive() {
  if (Native && Native.isEnabled()) await startBhavLive()
}
