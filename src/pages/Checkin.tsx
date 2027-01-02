import { useState } from 'react'
import { rpc } from '../lib/supabase'
import { useT } from '../lib/settings'
import { useStore } from '../lib/data'
import { CATALOG } from '../lib/catalog'
import { cosmeticName, itemUrl, GEM } from '../lib/art'
import { Page, Loading, ErrorBox, useAsync, errorText } from '../components/ui'
import Rewards, { ItemArt } from '../components/Rewards'
import Sheet from '../components/Sheet'
import { ShareSheet } from '../components/Share'
import Icon from '../components/Icon'
import { Gem } from '../components/Name'
import type { CheckinState } from '../components/CheckinCard'

export default function Checkin() {
  const t = useT()
  const { refreshProfile } = useStore()
  const state = useAsync(() => rpc<CheckinState>('checkin_state'))
  const [busy, setBusy] = useState(false), [error, setError] = useState('')
  const [won, setWon] = useState<{ step: number; diamonds: number; item: string | null } | null>(null)

  const [sharing, setSharing] = useState<string | null>(null)

  const claim = async () => {
    setBusy(true); setError('')
    try { setWon(await rpc('claim_checkin')); await refreshProfile(); state.reload() }
    catch (e) {
      const m = errorText(e)
      setError(/already_claimed/.test(m) ? t('Hadiah hari ini sudah diklaim.', 'Today’s reward is already claimed.') : m)
      state.reload()
    }
    setBusy(false)
  }
  const s = state.data
  return (
    <Page title={t('Check-in harian', 'Daily check-in')} back="/">
      {error && <ErrorBox error={error} />}
      {state.error ? <ErrorBox error={state.error} retry={state.reload} /> : !s ? <Loading /> : <>
        <ol className="calendar">{s.rewards.map((r) => {
          const today = r.step === s.step && !s.claimed_today
          return (
            <li key={r.step} className={`${r.claimed ? 'claimed' : ''} ${today ? 'today' : ''} ${r.step === 7 ? 'special' : ''}`}>
              <small>{r.step === 7 ? t('Hari 7 · Spesial', 'Day 7 · Special') : `${t('Hari', 'Day')} ${r.step}`}</small>
              <span className="item-art">{r.item && CATALOG[r.item] ? <ItemArt id={r.item} /> : <img className="art-item" src={itemUrl(GEM)} alt="" />}</span>
              {r.item && CATALOG[r.item] && <b>{cosmeticName(r.item, t)}</b>}
              {r.diamonds > 0 && <span className="diamonds"><Gem size={14} />{r.diamonds}</span>}
              {r.claimed && <span className="tick" aria-label={t('Sudah diklaim', 'Claimed')}><Icon name="check-circle-fill" size={22} /></span>}
            </li>)
        })}</ol>
        <button className="btn primary big" disabled={busy || s.claimed_today} onClick={claim}>{s.claimed_today ? <><Icon name="check" /> {t('Sudah klaim hari ini', 'Claimed today')}</> : <><Icon name="gift-fill" /> {t('Klaim hadiah hari', 'Claim day')} {s.step}</>}</button>
        <p className="muted small-text center">{t('Satu klaim per hari, ganti hari pukul 00.00 WIB. Kalau ada hari terlewat, kalendernya tidak mengulang dari awal. Setelah hari ke-7, mulai putaran baru. Barang yang sudah kamu punya diganti diamond.', 'One claim a day; the day turns at 00:00 WIB. Missing a day does not reset the card. A new round starts after day 7. Items you already own become diamonds.')}</p>
      </>}
      {won && <Sheet label={t('Hadiah diterima', 'Reward received')} onClose={() => setWon(null)}>
        <h2 className="center">{t('Hadiah hari ke', 'Day')} {won.step}{t('', ' reward')}</h2>
        <Rewards diamonds={won.diamonds} items={won.item ? [won.item] : []} />
        {won.item && <p className="muted small-text center">{t('Pakai barangnya lewat Profil → Koleksi.', 'Wear it from Profile → Collection.')}</p>}
        {won.item && CATALOG[won.item] && <button className="btn" onClick={() => { setSharing(won.item); setWon(null) }}><Icon name="share-network" /> {t('Pamerkan ke chat', 'Show it in chat')}</button>}
        <button className="btn primary big" onClick={() => setWon(null)}>{t('Oke', 'OK')}</button>
      </Sheet>}
      {sharing && <ShareSheet pick={{ ref: sharing, share: { kind: 'item', id: sharing } }} onClose={() => setSharing(null)} />}
    </Page>
  )
}
