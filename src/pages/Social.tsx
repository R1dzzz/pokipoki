import { useState } from 'react'
import { rpc } from '../lib/supabase'
import { go } from '../lib/router'
import { useT } from '../lib/settings'
import { useStore } from '../lib/data'
import { levelOf } from '../lib/types'
import { Page, Tabs, Empty, Loading, ErrorBox, useAsync, errorText } from '../components/ui'
import Avatar from '../components/Avatar'
import { battleError } from './Battle'
import { cosmeticName, itemUrl } from '../lib/art'
import Icon from '../components/Icon'
import { Gem, League, Name, useBadges } from '../components/Name'

export default function Social({ tab }: { tab: 'friends' | 'ranks' }) {
  return tab === 'friends' ? <Friends /> : <Ranks />
}

type Friend = { id: number; user_id: string; display_name: string; avatar: string; frame: string | null; accessory: string | null; title: string | null; xp: number; rating: number; status: string; incoming: boolean }

function Friends() {
  const t = useT()
  const { profile } = useStore()
  const friends = useAsync(() => rpc<Friend[]>('list_friends'))
  const [code, setCode] = useState(''), [msg, setMsg] = useState(''), [error, setError] = useState('')
  const badges = useBadges(friends.data?.map((f) => f.user_id) ?? [])
  const act = async (fn: () => Promise<unknown>) => { setError(''); try { await fn(); friends.reload() } catch (e) { setError(battleError(errorText(e), t)) } }
  const add = (e: React.FormEvent) => {
    e.preventDefault()
    act(async () => {
      const r = await rpc<string>('send_friend_request', { p_code: code })
      setMsg({ sent: t('Permintaan terkirim', 'Request sent'), accepted: t('Kalian sekarang berteman', 'You are now friends'), exists: t('Sudah terdaftar', 'Already added'), self: t('Itu kode Anda sendiri', 'That is your own code'), not_found: t('Kode tidak ditemukan', 'Code not found') }[r] ?? r)
      setCode('')
    })
  }
  return (
    <Page title={t('Teman', 'Friends')} back="/me">
      <div className="card row"><div className="grow"><small className="muted">{t('Kode teman Anda', 'Your friend code')}</small><h2 className="code">{profile?.friend_code}</h2></div>
        <button className="btn small" onClick={() => { navigator.clipboard?.writeText(profile!.friend_code).then(() => setMsg(t('Kode disalin', 'Code copied'))) }}>{t('Salin', 'Copy')}</button></div>
      <form className="row" onSubmit={add}><input className="grow" placeholder={t('Kode teman', 'Friend code')} value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} required maxLength={8} /><button className="btn primary">{t('Tambah', 'Add')}</button></form>
      {msg && <div className="notice">{msg}</div>}
      {error && <ErrorBox error={error} />}
      {friends.error ? <ErrorBox error={friends.error} retry={friends.reload} /> : !friends.data ? <Loading /> : friends.data.length === 0 ? <Empty icon="users-three-duotone" title={t('Belum ada teman', 'No friends yet')}>{t('Bagikan kode Anda.', 'Share your code.')}</Empty> :
        <ul className="list">{friends.data.map((f) => (
          <li key={f.id} className="card row">
            <Avatar id={f.avatar} frame={f.frame} accessory={f.accessory} photo={badges[f.user_id]?.photo} />
            <div className="grow"><b><Name verified={badges[f.user_id]?.verified}>{f.display_name}</Name></b><br /><small className="muted">{f.status === 'pending' ? (f.incoming ? t('ingin berteman', 'wants to be friends') : t('menunggu persetujuan', 'pending')) : <>Lv {levelOf(f.xp)} · <League rating={f.rating} /></>}</small></div>
            {f.status === 'pending' && f.incoming && <button className="btn small primary" aria-label={t('Terima', 'Accept')} onClick={() => act(() => rpc('respond_friend', { p_id: f.id, p_accept: true }))}><Icon name="check" /></button>}
            {f.status === 'accepted' && <button className="btn small primary" aria-label={t('Ajak battle', 'Invite to battle')} onClick={() => act(async () => go('/battle/' + (await rpc<string>('invite_friend', { p_friend: f.user_id }))))}><Icon name="sword" /></button>}
            <button className="icon-btn" aria-label="Remove" onClick={() => { if (f.status !== 'accepted' || confirm(t('Hapus teman?', 'Remove friend?'))) act(() => rpc('respond_friend', { p_id: f.id, p_accept: false })) }}><Icon name="x" /></button>
          </li>))}</ul>}
    </Page>
  )
}

type Rank = { rank: number; user_id: string; display_name: string; avatar: string; frame: string | null; accessory: string | null; title: string | null; score: number; is_me: boolean }
type Scope = 'weekly' | 'season' | 'all' | 'rating' | 'friends'

function Ranks() {
  const t = useT()
  const [scope, setScope] = useState<Scope>('weekly')
  const board = useAsync(() => rpc<Rank[]>('leaderboard', { p_scope: scope }), [scope])
  const badges = useBadges(board.data?.map((r) => r.user_id) ?? [])
  return (
    <Page title={t('Peringkat', 'Leaderboard')} back="/">
      <Tabs value={scope} onChange={setScope} items={[['weekly', t('Minggu', 'Week')], ['season', t('Musim', 'Season')], ['all', t('Total', 'All')], ['rating', 'Ranked'], ['friends', t('Teman', 'Friends')]]} />
      {board.error ? <ErrorBox error={board.error} retry={board.reload} /> : !board.data ? <Loading /> : board.data.length === 0 ? <Empty icon="ranking-duotone" title={t('Belum ada skor', 'No scores yet')} /> :
        <ol className="list">{board.data.map((r) => (
          <li key={r.user_id} className={`card row ${r.is_me ? 'me' : ''}`}>
            <b className="rank">{r.rank <= 3 ? <img src={itemUrl(['1f947', '1f948', '1f949'][r.rank - 1])} width={30} height={30} alt={String(r.rank)} /> : r.rank}</b>
            <Avatar id={r.avatar} frame={r.frame} accessory={r.accessory} photo={badges[r.user_id]?.photo} size={46} />
            <div className="grow"><b><Name verified={badges[r.user_id]?.verified}>{r.display_name}</Name></b>{r.title && <><br /><small className="muted">{cosmeticName(r.title, t)}</small></>}</div>
            <b>{r.score}</b>{scope !== 'rating' && <Gem />}
          </li>))}</ol>}
    </Page>
  )
}
