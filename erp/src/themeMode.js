// Light / Dark / follow the computer's setting (Settings > Appearance), kept in
// this browser. Sets <html data-theme="light|dark">; no attribute = System
// (index.css follows prefers-color-scheme then). Same choice as the tablet's
// applyThemeMode in theme.js.
export const THEME_MODES = ['system', 'light', 'dark']
const KEY = 'erp-theme'

export function getThemeMode() {
  try {
    const m = localStorage.getItem(KEY)
    return THEME_MODES.includes(m) ? m : 'system'
  } catch {
    return 'system'
  }
}

export function applyThemeMode(mode) {
  const root = document.documentElement
  if (mode === 'light' || mode === 'dark') root.dataset.theme = mode
  else delete root.dataset.theme
}

export function setThemeMode(mode) {
  try {
    localStorage.setItem(KEY, mode)
  } catch {}
  applyThemeMode(mode)
}
