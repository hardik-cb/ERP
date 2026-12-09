import { forwardRef } from 'react'
import { Platform, Pressable as RNPressable } from 'react-native'
import * as Haptics from 'expo-haptics'

// A light haptic tap (Android: the haptics engine's on-screen key tap, which
// needs no permission and follows the tablet's "touch feedback" setting).
export function tapHaptic() {
  const p =
    Platform.OS === 'android'
      ? Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Virtual_Key)
      : Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
  p.catch(() => {})
}

// React Native's Pressable with a light haptic on every press. Used for all
// buttons in the app instead of the plain one (PopupFrame's backdrop keeps
// the plain Pressable so dismissing a popup does not buzz).
const Pressable = forwardRef(function Pressable({ onPress, ...props }, ref) {
  return (
    <RNPressable
      ref={ref}
      {...props}
      onPress={
        onPress
          ? (e) => {
              tapHaptic()
              onPress(e)
            }
          : undefined
      }
    />
  )
})

export default Pressable
