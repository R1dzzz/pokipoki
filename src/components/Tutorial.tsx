import { useState } from 'react'
import { rpc } from '../lib/supabase'
import { useT } from '../lib/settings'
import { useStore } from '../lib/data'
import { itemUrl } from '../lib/art'
import Sheet from './Sheet'
import PushToggle from './PushToggle'

/** Shown once per account; replayable from the profile menu. */
export default function Tutorial({ onClose }: { onClose: () => void }) {
  const t = useT()
  const { refreshProfile } = useStore()
  const [step, setStep] = useState(0)
  const steps: [string, string, string][] = [
    ['1f44b', t('Selamat datang di PokiPoki', 'Welcome to PokiPoki'), t('Kenalan sebentar ya, cuma beberapa langkah. Bisa dilewati kapan saja.', 'A quick tour, just a few steps. Skip any time.')],
    ['1f4da', t('Mulai belajar', 'Start learning'), t('Di Beranda, tekan “Mulai” untuk kartu hari ini. Belum kenal huruf? Buka starter pack kana di tab Belajar.', 'On Home, tap “Start” for today’s cards. New to the letters? Open the kana starter pack in Learn.')],
    ['2694-fe0f', t('Latihan dan battle', 'Practice and battle'), t('Tab Latihan buat mengasah ingatan, tab Battle buat adu cepat. Kamu dapat diamond dari belajar.', 'Use Practice to sharpen memory and Battle to compete. Studying earns diamonds.')],
    ['1f4ac', t('Teman dan chat', 'Friends and chat'), t('Ikon amplop untuk kabar dan hadiah, ikon balon untuk chat. Cari teman lewat nama atau UID di Saya → Teman & chat.', 'The envelope holds news and gifts, the bubble is chat. Find friends by name or UID under Me → Friends & chat.')],
    ['1f381', t('Koleksi', 'Collection'), t('Semua avatar, bingkai, latar, aksesori, dan gelar ada di Saya → Koleksi. Tutorial ini bisa diulang di Saya → Lainnya.', 'Avatars, frames, scenes, extras and titles are in Me → Collection. Replay this tour from Me → More.')],
    ['1f4e2', t('Jangan sampai ketinggalan', 'Stay in the loop'), t('Nyalakan notifikasi supaya kabar fitur baru dan hadiah muncul di layar HP.', 'Turn on notifications so updates and gifts show on your phone.')],
  ]
  const [art, title, text] = steps[step]
  const last = step === steps.length - 1
  const done = () => { onClose(); rpc('finish_tutorial').then(refreshProfile).catch(() => {}) }
  return (
    <Sheet label={title} onClose={done}>
      <div className="tour" key={step}>
        <img src={itemUrl(art)} width={96} height={96} alt="" />
        <h2>{title}</h2>
        <p className="muted">{text}</p>
      </div>
      <div className="tour-dots" aria-label={`${step + 1}/${steps.length}`}>{steps.map((_, i) => <i key={i} className={i === step ? 'on' : ''} />)}</div>
      {last && <PushToggle />}
      <button className={`btn big ${last ? '' : 'primary'}`} onClick={() => (last ? done() : setStep(step + 1))}>{last ? t('Selesai', 'Done') : t('Lanjut', 'Next')}</button>
      {!last && <button className="btn" onClick={done}>{t('Lewati', 'Skip')}</button>}
    </Sheet>
  )
}
