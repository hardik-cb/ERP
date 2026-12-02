import { Platform } from 'react-native'
import { requireOptionalNativeModule } from 'expo-modules-core'

// Android only: in-app update (open the system installer for a downloaded APK).
const Native = Platform.OS === 'android' ? requireOptionalNativeModule('AppUpdater') : null

export const appUpdaterAvailable = Boolean(Native)

const need = () => {
  if (!Native) throw new Error('App update needs the Android app build')
  return Native
}

// { versionName, versionCode, lastUpdateTime } of the installed app, or null.
export const getAppInfo = () => (Native ? Native.getInfo() : null)

export const canInstallApps = () => (Native ? Native.canInstall() : false)

export const openInstallPermission = () => need().openInstallPermission()

// Opens the Android installer for an APK file in the cache folder.
export const installApk = (fileUri) => need().install(fileUri)
