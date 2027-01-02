import { useEffect, useState } from 'react'
import { rpc } from '../lib/supabase'
import { go } from '../lib/router'
import { useT } from '../lib/settings'
import { useStore } from '../lib/data'
import { levelOf } from '../lib/types'
import { Page, Tabs, Empty, Loading, ErrorBox, useAsync, errorText } from '../components/ui'
import Avatar from '../components/Avatar'
import UserRow from '../components/UserRow'
import Nameplate from '../components/Nameplate'
import { refreshCounts, type UserCard } from '../lib/social'
import { battleError } from './Battle'
import { cosmeticName, itemUrl } from '../lib/art'
import Icon from '../components/Icon'
import { Gem, League, Name, useBadges } from '../components/Name'
import { presenceText, useFriendsPresence } from '../lib/presence'

export default function Social({ tab }: { tab: 'friends' | 'ranks' }) {
  return tab === 'friends' ? <Friends /> : <Ranks />
}

type Friend = { id: number; user_id: string; display_name: string; avatar: string; frame: string | null; accessory: string | null; title: string | null; xp: number; rating: number; status: string; incoming: boolean }

function Friends() {
  const t = useT()
  const { profile } = useStore()
  const friends = useAsync(() => rpc<Friend[]>('list_friends'))
  const presence = useFriendsPresence()
  const [q, setQ] = useState(''), [found, setFound] = useState<UserCard[] | null>(null), [searching, setSearching] = useState(false)
  const [copied, setCopied] = useState(false), [error, setError] = useState('')
  const badges = useBadges([...(friends.data?.map((f) => f.user_id) ?? []), ...(found?.map((u) => u.id) ?? [])])
  const act = async (fn: () => Promise<unknown>) => { setError(''); try { await fn(); friends.reload(); refreshCounts() } catch (e) { setError(battleError(errorText(e), t)) } }

  // search as the person types, after a short pause
  useEffect(() => {
    const needle = q.trim()
    if (needle.length < 2) { setFound(null); setSearching(false); return }
    let live = true
    setSearching(true)
    const timer = setTimeout(() => rpc<UserCard[]>('search_users', { p_q: needle }).then((r) => { if (live) { setFound(r); setError('') } }).catch((e) => live && setError(errorText(e))).finally(() => live && setSearching(false)), 350)
    return () => { live = false; clearTimeout(timer) }
  }, [q])

  return (
    <Page title={t('Teman', 'Friends')} back="/me">
      <div className="card row"><div className="grow"><small className="muted">{t('UID kamu', 'Your UID')}</small><h2 className="code">{profile?.friend_code}</h2></div>
        <button className="btn small" onClick={() => navigator.clipboard?.writeText(profile!.friend_code).then(() => setCopied(true))}>{copied ? t('Tersalin', 'Copied') : t('Salin', 'Copy')}</button></div>
      <div className="search"><Icon name="magnifying-glass" /><input type="search" placeholder={t('Cari nama atau UID', 'Search a name or UID')} aria-label={t('Cari teman', 'Find people')} value={q} onChange={(e) => setQ(e.target.value)} maxLength={40} /></div>
      {error && <ErrorBox error={error} />}
      {q.trim().length >= 2 ? (
        searching && !found ? <Loading /> : !found?.length ? <Empty icon="magnifying-glass-duotone" title={t('Tidak ditemukan', 'No one found')}>{t('Periksa lagi nama atau UID-nya.', 'Check the name or UID.')}</Empty> :
          <ul className="list">{found.map((u) => <UserRow key={u.id} id={u.id} user={{ ...u, nameplate: badges[u.id]?.nameplate }} sub={<>UID {u.uid} · Lv {levelOf(u.xp)}</>} />)}</ul>
      ) : friends.error ? <ErrorBox error={friends.error} retry={friends.reload} /> : !friends.data ? <Loading /> : friends.data.length === 0 ? <Empty icon="users-three-duotone" title={t('Belum ada teman', 'No friends yet')}>{t('Cari nama atau bagikan UID-mu.', 'Search a name or share your UID.')}</Empty> :
        <ul className="list">{friends.data.map((f) => (
          <UserRow key={f.id} id={f.user_id} user={{ ...f, ...badges[f.user_id] }} online={presence[f.user_id]?.online} sub={f.status === 'pending' ? (f.incoming ? t('ingin berteman', 'wants to be friends') : t('menunggu persetujuan', 'pending')) : <>Lv {levelOf(f.xp)} · {presence[f.user_id] ? <span className={presence[f.user_id].online ? 'status on' : ''}>{presenceText(presence[f.user_id], t)}</span> : <League rating={f.rating} />}</>}>
            {f.status === 'pending' && f.incoming && <button className="btn small primary" aria-label={t('Terima', 'Accept')} onClick={() => act(() => rpc('respond_friend', { p_id: f.id, p_accept: true }))}><Icon name="check" /></button>}
            {f.status === 'accepted' && <button className="icon-btn" aria-label="Chat" onClick={() => go('/chat/' + f.user_id)}><Icon name="chat-circle-dots" /></button>}
            {f.status === 'accepted' && <button className="btn small primary" aria-label={t('Ajak battle', 'Invite to battle')} onClick={() => act(async () => go('/battle/' + (await rpc<string>('invite_friend', { p_friend: f.user_id }))))}><Icon name="sword" /></button>}
            {f.status === 'pending' && <button className="icon-btn" aria-label={t('Tolak', 'Decline')} onClick={() => act(() => rpc('respond_friend', { p_id: f.id, p_accept: false }))}><Icon name="x" /></button>}
          </UserRow>))}</ul>}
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
          <li key={r.user_id} className={`card row tappable ${r.is_me ? 'me' : ''}`} onClick={() => go('/u/' + r.user_id)}>
            <b className="rank">{r.rank <= 3 ? <img src={itemUrl(['1f947', '1f948', '1f949'][r.rank - 1])} width={30} height={30} alt={String(r.rank)} /> : r.rank}</b>
            <Avatar id={r.avatar} frame={r.frame} accessory={r.accessory} photo={badges[r.user_id]?.photo} size={46} />
            <div className="grow"><b><Nameplate id={badges[r.user_id]?.nameplate}><Name verified={badges[r.user_id]?.verified}>{r.display_name}</Name></Nameplate></b>{r.title && <small className="muted block">{cosmeticName(r.title, t)}</small>}</div>
            <b>{r.score}</b>{scope !== 'rating' && <Gem />}
          </li>))}</ol>}
    </Page>
  )
}
