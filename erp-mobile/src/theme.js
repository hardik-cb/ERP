import { Appearance, useColorScheme } from 'react-native'

// "Ink & brass" palette (2026-11-29 redesign). Same values as the web app's CSS
// variables. accent / accentInk are the primary button colours (ink in light,
// brass in dark); naam = the party owes the shop (amber), jama = the shop owes
// the party (teal); brass = the DD logo's gold, used sparingly.
const light = {
  bg: '#EEF0F2',
  cardBg: '#FFFFFF',
  ink: '#16181D',
  inkSoft: '#5F6672',
  border: '#DADDE2',
  borderStrong: '#B9BEC6',
  accent: '#16181D',
  accentInk: '#FFFFFF',
  danger: '#B42318',
  chipBg: '#F7F8F9',
  brass: '#9A7420',
  brassBright: '#D9B45A',
  brassSoft: '#F4ECD8',
  naam: '#B45309',
  naamSoft: '#FDF0E3',
  jama: '#0F766E',
  jamaSoft: '#E3F3F1',
  live: '#16A34A',
  // Highlight cards / tiles / pill buttons: brass gold (was ink-black until 2026-11-30)
  // with dark text; heroAccent = icons and highlights drawn on it.
  hero: '#D9B45A',
  heroInk: '#16181D',
  heroSoft: '#4A3A12',
  heroAccent: '#16181D',
  heroTint: 'rgba(0,0,0,0.08)',
  heroShort: '#8A1C13',
  scrim: 'rgba(22,24,29,0.48)',
}

const dark = {
  bg: '#111317',
  cardBg: '#1A1D22',
  ink: '#ECEEF1',
  inkSoft: '#9BA2AD',
  border: '#2A2E35',
  borderStrong: '#3A3F47',
  accent: '#D9B45A',
  accentInk: '#16181D',
  danger: '#F0716A',
  chipBg: '#20242A',
  brass: '#D9B45A',
  brassBright: '#D9B45A',
  brassSoft: '#2E2717',
  naam: '#F5A524',
  naamSoft: '#33240F',
  jama: '#34C3B0',
  jamaSoft: '#0F2E2A',
  live: '#22C55E',
  hero: '#D9B45A',
  heroInk: '#16181D',
  heroSoft: '#4A3A12',
  heroAccent: '#16181D',
  heroTint: 'rgba(0,0,0,0.08)',
  heroShort: '#8A1C13',
  scrim: 'rgba(0,0,0,0.6)',
}

// Headings and big amounts (loaded in App.js; the system font is used until then).
export const fonts = {
  display: 'SpaceGrotesk_700Bold',
  displaySemi: 'SpaceGrotesk_600SemiBold',
}

// Light / Dark / follow the phone (Settings > Appearance; saved as setting
// 'theme'). Appearance.setColorScheme switches the whole app, native pickers
// and alerts included; 'unspecified' follows the system (RN 0.86).
export const THEME_MODES = ['system', 'light', 'dark']
export function applyThemeMode(mode) {
  Appearance.setColorScheme(mode === 'light' || mode === 'dark' ? mode : 'unspecified')
}

export function useTheme() {
  const scheme = useColorScheme()
  return scheme === 'dark' ? dark : light
}

// Naam (owes the shop) / Jama (shop owes) colour for a signed balance.
export const sideColor = (theme, n) => (n < 0 ? theme.jama : n > 0 ? theme.naam : theme.inkSoft)
