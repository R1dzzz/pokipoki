import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { rpc, supabase } from '../lib/supabase'
import { go } from '../lib/router'
import { useT } from '../lib/settings'
import { useStore } from '../lib/data'
import { refreshCounts, socialError, type FullUser } from '../lib/social'
import { Page, Loading, ErrorBox, Empty, useAsync, errorText } from '../components/ui'
import Avatar from '../components/Avatar'
import Icon from '../components/Icon'
import Sheet from '../components/Sheet'
import PushToggle from '../components/PushToggle'
import { Name } from '../components/Name'
import Ticks from '../components/Ticks'
import ShareCard, { type Share } from '../components/ShareCard'
import { AttachSheet } from '../components/Share'
import { presenceText, useFriendsPresence } from '../lib/presence'

type Msg = { id: number; sender: string; display_name: string; avatar: string; frame: string | null; accessory: string | null; photo: string | null; verified: boolean; body: string; deleted: boolean; created_at: string; mine: boolean; reply_to?: number | null; reply_name?: string | null; reply_body?: string | null; share?: Share | null }
type Thread = { peer: string; display_name: string; avatar: string; frame: string | null; accessory: string | null; photo: string | null; verified: boolean; body: string; created_at: string; unread: number }

export default function Chat({ room }: { room: string }) {
  return room ? <Room key={room} peer={room === 'global' ? null : room} /> : <Threads />
}

const clock = (iso: string) => {
  const d = new Date(iso)
  return d.toDateString() === new Date().toDateString() ? d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) : d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })
}

/** Refetch on realtime changes, with a slow poll in case the socket drops. */
function useLive(load: () => void, every: number) {
  useEffect(() => {
    load()
    const channel = supabase.channel('chat-' + Math.random().toString(36).slice(2))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'messages' }, () => load()).subscribe()
    const visible = () => { if (document.visibilityState === 'visible') load() }
    const timer = setInterval(visible, every)
    document.addEventListener('visibilitychange', visible)
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', visible); supabase.removeChannel(channel) }
  }, [load, every])
}

function Threads() {
  const t = useT()
  const [list, setList] = useState<Thread[]>(), [error, setError] = useState('')
  const [receipts, setReceipts] = useState<Record<string, { mine: boolean; read: boolean }>>({})
  const presence = useFriendsPresence()
  const load = useCallback(() => {
    rpc<Thread[]>('chat_threads').then((r) => { setList(r); setError('') }).catch((e) => setError(errorText(e)))
    rpc<typeof receipts>('chat_receipts').then(setReceipts).catch(() => {})
    refreshCounts()
  }, [])
  useLive(load, 8000)
  return (
    <Page title="Chat" back="/" action={<button className="icon-btn" aria-label={t('Cari orang', 'Find people')} onClick={() => go('/friends')}><Icon name="user-circle-plus" /></button>}>
      <button className="card row room-global" onClick={() => go('/chat/global')}>
        <span className="round"><Icon name="chats-circle-duotone" size={28} /></span>
        <span className="grow thread"><b>{t('Obrolan global', 'Global chat')}</b><small className="muted">{t('Ngobrol dengan semua pengguna', 'Talk with everyone')}</small></span>
        <Icon name="arrow-right" />
      </button>
      <PushToggle onlyOff />
      <h3>{t('Pesan pribadi', 'Direct messages')}</h3>
      {error && <ErrorBox error={error} retry={load} />}
      {!list ? <Loading /> : list.length === 0 ? <Empty icon="chat-circle-dots-duotone" title={t('Belum ada pesan', 'No messages yet')}>{t('Buka profil seseorang lalu tekan Chat.', 'Open someone’s profile and tap Chat.')}</Empty> :
        <ul className="list">{list.map((m) => (
          <li key={m.peer}><button className="card row wide" onClick={() => go('/chat/' + m.peer)}>
            <Avatar id={m.avatar} frame={m.frame} accessory={m.accessory} photo={m.photo} size={46} online={presence[m.peer]?.online} />
            <span className="grow thread"><b><Name verified={m.verified}>{m.display_name}</Name></b><small className="muted">{m.body && receipts[m.peer]?.mine && <Ticks read={receipts[m.peer].read} />}{m.body || t('Pesan dihapus', 'Message deleted')}</small></span>
            <span className="thread-meta"><small className="muted">{clock(m.created_at)}</small>{m.unread > 0 && <i className="count">{m.unread}</i>}</span>
          </button></li>))}</ul>}
    </Page>
  )
}

