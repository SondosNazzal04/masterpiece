import { useSyncExternalStore } from 'react'
import './theme.css'

const key = 'teamflow.theme'
const systemDark = window.matchMedia('(prefers-color-scheme: dark)')

function applyTheme(value) {
  document.documentElement.dataset.theme = ['light', 'dark'].includes(value) ? value : 'system'
}

function setTheme(value) {
  localStorage.setItem(key, value)
  applyTheme(value)
  window.dispatchEvent(new Event('teamflow-theme-change'))
}

function subscribe(notify) {
  window.addEventListener('teamflow-theme-change', notify)
  systemDark.addEventListener('change', notify)
  return () => {
    window.removeEventListener('teamflow-theme-change', notify)
    systemDark.removeEventListener('change', notify)
  }
}

function preference() {
  return document.documentElement.dataset.theme
}

function isDark() {
  return preference() === 'system' ? systemDark.matches : preference() === 'dark'
}

applyTheme(localStorage.getItem(key))
window.addEventListener('storage', (event) => {
  if (event.key === key || event.key === null) {
    applyTheme(localStorage.getItem(key))
    window.dispatchEvent(new Event('teamflow-theme-change'))
  }
})

export function ThemeToggle({ compact = false }) {
  const dark = useSyncExternalStore(subscribe, isDark)
  const label = dark ? 'Switch to light mode' : 'Switch to dark mode'
  return <button type="button" className={compact ? 'rail-control' : 'theme-toggle'} aria-label={label} title={label}
    onClick={() => setTheme(dark ? 'light' : 'dark')}>
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
      {dark ? <><circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2" /></>
        : <path d="M20 15A9 9 0 0 1 9 4a9 9 0 1 0 11 11Z" />}
    </svg>
    <span className={compact ? 'sidebar-page-label' : undefined}>{compact ? label : dark ? 'Light mode' : 'Dark mode'}</span>
  </button>
}

export default function ThemePicker() {
  const theme = useSyncExternalStore(subscribe, preference)
  return <select className="theme-picker" aria-label="Color theme" value={theme} onChange={(event) => setTheme(event.target.value)}>
    <option value="system">Follow system</option>
    <option value="light">Light theme</option>
    <option value="dark">Dark theme</option>
  </select>
}
