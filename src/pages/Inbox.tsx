import { useState } from 'react'
import { rpc } from '../lib/supabase'
import { go } from '../lib/router'
import { useT } from '../lib/settings'
import { useStore } from '../lib/data'
import { hasReward, refreshCounts, socialError, type Mail } from '../lib/social'
import { Page, Loading, ErrorBox, Empty, useAsync, errorText } from '../components/ui'
import Icon from '../components/Icon'
import Sheet from '../components/Sheet'
import Rewards from '../components/Rewards'
import { itemUrl } from '../lib/art'
import PushToggle from '../components/PushToggle'

const ART = { news: '1f4e2', gift: '1f381', event: '1f38d' }

export default function Inbox() {
  const t = useT()
  const { refreshProfile } = useStore()
  const mail = useAsync(() => rpc<Mail[]>('inbox'))
  const [open, setOpen] = useState<number | null>(null)
  const [busy, setBusy] = useState(false), [error, setError] = useState('')
  const current = mail.data?.find((m) => m.id === open)

  const show = (m: Mail) => {
    setError('')
    if (!m.seen) rpc('read_mail', { p_id: m.id }).then(() => { mail.reload(); refreshCounts() }).catch(() => {})
    if (m.kind === 'event') go('/event/' + m.id); else setOpen(m.id)
  }
  const claim = async (m: Mail) => {
    setBusy(true); setError('')
    try { await rpc('claim_mail', { p_id: m.id }); await refreshProfile() } catch (e) { setError(socialError(errorText(e), t)) }
    mail.reload(); refreshCounts(); setBusy(false)
  }
  return (
    <Page title={t('Kotak masuk', 'Inbox')} back="/">
      <PushToggle onlyOff />
      {mail.error ? <ErrorBox error={mail.error} retry={mail.reload} /> : !mail.data ? <Loading /> : mail.data.length === 0 ? <Empty icon="envelope-duotone" title={t('Belum ada pesan', 'Nothing here yet')}>{t('Kabar fitur baru dan hadiah muncul di sini.', 'Updates and gifts show up here.')}</Empty> :
        <ul className="list">{mail.data.map((m) => (
          <li key={m.id}><button className={`card row wide mail ${m.seen ? '' : 'unseen'}`} onClick={() => show(m)}>
            <img src={itemUrl(ART[m.kind])} width={40} height={40} alt="" />
            <span className="grow thread"><b>{m.title}</b><small className="muted">{new Date(m.sent_at).toLocaleDateString(t('id-ID', 'en-GB'), { day: 'numeric', month: 'long' })}{m.body ? ' · ' + m.body : ''}</small></span>
            {hasReward(m) ? <span className={`badge ${m.claimed ? '' : 'hot'}`}>{m.claimed ? t('Diklaim', 'Claimed') : t('Klaim', 'Claim')}</span> : !m.seen && <i className="dot" />}
          </button></li>))}</ul>}
      {current && <Sheet label={current.title} onClose={() => setOpen(null)}>
        <h2>{current.title}</h2>
        {current.body && <p className="prewrap">{current.body}</p>}
        {hasReward(current) && <Rewards diamonds={current.diamonds} items={current.items} />}
        {current.expires_at && !current.claimed && hasReward(current) && <p className="muted small-text center">{t('Klaim sebelum', 'Claim before')} {new Date(current.expires_at).toLocaleString(t('id-ID', 'en-GB'), { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}</p>}
        {error && <ErrorBox error={error} />}
        {hasReward(current) && (current.claimed ? <button className="btn big" disabled><Icon name="check" /> {t('Sudah diklaim', 'Claimed')}</button>
          : <button className="btn primary big" disabled={busy} onClick={() => claim(current)}><Icon name="gift-fill" /> {t('Klaim hadiah', 'Claim gift')}</button>)}
        <button className="btn" onClick={() => setOpen(null)}>{t('Tutup', 'Close')}</button>
      </Sheet>}
    </Page>
  )
}
