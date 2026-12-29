import { createContext, useContext } from 'react'

export type Settings = {
  mode: 'dark' | 'light'; accent: string; motion: 'full' | 'balanced' | 'reduced' | 'off'
  lang: 'id' | 'en'; romaji: boolean; furigana: boolean; newPerDay: number; rate: number
}
export const ACCENTS: Record<string, string> = {
  Volt: '#c6f24e', Sakura: '#ff8fb8', Ai: '#6ea8ff', Matcha: '#6fdc9c', 'Yūyake': '#ff9d4d', Fuji: '#b79cff',
}
export const DEFAULTS: Settings = {
  mode: 'dark', accent: ACCENTS.Volt, motion: 'balanced', lang: 'id', romaji: false, furigana: true, newPerDay: 10, rate: 0.9,
}

export function loadSettings(): Settings {
  const s = { ...DEFAULTS, ...readJSON<Partial<Settings>>('pp_settings', {}) }
  if (!localStorage.getItem('pp_settings') && matchMedia('(prefers-reduced-motion: reduce)').matches) s.motion = 'reduced'
  return s
}

export function applySettings(s: Settings) {
  const el = document.documentElement
  el.dataset.theme = s.mode
  el.dataset.motion = s.motion
  el.lang = s.lang
  const hex = /^#[0-9a-f]{6}$/i.test(s.accent) ? s.accent : DEFAULTS.accent
  el.style.setProperty('--accent', hex)
  // pick readable text on the accent color
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
  el.style.setProperty('--on-accent', (r * 299 + g * 587 + b * 114) / 1000 > 140 ? '#10120c' : '#ffffff')
  writeJSON('pp_settings', s)
}

export function readJSON<T>(key: string, fallback: T): T {
  try { const v = localStorage.getItem(key); return v ? (JSON.parse(v) as T) : fallback } catch { return fallback }
}
export function writeJSON(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* storage full or blocked: keep working in memory */ }
}

export const SettingsContext = createContext<{ settings: Settings; set: (patch: Partial<Settings>) => void }>({ settings: DEFAULTS, set: () => {} })
export const useSettings = () => useContext(SettingsContext)
/** t('teks Indonesia', 'English text') */
export function useT() {
  const { settings } = useSettings()
  return (id: string, en: string) => (settings.lang === 'en' ? en : id)
}
