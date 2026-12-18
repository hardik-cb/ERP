// In-app popups that look like the web app's ConfirmHost dialog, instead of
// Android's own alert box (asked 2026-12-18). Same call as React Native's:
//   Alert.alert(title, message, [{ text, style: 'cancel' | 'destructive' | 'default', onPress }], { cancelable, onDismiss })
// <AlertHost /> (components/AlertHost.js) is mounted once in App.js and draws
// them; several alerts in a row are shown one after the other.
let show = null
const waiting = []

function alert(title, message, buttons, options) {
  const req = { title: String(title ?? ''), message: message == null ? '' : String(message), buttons, options: options || {} }
  if (show) show(req)
  else waiting.push(req)
}

// AlertHost registers how to show a popup; anything asked before it was
// mounted is handed over then.
export function setAlertHost(fn) {
  show = fn
  if (fn) while (waiting.length) fn(waiting.shift())
}

const Alert = { alert }
export default Alert
