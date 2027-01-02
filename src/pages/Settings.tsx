import { useEffect, useState } from 'react'
import { useSettings, useT, type Settings } from '../lib/settings'
import { THEMES } from '../lib/themes'
import Icon from '../components/Icon'
import { Page } from '../components/ui'
import { useStore } from '../lib/data'
import { rpc, supabase } from '../lib/supabase'
import PushToggle from '../components/PushToggle'

type InstallEvent = Event & { prompt: () => Promise<void> }
let installEvent: InstallEvent | null = null
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvent = e as InstallEvent })

export default function SettingsPage() {
  const t = useT()
  const { settings: s, set } = useSettings()
  const signedIn = !!useStore().userId
  const [canInstall, setCanInstall] = useState(!!installEvent)
  useEffect(() => { const h = () => setTimeout(() => setCanInstall(true)); addEventListener('beforeinstallprompt', h); return () => removeEventListener('beforeinstallprompt', h) }, [])
  const select = <K extends keyof Settings>(key: K, items: [Settings[K], string][]) => (
    <div className="tabs">{items.map(([v, label]) => <button key={String(v)} className={s[key] === v ? 'on' : ''} onClick={() => set({ [key]: v })}>{label}</button>)}</div>
  )
  return (
    <Page title={t('Pengaturan', 'Settings')} back="/">
      <section className="card stack"><h3>{t('Tema', 'Theme')}</h3>
        {select('mode', [['dark', t('Gelap', 'Dark')], ['light', t('Terang', 'Light')]])}
        <div className="themes">{Object.entries(THEMES).map(([key, theme]) => {
          const c = theme[s.mode]
          return <button key={key} className={s.palette === key ? 'on' : ''} aria-pressed={s.palette === key} onClick={() => set({ palette: key, accent: '' })} style={{ background: c[0], color: c[4], borderColor: c[3] }}>
            <span className="theme-demo" style={{ background: c[1], borderColor: c[3] }}><i style={{ background: c[6] }} /><i style={{ background: c[5] }} /></span>
            <small>{theme.name}</small>
          </button>
        })}</div>
        <div className="row between"><span>{t('Warna aksen sendiri', 'Custom accent')}</span>
          <span className="row">{s.accent && <button className="btn small" onClick={() => set({ accent: '' })}>{t('Ikuti tema', 'Theme default')}</button>}
            <label className="custom" title={t('Warna sendiri', 'Custom color')}><Icon name="palette" size={22} /><input type="color" value={s.accent || THEMES[s.palette]?.[s.mode][6] || '#c6f24e'} onChange={(e) => set({ accent: e.target.value })} /></label></span></div>
      </section>
      <section className="card stack"><h3>{t('Tampilan', 'Appearance')}</h3>
        <label>{t('Gaya permukaan', 'Surface style')}</label>
        {select('surface', [['solid', 'Solid'], ['glass', t('Kaca', 'Glass')], ['liquid', 'Liquid Glass']])}
        {s.surface !== 'solid' && <p className="muted small-text">{t('Kalau HP terasa berat, pilih Solid.', 'If your phone feels slow, choose Solid.')}</p>}
        <label className="check"><input type="checkbox" checked={s.wallpaper} onChange={(e) => set({ wallpaper: e.target.checked })} />{t('Pakai latar koleksi sebagai wallpaper aplikasi', 'Use my collection background as app wallpaper')}</label>
        <label>{t('Ukuran teks', 'Text size')}</label>
        {select('textSize', [['sm', t('Kecil', 'Small')], ['md', t('Sedang', 'Medium')], ['lg', t('Besar', 'Large')]])}
        <label>{t('Animasi', 'Animation')}</label>
        {select('motion', [['full', 'Full'], ['balanced', 'Balanced'], ['reduced', 'Reduced'], ['off', 'Off']])}
        <label>{t('Efek koleksi (bingkai, border, latar)', 'Collection effects (frames, borders, scenes)')}</label>
        {select('fx', [['full', t('Penuh', 'Full')], ['lite', t('Ringan', 'Light')], ['off', t('Mati', 'Off')]])}
        <p className="muted small-text">{s.motion === 'off' || s.motion === 'reduced' ? t('Efek mati karena animasi di atas diatur Reduced atau Off.', 'Effects are off because animation above is Reduced or Off.') : t('HP terasa berat? Pilih Ringan (tanpa partikel) atau Mati.', 'Phone feels slow? Choose Light (no particles) or Off.')}</p>
        <label className="check"><input type="checkbox" checked={s.haptics} onChange={(e) => set({ haptics: e.target.checked })} />{t('Getar saat menilai kartu', 'Vibrate when rating cards')}</label>
        <label>{t('Bahasa antarmuka', 'Interface language')}</label>
        {select('lang', [['id', 'Indonesia'], ['en', 'English']])}
      </section>
      <section className="card stack"><h3>{t('Belajar', 'Study')}</h3>
        <label className="check"><input type="checkbox" checked={s.furigana} onChange={(e) => set({ furigana: e.target.checked })} />Furigana</label>
        <label className="check"><input type="checkbox" checked={s.romaji} onChange={(e) => set({ romaji: e.target.checked })} />Romaji</label>
        <label>{t('Kartu baru per hari', 'New cards per day')}: <b>{s.newPerDay}</b><input type="range" min={0} max={50} step={5} value={s.newPerDay} onChange={(e) => set({ newPerDay: Number(e.target.value) })} /></label>
        <label>{t('Kecepatan suara', 'Voice speed')}: <b>{s.rate}×</b><input type="range" min={0.5} max={1.3} step={0.1} value={s.rate} onChange={(e) => set({ rate: Number(e.target.value) })} /></label>
      </section>
      {signedIn && <section className="card stack"><h3>{t('Notifikasi', 'Notifications')}</h3><PushToggle /></section>}
      {signedIn && <Privacy />}
      <Password />
      <section className="card stack"><h3>{t('Pasang aplikasi', 'Install app')}</h3>
        {canInstall && installEvent ? <button className="btn primary" onClick={() => installEvent!.prompt().then(() => { installEvent = null; setCanInstall(false) })}><Icon name="download-simple" /> {t('Pasang PokiPoki', 'Install PokiPoki')}</button>
          : <p className="muted small-text">{t('Di Chrome Android: menu titik tiga → “Tambahkan ke layar utama” / “Instal aplikasi”.', 'In Chrome on Android: menu titik tiga → “Add to Home screen” / “Install app”.')}</p>}
      </section>
    </Page>
  )
}

function Privacy() {
  const t = useT()
  const [shown, setShown] = useState<boolean>()
  useEffect(() => { rpc<boolean>('my_presence_hidden').then((h) => setShown(!h)).catch(() => {}) }, [])
  const change = (on: boolean) => { setShown(on); rpc('set_presence_hidden', { p_on: !on }).catch(() => setShown(!on)) }
  return (
    <section className="card stack"><h3>{t('Privasi', 'Privacy')}</h3>
      <label className="check"><input type="checkbox" disabled={shown === undefined} checked={shown ?? true} onChange={(e) => change(e.target.checked)} />{t('Tampilkan status online ke teman', 'Show my online status to friends')}</label>
    </section>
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
