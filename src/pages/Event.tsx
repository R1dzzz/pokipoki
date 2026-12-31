import { useState } from 'react'
import { rpc } from '../lib/supabase'
import { go } from '../lib/router'
import { useT } from '../lib/settings'
import { useStore } from '../lib/data'
import { refreshCounts, socialError, type Mail } from '../lib/social'
import { Page, Loading, ErrorBox, Empty, useAsync, errorText } from '../components/ui'
import Icon from '../components/Icon'
import Rewards from '../components/Rewards'
import { eventUrl, itemUrl } from '../lib/art'
import { CATALOG } from '../lib/catalog'

const CONFETTI = ['1f38a', '2728', '1f34a', '1f381', '1fa81', '2728', '1f38d', '1f389']

export default function Event({ mail }: { mail: string }) {
  const t = useT()
  const { refreshProfile } = useStore()
  const inbox = useAsync(() => rpc<Mail[]>('inbox'), [mail])
  const [stage, setStage] = useState<'closed' | 'opening' | 'open'>('closed')
  const [error, setError] = useState(''), [used, setUsed] = useState(false), [busy, setBusy] = useState(false)
  const m = inbox.data?.find((x) => String(x.id) === mail)

  const open = async () => {
    setError(''); setStage('opening')
    try {
      await Promise.all([rpc('claim_mail', { p_id: m!.id }), new Promise((r) => setTimeout(r, 900))])
      setStage('open'); refreshProfile(); refreshCounts(); inbox.reload()
    } catch (e) { setStage('closed'); setError(socialError(errorText(e), t)); inbox.reload() }
  }
  const wearAll = async () => {
    setBusy(true); setError('')
    try {
      for (const id of m!.items) if (CATALOG[id]) await rpc('equip', { p_kind: CATALOG[id].kind, p_id: id })
      await refreshProfile(); setUsed(true)
    } catch (e) { setError(socialError(errorText(e), t)) }
    setBusy(false)
  }
  if (!inbox.data) return <Page title="Event" back="/inbox">{inbox.error ? <ErrorBox error={inbox.error} retry={inbox.reload} /> : <Loading />}</Page>
  if (!m) return <Page title="Event" back="/inbox"><Empty icon="gift-duotone" title={t('Event sudah berakhir', 'This event has ended')} /></Page>
  const got = stage === 'open' || m.claimed

  return (
    <Page title={m.title} back="/inbox">
      <div className="event-art"><img src={eventUrl} alt={t('Ilustrasi domba tahun baru di depan Gunung Fuji', 'New Year sheep in front of Mount Fuji')} width={960} height={640} />
        {stage === 'open' && <div className="confetti" aria-hidden="true">{Array.from({ length: 24 }, (_, i) => <img key={i} src={itemUrl(CONFETTI[i % CONFETTI.length])} alt="" style={{ left: `${(i * 37) % 96}%`, animationDelay: `${(i % 8) * 90}ms`, width: 18 + (i % 4) * 7 }} />)}</div>}
      </div>
      {m.body && <p className="prewrap center">{m.body}</p>}
      {error && <ErrorBox error={error} />}
      {!got ? (<>
        <div className="gift-stage"><img className={`gift-box ${stage === 'opening' ? 'shake' : ''}`} src={itemUrl('1f381')} alt="" /></div>
        <button className="btn primary big" disabled={stage === 'opening'} onClick={open}><Icon name="gift-fill" /> {t('Buka hadiah', 'Open gift')}</button>
        {m.expires_at && <p className="muted small-text center">{t('Sampai', 'Until')} {new Date(m.expires_at).toLocaleDateString(t('id-ID', 'en-GB'), { day: 'numeric', month: 'long', year: 'numeric' })}</p>}
      </>) : (<>
        <h2 className="center">{t('Hadiahmu', 'Your gifts')}</h2>
        <Rewards diamonds={m.diamonds} items={m.items} />
        {m.items.length > 0 && <button className="btn primary big" disabled={busy || used} onClick={wearAll}><Icon name={used ? 'check' : 'smiley'} /> {used ? t('Sudah dipakai', 'Equipped') : t('Pakai semua sekarang', 'Wear it all now')}</button>}
        <button className="btn" onClick={() => go('/me')}>{t('Lihat profilku', 'See my profile')}</button>
      </>)}
    </Page>
  )
}
