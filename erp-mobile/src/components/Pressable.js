import { forwardRef } from 'react'
import { Pressable as RNPressable } from 'react-native'
import * as Haptics from 'expo-haptics'

// A light haptic tap. Uses the vibration motor (impactAsync, VIBRATE permission
// from expo-haptics' manifest), so it works even when Android's "touch
// feedback" setting is off — the haptics-engine call (performAndroidHapticsAsync)
// used at first did nothing on the shop tablet for that reason.
// Settings > Appearance > Vibration (setting 'haptics', '1' / '0'; on by default).
let hapticsOn = true
export function setHapticsOn(on) {
  hapticsOn = Boolean(on)
}
export function tapHaptic() {
  if (!hapticsOn) return
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {})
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
