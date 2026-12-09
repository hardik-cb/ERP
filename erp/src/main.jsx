import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { applyThemeMode, getThemeMode } from './themeMode'

// The saved Light / Dark / System choice (Settings > Appearance).
applyThemeMode(getThemeMode())

// Light haptic on every button press where the browser can vibrate (Android
// Chrome; desktops ignore it) — the web side of the tablet's Pressable haptics.
document.addEventListener(
  'click',
  (e) => {
    if (navigator.vibrate && localStorage.getItem('erp-haptics') !== '0' && e.target instanceof Element && e.target.closest('button, a[href], [role="button"], [role="radio"], [role="tab"]')) navigator.vibrate(10)
  },
  { capture: true }
)

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
