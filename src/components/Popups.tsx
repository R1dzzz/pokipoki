import { useEffect, useState } from 'react'
import { registerSW } from 'virtual:pwa-register'
import { rpc } from '../lib/supabase'
import { go } from '../lib/router'
import { useT } from '../lib/settings'
import { useStore } from '../lib/data'
import { refreshCounts, useCounts, type Mail } from '../lib/social'
import Sheet from './Sheet'

/** A new release is waiting: ask before reloading, and keep checking while the app stays open. */
export function UpdatePopup() {
  const t = useT()
  const [apply, setApply] = useState<(() => void) | null>(null)
  useEffect(() => {
    let timer: ReturnType<typeof setInterval>, check = () => {}
    const update = registerSW({
      immediate: true,
      onNeedRefresh: () => setApply(() => () => update(true)),
      onRegisteredSW: (_url, reg) => {
        if (!reg) return
        check = () => { if (document.visibilityState === 'visible' && navigator.onLine) reg.update().catch(() => {}) }
        timer = setInterval(check, 5 * 60_000)
        document.addEventListener('visibilitychange', check)
      },
    })
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', check) }
  }, [])
  if (!apply) return null
  return (
    <Sheet label={t('Versi baru tersedia', 'Update available')} onClose={() => setApply(null)}>
      <h2 className="center">{t('Versi baru tersedia', 'Update available')}</h2>
      <p className="center muted">{t('PokiPoki baru saja diperbarui. Perbarui sekarang biar fiturnya muncul.', 'PokiPoki has been updated. Refresh to get the new features.')}</p>
      <button className="btn primary big" onClick={apply}>{t('Perbarui sekarang', 'Update now')}</button>
      <button className="btn" onClick={() => setApply(null)}>{t('Nanti', 'Later')}</button>
    </Sheet>
  )
}

/** The newest unread announcement pops up once. */
export function NewsPopup() {
  const t = useT()
  const counts = useCounts()
  const { userId } = useStore()
  const [mail, setMail] = useState<Mail | null>(null)
  useEffect(() => {
    if (!userId) return setMail(null)
    let live = true
    rpc<Mail[]>('inbox').then((list) => live && setMail(list.find((m) => m.kind === 'news' && !m.seen) ?? null)).catch(() => {})
    return () => { live = false }
  }, [counts.mail, userId])
  if (!mail) return null
  const close = () => { setMail(null); rpc('read_mail', { p_id: mail.id }).then(refreshCounts).catch(() => {}) }
  return (
    <Sheet key={mail.id} label={mail.title} onClose={close}>
      <h2>{mail.title}</h2>
      {mail.body && <p className="prewrap">{mail.body}</p>}
      <button className="btn primary big" onClick={close}>{t('Oke', 'Got it')}</button>
      <button className="btn" onClick={() => { close(); go('/inbox') }}>{t('Buka kotak masuk', 'Open inbox')}</button>
    </Sheet>
  )
}
