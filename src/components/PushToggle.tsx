import { useEffect, useState } from 'react'
import { useT } from '../lib/settings'
import { disablePush, enablePush, pushState, type PushState } from '../lib/push'
import Icon from './Icon'

/** Turns phone notifications on or off. `onlyOff` hides itself once there is nothing to do. */
export default function PushToggle({ onlyOff }: { onlyOff?: boolean }) {
  const t = useT()
  const [state, setState] = useState<PushState | null>(null)
  const [busy, setBusy] = useState(false), [failed, setFailed] = useState(false)
  useEffect(() => { pushState().then(setState).catch(() => setState('unsupported')) }, [])
  if (!state || (onlyOff && state !== 'off')) return null
  if (state === 'unsupported') return <p className="muted small-text">{t('Browser ini belum mendukung notifikasi. Di iPhone, pasang dulu ke layar utama.', 'This browser does not support notifications. On iPhone, add the app to the home screen first.')}</p>
  if (state === 'denied') return <p className="muted small-text">{t('Notifikasi diblokir. Izinkan lewat pengaturan situs di browser, lalu buka lagi.', 'Notifications are blocked. Allow them in your browser site settings, then reopen.')}</p>
  const tap = async () => {
    setBusy(true); setFailed(false)
    try { setState(await (state === 'on' ? disablePush() : enablePush())) } catch { setFailed(true) }
    setBusy(false)
  }
  return (
    <>
      <button type="button" className={`btn ${state === 'off' ? 'primary' : ''}`} disabled={busy} onClick={tap}><Icon name="bell-duotone" size={18} /> {state === 'on' ? t('Matikan notifikasi HP', 'Turn off phone notifications') : t('Aktifkan notifikasi HP', 'Turn on phone notifications')}</button>
      {failed && <p className="muted small-text center">{t('Belum berhasil. Coba lagi sebentar lagi.', 'That did not work. Try again shortly.')}</p>}
    </>
  )
}
