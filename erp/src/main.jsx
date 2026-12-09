import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { applyThemeMode, getThemeMode } from './themeMode'

// The saved Light / Dark / System choice (Settings > Appearance).
applyThemeMode(getThemeMode())

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
