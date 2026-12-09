import { useEffect, useRef, useState } from 'react'
import { askConfirm } from './components/ConfirmHost'

// Unsaved-changes warning (same as the tablet's leaveGuard.js). The form on
// screen registers whether it has changes (useLeaveGuard); the header's back
// arrow goes through leave(onBack), which asks first and only goes back on
// "Go back". Closing or reloading the tab with changes gets the browser's own
// warning. Saving or an explicit Cancel does not ask.
let isDirty = null

export async function leave(proceed) {
  if (isDirty && isDirty()) {
    const ok = await askConfirm({
      title: 'Discard changes?',
      message: 'What you entered on this screen is not saved. If you go back it will be lost.',
      confirmLabel: 'Go back',
      cancelLabel: 'Stay',
    })
    if (!ok) return
    isDirty = null
  }
  proceed()
}

window.addEventListener('beforeunload', (e) => {
  if (isDirty && isDirty()) {
    e.preventDefault()
    e.returnValue = ''
  }
})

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
