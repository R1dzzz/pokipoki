import { useState } from 'react'
import { rpc } from '../lib/supabase'
import { go } from '../lib/router'
import { useT } from '../lib/settings'
import { useStore } from '../lib/data'
import { levelOf } from '../lib/types'
import { refreshCounts, socialError, type FullUser } from '../lib/social'
import { Page, Loading, ErrorBox, useAsync, errorText } from '../components/ui'
import Showcase from '../components/Showcase'
import Icon from '../components/Icon'
import { League, Name } from '../components/Name'
import { battleError } from './Battle'
import { presenceText, useFriendsPresence } from '../lib/presence'

export default function Profile({ who }: { who: string }) {
  const t = useT()
  const { profile: me } = useStore()
  const user = useAsync(() => rpc<FullUser>('get_user', { p_ref: who }), [who])
  const [error, setError] = useState(''), [busy, setBusy] = useState(false), [copied, setCopied] = useState(false)
  const u = user.data?.id === who || user.data?.uid === who ? user.data : undefined
  const presence = useFriendsPresence()
  const canGift = !!me && (!!me.is_owner || (me.role === 'admin' && !!me.can_gift))

  const act = async (fn: () => Promise<unknown>) => {
    setBusy(true); setError('')
    try { await fn(); user.reload(); refreshCounts() } catch (e) { setError(battleError(socialError(errorText(e), t), t)) }
    setBusy(false)
  }
  if (user.error) return <Page title={t('Profil', 'Profile')} back="/friends"><ErrorBox error={socialError(user.error, t)} retry={user.reload} /></Page>
  if (!u) return <Page title={t('Profil', 'Profile')} back="/friends"><Loading /></Page>
  const f = u.friendship

  return (
    <Page title={t('Profil', 'Profile')} back="/friends">
      <Showcase profile={u}><h2><Name verified={u.verified}>{u.display_name}</Name></h2></Showcase>
      {presence[u.id] && <p className={`center small-text status ${presence[u.id].online ? 'on' : 'muted'}`}>{presenceText(presence[u.id], t)}</p>}
      <div className="row center"><button className="uid" onClick={() => navigator.clipboard?.writeText(u.uid).then(() => setCopied(true))}>UID <b>{u.uid}</b> <Icon name={copied ? 'check' : 'copy'} size={16} /></button></div>
      <div className="stats3 card"><div><b>{levelOf(u.xp)}</b><small>Level</small></div><div><b>{u.best_streak}</b><small>{t('Streak terbaik', 'Best streak')}</small></div><div><b><League rating={u.rating} /></b><small>Liga</small></div></div>
      <p className="center muted small-text">{u.friends} {t('teman', 'friends')} · {t('bergabung', 'joined')} {new Date(u.created_at).toLocaleDateString(t('id-ID', 'en-GB'), { month: 'long', year: 'numeric' })}</p>
      {error && <ErrorBox error={error} />}
      {u.is_me ? <button className="btn primary big" onClick={() => go('/me')}>{t('Ubah profil saya', 'Edit my profile')}</button> : u.blocked ? (
        <button className="btn big" disabled={busy} onClick={() => act(() => rpc('block_user', { p_id: u.id, p_on: false }))}><Icon name="prohibit" /> {t('Buka blokir', 'Unblock')}</button>
      ) : (<>
        {!f && <button className="btn primary big" disabled={busy} onClick={() => act(() => rpc('send_friend_request', { p_code: u.uid }))}><Icon name="user-plus" /> {t('Tambah teman', 'Add friend')}</button>}
        {f?.status === 'pending' && f.incoming && <button className="btn primary big" disabled={busy} onClick={() => act(() => rpc('respond_friend', { p_id: f.id, p_accept: true }))}><Icon name="check" /> {t('Terima pertemanan', 'Accept request')}</button>}
        {f?.status === 'pending' && !f.incoming && <button className="btn big" disabled><Icon name="user-plus" /> {t('Menunggu persetujuan', 'Request sent')}</button>}
        <div className="row wrap">
          <button className="btn grow" onClick={() => go('/chat/' + u.id)}><Icon name="chat-circle-dots" /> Chat</button>
          {f?.status === 'accepted' && <button className="btn grow" disabled={busy} onClick={() => act(async () => go('/battle/' + (await rpc<string>('invite_friend', { p_friend: u.id }))))}><Icon name="sword" /> Battle</button>}
          {canGift && <button className="btn grow" onClick={() => go('/admin/gift-' + u.id)}><Icon name="gift" /> {t('Hadiah', 'Gift')}</button>}
        </div>
        <div className="row center wrap">
          {f && <button className="btn small" disabled={busy} onClick={() => confirm(t('Hapus pertemanan?', 'Remove this friendship?')) && act(() => rpc('respond_friend', { p_id: f.id, p_accept: false }))}><Icon name="user-minus" size={17} /> {f.status === 'accepted' ? t('Hapus teman', 'Unfriend') : t('Batalkan', 'Cancel')}</button>}
          <button className="btn small danger" disabled={busy} onClick={() => confirm(t(`Blokir ${u.display_name}? Kalian tidak bisa saling kirim pesan.`, `Block ${u.display_name}? You will not be able to message each other.`)) && act(() => rpc('block_user', { p_id: u.id, p_on: true }))}><Icon name="prohibit" size={17} /> {t('Blokir', 'Block')}</button>
        </div>
      </>)}
      {!u.is_me && canGift && u.blocked && <button className="btn" onClick={() => go('/admin/gift-' + u.id)}><Icon name="gift" /> {t('Kirim hadiah', 'Gift')}</button>}
    </Page>
  )
}