function Room({ peer }: { peer: string | null }) {
  const t = useT()
  const { profile } = useStore()
  const other = useAsync(async () => peer ? rpc<FullUser>('get_user', { p_ref: peer }) : null, [peer])
  const [list, setList] = useState<Msg[]>()
  const [text, setText] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false), [note, setNote] = useState('')
  const [pick, setPick] = useState<Msg | null>(null)
  const [reply, setReply] = useState<Msg | null>(null)
  const [readUpto, setReadUpto] = useState(0), [attach, setAttach] = useState(false)
  const presence = useFriendsPresence()
  const status = peer ? presence[peer] : undefined
  const input = useRef<HTMLInputElement>(null)
  const swipe = useRef<{ x: number; y: number; el: HTMLElement; msg: Msg; dx: number } | null>(null)
  const swiped = useRef(false)
  const answer = (m: Msg) => { setPick(null); setReply(m); input.current?.focus() }
  // swipe a bubble to the right to reply, as in other messengers
  const drag = {
    down: (e: React.PointerEvent<HTMLElement>, msg: Msg) => { swiped.current = false; if (!msg.deleted) swipe.current = { x: e.clientX, y: e.clientY, el: e.currentTarget, msg, dx: 0 } },
    move: (e: React.PointerEvent) => {
      const s = swipe.current
      if (!s) return
      const dx = e.clientX - s.x
      if (Math.abs(e.clientY - s.y) > 30 && s.dx < 12) { swipe.current = null; s.el.style.transform = ''; return }
      s.dx = Math.max(0, Math.min(80, dx)); s.el.style.transform = `translateX(${s.dx}px)`
      if (s.dx > 10) swiped.current = true
    },
    end: () => {
      const s = swipe.current
      swipe.current = null
      if (!s) return
      s.el.style.transform = ''
      if (s.dx >= 55) answer(s.msg)
    },
  }
  const jump = (id: number) => {
    const el = document.getElementById('msg-' + id)
    if (!el) return
    el.scrollIntoView({ block: 'center', behavior: 'smooth' })
    el.classList.remove('flashing'); void el.offsetWidth; el.classList.add('flashing')
  }
  const end = useRef<HTMLDivElement>(null)
  const last = useRef(0)

  const load = useCallback(() => {
    if (peer) rpc<number>('chat_read_upto', { p_peer: peer }).then(setReadUpto).catch(() => {})
    rpc<Msg[]>('chat_room', { p_peer: peer }).then((r) => {
      setList(r)
      // only count it as read while the chat is really on screen
      if (peer && document.visibilityState === 'visible' && r.some((m) => !m.mine)) rpc('mark_read', { p_peer: peer }).then(refreshCounts).catch(() => {})
    }).catch((e) => setError(socialError(errorText(e), t)))
  }, [peer]) // eslint-disable-line
  useLive(load, 4000)

  // follow new messages, but leave the reader alone when they scrolled up to older ones
  useLayoutEffect(() => {
    const newest = list?.at(-1)
    if (!newest || newest.id === last.current) return
    const nearBottom = document.documentElement.scrollHeight - scrollY - innerHeight < 220
    if (!last.current || nearBottom || newest.mine) end.current?.scrollIntoView({ block: 'end' })
    last.current = newest.id
  }, [list])

  const send = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!text.trim() || busy) return
    setBusy(true); setError('')
    try { await rpc('send_message', { p_to: peer, p_body: text, ...(reply && { p_reply: reply.id }) }); setText(''); setReply(null); load() } catch (e) { setError(socialError(errorText(e), t)) }
    setBusy(false)
  }
  const act = async (fn: () => Promise<unknown>, done: string) => {
    setPick(null); setError(''); setNote('')
    try { await fn(); setNote(done); load() } catch (e) { setError(socialError(errorText(e), t)) }
  }
  const title = !peer ? t('Obrolan global', 'Global chat') : other.data ? <button className="bare" onClick={() => go('/u/' + peer)}><Name verified={other.data.verified}>{other.data.display_name}</Name></button> : 'Chat'

  return (
    <main className="page room">
      <header className="page-head room-head">
        <button className="icon-btn" aria-label="Back" onClick={() => go('/chat')}><Icon name="arrow-left" /></button>
        <div className="grow"><h1>{title}</h1>{status && <p className={`small-text status ${status.online ? 'on' : 'muted'}`}>{presenceText(status, t)}</p>}{!peer && <p className="muted small-text">{t('Sopan, dan jangan bagikan data pribadi.', 'Be kind, and keep personal details private.')}</p>}</div>
      </header>
      {other.error && <ErrorBox error={socialError(other.error, t)} />}
      <ul className="msgs">
        {!list ? <Loading /> : list.length === 0 ? <Empty icon="chat-circle-dots-duotone" title={t('Belum ada pesan', 'No messages yet')}>{t('Mulai obrolannya.', 'Say hello.')}</Empty> : list.map((m, i) => (
          <li key={m.id} id={`msg-${m.id}`} className={`msg ${m.mine ? 'mine' : ''}`}>
            {!m.mine && !peer && <button className="bare msg-face" aria-label={m.display_name} onClick={() => go('/u/' + m.sender)} style={{ visibility: list[i - 1]?.sender === m.sender ? 'hidden' : 'visible' }}><Avatar id={m.avatar} frame={m.frame} accessory={m.accessory} photo={m.photo} size={34} /></button>}
            <button className={`bubble ${m.deleted ? 'gone' : ''}`} disabled={m.deleted} onClick={() => { if (!swiped.current) setPick(m) }}
              onPointerDown={(e) => drag.down(e, m)} onPointerMove={drag.move} onPointerUp={drag.end} onPointerCancel={drag.end}>
              {!m.mine && !peer && list[i - 1]?.sender !== m.sender && <b><Name verified={m.verified}>{m.display_name}</Name></b>}
              {m.reply_to && <span className="reply-quote" onClick={(e) => { e.stopPropagation(); jump(m.reply_to!) }}><strong>{m.reply_name}</strong><em>{m.reply_body || t('Pesan dihapus', 'Message deleted')}</em></span>}
              {m.share && !m.deleted ? <ShareCard share={m.share} /> : <span>{m.deleted ? t('Pesan dihapus', 'Message deleted') : m.body}</span>}
              <time>{clock(m.created_at)}{peer && m.mine && !m.deleted && <Ticks read={m.id <= readUpto} />}</time>
            </button>
          </li>))}
        <div ref={end} />
      </ul>
      <form className="composer" onSubmit={send}>
        {error && <ErrorBox error={error} />}
        {note && <div className="notice" role="status">{note}</div>}
        {reply && <div className="replying"><span className="reply-quote"><strong>{reply.mine ? t('Balas pesanmu', 'Replying to yourself') : reply.display_name}</strong><em>{reply.body}</em></span><button type="button" className="icon-btn" aria-label={t('Batal balas', 'Cancel reply')} onClick={() => setReply(null)}><Icon name="x" size={16} /></button></div>}
        <div className="row"><button type="button" className="icon-btn attach" aria-label={t('Bagikan koleksi atau kartu', 'Share an item or card')} onClick={() => setAttach(true)}><Icon name="plus" /></button><input ref={input} className="grow" value={text} onChange={(e) => { setText(e.target.value); setNote('') }} maxLength={500} placeholder={t('Tulis pesan…', 'Write a message…')} aria-label={t('Pesan', 'Message')} />
          <button className="btn primary send" disabled={busy || !text.trim()} aria-label={t('Kirim', 'Send')}><Icon name="paper-plane-right-fill" /></button></div>
      </form>
      {attach && <AttachSheet peer={peer} onClose={() => setAttach(false)} onSent={load} />}
      {pick && <Sheet label={t('Pilihan pesan', 'Message options')} onClose={() => setPick(null)}>
        <p className="quote">{pick.body}</p>
        <button className="btn" onClick={() => answer(pick)}><Icon name="arrow-left" /> {t('Balas', 'Reply')}</button>
        <button className="btn" onClick={() => { navigator.clipboard?.writeText(pick.body); setPick(null) }}><Icon name="copy" /> {t('Salin', 'Copy')}</button>
        {!pick.mine && <button className="btn" onClick={() => go('/u/' + pick.sender)}><Icon name="user-circle-duotone" /> {t('Lihat profil', 'View profile')}</button>}
        {(pick.mine || (!peer && profile?.role === 'admin')) && <button className="btn danger" onClick={() => act(() => rpc('delete_message', { p_id: pick.id }), t('Pesan dihapus', 'Message deleted'))}><Icon name="trash" /> {t('Hapus pesan', 'Delete message')}</button>}
        {!pick.mine && <button className="btn" onClick={() => act(() => rpc('report_message', { p_id: pick.id }), t('Laporan dikirim ke admin', 'Report sent to the admins'))}><Icon name="flag" /> {t('Laporkan', 'Report')}</button>}
        {!pick.mine && <button className="btn danger" onClick={() => confirm(t(`Blokir ${pick.display_name}?`, `Block ${pick.display_name}?`)) && act(() => rpc('block_user', { p_id: pick.sender, p_on: true }), t('Pengguna diblokir', 'User blocked'))}><Icon name="prohibit" /> {t('Blokir pengguna', 'Block user')}</button>}
        <button className="btn" onClick={() => setPick(null)}>{t('Tutup', 'Close')}</button>
      </Sheet>}
    </main>
  )
}
