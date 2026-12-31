import { useEffect, useRef, useState, type ReactNode } from 'react'
import { rpc } from '../lib/supabase'
import { go } from '../lib/router'
import { readJSON, useSettings, useT, writeJSON } from '../lib/settings'
import { useStore } from '../lib/data'
import { useCounts, type Mail } from '../lib/social'
import { eventUrl, itemUrl } from '../lib/art'
import Icon from './Icon'
import Fireworks from './Fireworks'

/**
 * Full-screen greeting while the New Year gift is open: the inbox only lists mail between its
 * start and end time, so the popup follows the gift's schedule. Shown once per account on a device.
 */
export default function NewYear({ children }: { children: ReactNode }) {
  const counts = useCounts()
  const { userId } = useStore()
  const [mail, setMail] = useState<Mail | null>(null)
  const [wake, setWake] = useState(0)
  useEffect(() => {
    const tick = () => document.visibilityState === 'visible' && setWake((n) => n + 1)
    const timer = setInterval(tick, 30_000)
    document.addEventListener('visibilitychange', tick)
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', tick) }
  }, [])
  const key = `pp_newyear_${userId}`
  useEffect(() => {
    if (!userId) return setMail(null)
    let live = true
    rpc<Mail[]>('inbox').then((list) => {
      const m = list.find((x) => x.kind === 'event' && x.items.includes('ev_hitsuji') && !x.claimed)
      if (live) setMail(m && readJSON<number>(key, 0) !== m.id ? m : null)
    }).catch(() => {})
    return () => { live = false }
  }, [counts.mail, userId, wake, key])
  if (!mail) return <>{children}</>
  const close = () => { writeJSON(key, mail.id); setMail(null) }
  return <Celebration text={mail.body} onClose={close} onClaim={() => { close(); go('/event/' + mail.id) }} />
}

export function Celebration({ text, onClose, onClaim }: { text: string; onClose: () => void; onClaim: () => void }) {
  const t = useT()
  const { motion } = useSettings().settings
  const ref = useRef<HTMLDialogElement>(null)
  // the canvas only has a size once the dialog is open, so it mounts afterwards
  const [shown, setShown] = useState(false)
  useEffect(() => { if (!ref.current?.open) ref.current?.showModal(); setShown(true) }, [])
  return (
    <dialog ref={ref} className="newyear" aria-label={t('Selamat Tahun Baru 2027', 'Happy New Year 2027')} onClose={onClose}>
      {shown && <Fireworks still={motion === 'off' || motion === 'reduced'} />}
      <div className="ny-body">
        <p className="ny-jp" lang="ja">あけましておめでとう</p>
        <img className="ny-sheep" src={itemUrl('1f40f')} width={132} height={132} alt="" />
        <h2>{t('Selamat Tahun Baru', 'Happy New Year')}<span>2027</span></h2>
        <img className="ny-art" src={eventUrl} width={960} height={640} alt="" />
        <p className="ny-text">{text || t('Semoga tahun domba ini penuh semangat belajar.', 'May the Year of the Sheep be full of good study.')}</p>
        <button className="btn primary big" autoFocus onClick={onClaim}><Icon name="gift-fill" /> {t('Ambil hadiah 2027', 'Claim the 2027 gift')}</button>
        <button className="btn ny-later" onClick={onClose}>{t('Nanti', 'Later')}</button>
      </div>
    </dialog>
  )
}
