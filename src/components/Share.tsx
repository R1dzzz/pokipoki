import { useState } from 'react'
import { rpc } from '../lib/supabase'
import { go } from '../lib/router'
import { useT } from '../lib/settings'
import { useStore } from '../lib/data'
import { CATALOG } from '../lib/catalog'
import { cosmeticName, RARITIES } from '../lib/art'
import { socialError } from '../lib/social'
import { Loading, ErrorBox, Tabs, useAsync, errorText } from './ui'
import Sheet from './Sheet'
import ShareCard, { type Share } from './ShareCard'
import Avatar from './Avatar'
import Icon from './Icon'
import { ItemArt } from './Rewards'

export type Pick = { ref: string; share: Share }

const shareError = (m: string, t: (a: string, b: string) => string) =>
  /not_studied/.test(m) ? t('Kartu ini belum pernah kamu pelajari.', 'You have not studied this card yet.')
    : /not_yours/.test(m) ? t('Koleksi ini belum kamu miliki.', 'You do not own this item.') : socialError(m, t)

const send = (to: string | null, pick: Pick, note: string) => rpc('share_to_chat', { p_to: to, p_kind: pick.share.kind, p_ref: pick.ref, p_note: note })

function Preview({ pick, note, setNote }: { pick: Pick; note: string; setNote: (v: string) => void }) {
  const t = useT()
  return (
    <>
      <div className="share-preview"><ShareCard share={pick.share} /></div>
      <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} placeholder={t('Tambah pesan (boleh kosong)', 'Add a message (optional)')} aria-label={t('Pesan', 'Message')} />
    </>
  )
}

type Friend = { user_id: string; display_name: string; avatar: string; frame: string | null; accessory: string | null; status: string }

/** From the collection or a study card: choose where to show it. */
export function ShareSheet({ pick, onClose }: { pick: Pick; onClose: () => void }) {
  const t = useT()
  const friends = useAsync(() => rpc<Friend[]>('list_friends'))
  const [note, setNote] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false)
  const to = async (peer: string | null) => {
    setBusy(true); setError('')
    try { await send(peer, pick, note); onClose(); go('/chat/' + (peer ?? 'global')) }
    catch (e) { setError(shareError(errorText(e), t)); setBusy(false) }
  }
  return (
    <Sheet label={t('Bagikan', 'Share')} onClose={onClose}>
      <h3>{t('Bagikan', 'Share')}</h3>
      <Preview pick={pick} note={note} setNote={setNote} />
      {error && <ErrorBox error={error} />}
      <button className="btn primary big" disabled={busy} onClick={() => to(null)}><Icon name="chats-circle" /> {t('Ke obrolan global', 'To global chat')}</button>
      {!friends.data ? <Loading /> : friends.data.filter((f) => f.status === 'accepted').map((f) => (
        <button key={f.user_id} className="card row wide" disabled={busy} onClick={() => to(f.user_id)}>
          <Avatar id={f.avatar} frame={f.frame} accessory={f.accessory} size={36} /><b className="grow">{f.display_name}</b><Icon name="paper-plane-right-fill" />
        </button>))}
      <button className="btn" onClick={onClose}>{t('Tutup', 'Close')}</button>
    </Sheet>
  )
}

type Cos = { id: string; owned: boolean }

/** From inside a chat: choose what to show. */
export function AttachSheet({ peer, onClose, onSent }: { peer: string | null; onClose: () => void; onSent: () => void }) {
  const t = useT()
  const { cards, states } = useStore()
  const cos = useAsync(() => rpc<Cos[]>('my_cosmetics'))
  const [tab, setTab] = useState<'item' | 'card'>('item')
  const [pick, setPick] = useState<Pick | null>(null)
  const [q, setQ] = useState(''), [note, setNote] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false)
  const items = (cos.data ?? []).filter((c) => c.owned && CATALOG[c.id]).sort((a, b) => RARITIES.indexOf(CATALOG[b.id].r) - RARITIES.indexOf(CATALOG[a.id].r))
  const needle = q.trim().toLowerCase()
  // most recently studied first
  const studied = cards.filter((c) => states.has(c.id) && (!needle || [c.written, c.reading, c.meaning].some((s) => s.toLowerCase().includes(needle))))
    .sort((a, b) => states.get(b.id)!.last_review.localeCompare(states.get(a.id)!.last_review)).slice(0, 30)
  const go_ = async () => {
    setBusy(true); setError('')
    try { await send(peer, pick!, note); onSent(); onClose() }
    catch (e) { setError(shareError(errorText(e), t)); setBusy(false) }
  }
  return (
    <Sheet label={t('Bagikan', 'Share')} onClose={onClose}>
      {pick ? <>
        <Preview pick={pick} note={note} setNote={setNote} />
        {error && <ErrorBox error={error} />}
        <button className="btn primary big" disabled={busy} onClick={go_}><Icon name="paper-plane-right-fill" /> {t('Kirim', 'Send')}</button>
        <button className="btn" onClick={() => { setPick(null); setError('') }}>{t('Ganti', 'Choose another')}</button>
      </> : <>
        <Tabs value={tab} onChange={setTab} items={[['item', t('Koleksi', 'Collection')], ['card', t('Kartu dipelajari', 'Studied cards')]]} />
        {tab === 'item' ? (!cos.data ? <Loading /> :
          <div className="pick-grid">{items.map((c) => (
            <button key={c.id} className={`pick r-${CATALOG[c.id].r} k-${CATALOG[c.id].kind}`} onClick={() => setPick({ ref: c.id, share: { kind: 'item', id: c.id } })}>
              <span className="share-art"><ItemArt id={c.id} /></span><small>{cosmeticName(c.id, t)}</small>
            </button>))}</div>
        ) : <>
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('Cari kartu', 'Search cards')} aria-label={t('Cari kartu', 'Search cards')} />
          {!studied.length ? <p className="muted center">{needle ? t('Tidak ditemukan.', 'Nothing found.') : t('Belum ada kartu yang dipelajari.', 'No studied cards yet.')}</p> :
            <div className="list">{studied.map((c) => (
              <button key={c.id} className="card row wide" onClick={() => setPick({ ref: String(c.id), share: { kind: 'card', written: c.written, reading: c.reading, meaning: c.meaning, level: c.level } })}>
                <b lang="ja">{c.written}</b><span className="grow thread"><small className="muted">{c.meaning}</small></span>
              </button>))}</div>}
        </>}
      </>}
      <button className="btn" onClick={onClose}>{t('Tutup', 'Close')}</button>
    </Sheet>
  )
}
