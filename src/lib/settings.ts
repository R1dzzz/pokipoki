import { createContext, useContext } from 'react'
import { THEMES, textOn } from './themes'

export type Settings = {
  mode: 'dark' | 'light'; palette: string; accent: string; surface: 'solid' | 'glass' | 'liquid'; wallpaper: boolean; textSize: 'sm' | 'md' | 'lg'
  haptics: boolean; motion: 'full' | 'balanced' | 'reduced' | 'off'; fx: 'full' | 'lite' | 'off'; lang: 'id' | 'en'; romaji: boolean; furigana: boolean; newPerDay: number; rate: number
}
export const DEFAULTS: Settings = {
  mode: 'dark', palette: 'sumi', accent: '', surface: 'solid', wallpaper: false, textSize: 'md',
  haptics: true, motion: 'balanced', fx: 'full', lang: 'id', romaji: false, furigana: true, newPerDay: 10, rate: 0.9,
}

export function loadSettings(): Settings {
  const stored = readJSON<Partial<Settings>>('pp_settings', {})
  const s = { ...DEFAULTS, ...stored }
  if (!stored.palette && stored.accent === '#c6f24e') s.accent = '' // old default: let the theme decide
  // phones with little memory or few cores start with the light effects
  if (!stored.fx && (((navigator as { deviceMemory?: number }).deviceMemory ?? 8) <= 3 || (navigator.hardwareConcurrency || 8) <= 4)) s.fx = 'lite'
  if (!localStorage.getItem('pp_settings') && matchMedia('(prefers-reduced-motion: reduce)').matches) s.motion = 'reduced'
  return s
}

export function applySettings(s: Settings) {
  const el = document.documentElement
  el.dataset.theme = s.mode
  el.dataset.motion = s.motion
  el.dataset.fx = s.motion === 'off' || s.motion === 'reduced' ? 'off' : s.fx
  el.dataset.surface = s.surface
  el.dataset.text = s.textSize
  el.lang = s.lang
  const colors = (THEMES[s.palette] ?? THEMES.sumi)[s.mode]
  const accent = /^#[0-9a-f]{6}$/i.test(s.accent) ? s.accent : colors[6]
  ;['--bg', '--surface', '--surface2', '--line', '--text', '--muted'].forEach((name, i) => el.style.setProperty(name, colors[i]))
  el.style.setProperty('--accent', accent)
  el.style.setProperty('--on-accent', textOn(accent))
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', colors[0])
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
