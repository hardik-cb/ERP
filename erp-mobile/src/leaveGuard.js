import { useEffect, useRef, useState } from 'react'
import { Alert } from 'react-native'

// Unsaved-changes warning. The form on screen registers whether it has changes
// (useLeaveGuard); every way back — the header's back arrow (leave(onBack)) and
// Android's back button (App.js) — goes through leave(), which asks first and
// only goes back on "Go back". Saving or an explicit Cancel does not ask.
let isDirty = null

export function leave(proceed) {
  if (isDirty && isDirty()) {
    Alert.alert(
      'Discard changes?',
      'What you entered on this screen is not saved. If you go back it will be lost.',
      [
        { text: 'Stay', style: 'cancel' },
        {
          text: 'Go back',
          style: 'destructive',
          onPress: () => {
            isDirty = null
            proceed()
          },
        },
      ],
      { cancelable: true }
    )
    return
  }
  proceed()
}

// The form on screen: dirty is true while it has unsaved changes.
export function useLeaveGuard(dirty) {
  const ref = useRef(dirty)
  ref.current = dirty
  useEffect(() => {
    const fn = () => ref.current
    isDirty = fn
    return () => {
      if (isDirty === fn) isDirty = null
    }
  }, [])
}

// True when `value` differs from what it was when `ready` became true (the form
// opened, finished loading, or Edit was pressed). Not ready = never dirty.
export function useChanged(ready, value) {
  const key = JSON.stringify(value)
  const [snap, setSnap] = useState(null)
  useEffect(() => {
    if (!ready) setSnap(null)
    else if (snap === null) setSnap(key)
  }, [ready, key, snap])
  return Boolean(ready && snap !== null && key !== snap)
}
