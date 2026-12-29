import { useEffect, useState } from 'react'
import { ACCENTS, useSettings, useT, type Settings } from '../lib/settings'
import { Page } from '../components/ui'
import { useStore } from '../lib/data'
import { supabase } from '../lib/supabase'

type InstallEvent = Event & { prompt: () => Promise<void> }
let installEvent: InstallEvent | null = null
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvent = e as InstallEvent })

export default function SettingsPage() {
  const t = useT()
  const { settings: s, set } = useSettings()
  const [canInstall, setCanInstall] = useState(!!installEvent)
  useEffect(() => { const h = () => setTimeout(() => setCanInstall(true)); addEventListener('beforeinstallprompt', h); return () => removeEventListener('beforeinstallprompt', h) }, [])
  const select = <K extends keyof Settings>(key: K, items: [Settings[K], string][]) => (
    <div className="tabs">{items.map(([v, label]) => <button key={String(v)} className={s[key] === v ? 'on' : ''} onClick={() => set({ [key]: v })}>{label}</button>)}</div>
  )
  return (
    <Page title={t('Pengaturan', 'Settings')} back="/">
      <section className="card stack"><h3>{t('Tampilan', 'Appearance')}</h3>
        {select('mode', [['dark', t('Gelap', 'Dark')], ['light', t('Terang', 'Light')]])}
        <div className="swatches">{Object.entries(ACCENTS).map(([name, hex]) => <button key={name} style={{ background: hex }} className={s.accent === hex ? 'on' : ''} onClick={() => set({ accent: hex })} aria-label={name} title={name} />)}
          <label className="custom" title={t('Warna sendiri', 'Custom color')}>🎨<input type="color" value={s.accent} onChange={(e) => set({ accent: e.target.value })} /></label></div>
        <label>{t('Animasi', 'Animation')}</label>
        {select('motion', [['full', 'Full'], ['balanced', 'Balanced'], ['reduced', 'Reduced'], ['off', 'Off']])}
        <label>{t('Bahasa antarmuka', 'Interface language')}</label>
        {select('lang', [['id', 'Indonesia'], ['en', 'English']])}
      </section>
      <section className="card stack"><h3>{t('Belajar', 'Study')}</h3>
        <label className="check"><input type="checkbox" checked={s.furigana} onChange={(e) => set({ furigana: e.target.checked })} />Furigana</label>
        <label className="check"><input type="checkbox" checked={s.romaji} onChange={(e) => set({ romaji: e.target.checked })} />Romaji</label>
        <label>{t('Kartu baru per hari', 'New cards per day')}: <b>{s.newPerDay}</b><input type="range" min={0} max={50} step={5} value={s.newPerDay} onChange={(e) => set({ newPerDay: Number(e.target.value) })} /></label>
        <label>{t('Kecepatan suara', 'Voice speed')}: <b>{s.rate}×</b><input type="range" min={0.5} max={1.3} step={0.1} value={s.rate} onChange={(e) => set({ rate: Number(e.target.value) })} /></label>
      </section>
      <Password />
      <section className="card stack"><h3>{t('Pasang aplikasi', 'Install app')}</h3>
        {canInstall && installEvent ? <button className="btn primary" onClick={() => installEvent!.prompt().then(() => { installEvent = null; setCanInstall(false) })}>⤓ {t('Pasang PokiPoki', 'Install PokiPoki')}</button>
          : <p className="muted small-text">{t('Di Chrome Android: menu ⋮ → “Tambahkan ke layar utama” / “Instal aplikasi”.', 'In Chrome on Android: menu ⋮ → “Add to Home screen” / “Install app”.')}</p>}
      </section>
    </Page>
  )
}

function Password() {
  const t = useT()
  const { userId } = useStore()
  const [password, setPassword] = useState(''), [msg, setMsg] = useState('')
  if (!userId) return null
  async function save(e: React.FormEvent) {
    e.preventDefault()
    const { error } = await supabase.auth.updateUser({ password })
    setMsg(error ? error.message : t('Kata sandi diganti', 'Password changed'))
    if (!error) setPassword('')
  }
  return (
    <form className="card stack" onSubmit={save}><h3>{t('Ganti kata sandi', 'Change password')}</h3>
      <input type="password" placeholder={t('Kata sandi baru (minimal 8 karakter)', 'New password (8+ characters)')} value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} autoComplete="new-password" />
      {msg && <div className="notice">{msg}</div>}
      <button className="btn">{t('Simpan', 'Save')}</button>
    </form>
  )
}
