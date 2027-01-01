import { useEffect, useState } from 'react'
import { rpc } from '../lib/supabase'
import { useT } from '../lib/settings'
import { useStore } from '../lib/data'
import { CATALOG, type Item } from '../lib/catalog'
import { eventUrl, cosmeticName } from '../lib/art'
import { refreshCounts, socialError, type FullUser, type UserCard } from '../lib/social'
import { Loading, ErrorBox, Tabs, useAsync, errorText } from '../components/ui'
import Icon from '../components/Icon'
import Avatar from '../components/Avatar'
import { ItemArt } from '../components/Rewards'
import { Celebration } from '../components/NewYear'

export const NEW_YEAR_ITEMS = ['ev_hitsuji', 'ev_fr_shogatsu', 'ev_ac_kadomatsu', 'ev_tl_2027', 'ev_bg_2027']
type Sent = { id: number; kind: string; title: string; diamonds: number; items: string[]; recipients: string | null; claimed: number; starts_at: string; expires_at: string | null; revoked: boolean }
type Person = Pick<UserCard, 'id' | 'display_name'>

/** datetime-local wants local time without a zone. */
const local = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
const inDays = (n: number) => local(new Date(Date.now() + n * 864e5))
const NEW_YEAR = new Date(2027, 0, 1)

const EMPTY = () => ({ title: '', body: '', diamonds: 0, items: [] as string[], starts: '', expires: '', event: false })

export default function AdminMail({ giftTo }: { giftTo?: string }) {
  const t = useT()
  const { profile } = useStore()
  const canGift = !!profile?.is_owner || !!profile?.can_gift
  const [form, setForm] = useState(EMPTY)
  const [everyone, setEveryone] = useState(!giftTo)
  const [people, setPeople] = useState<Person[]>([])
  const [q, setQ] = useState(''), [found, setFound] = useState<UserCard[]>([])
  const [kind, setKind] = useState<Item['kind']>('avatar'), [picking, setPicking] = useState(false)
  const [msg, setMsg] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false)
  const [history, setHistory] = useState(false), [preview, setPreview] = useState(false)
  const sent = useAsync(() => rpc<Sent[]>('sent_mail'))
  const set = (p: Partial<ReturnType<typeof EMPTY>>) => { setForm((f) => ({ ...f, ...p })); setMsg('') }
  const add = (p: Person) => { setPeople((l) => (l.some((x) => x.id === p.id) ? l : [...l, { id: p.id, display_name: p.display_name }])); setQ(''); setFound([]) }

  useEffect(() => { if (giftTo) rpc<FullUser>('get_user', { p_ref: giftTo }).then((u) => { setEveryone(false); add(u) }).catch(() => {}) }, [giftTo]) // eslint-disable-line
  useEffect(() => {
    const needle = q.trim()
    if (needle.length < 2) { setFound([]); return }
    let live = true
    const timer = setTimeout(() => rpc<UserCard[]>('search_users', { p_q: needle }).then((r) => live && setFound(r.slice(0, 6))).catch(() => {}), 350)
    return () => { live = false; clearTimeout(timer) }
  }, [q])

  const newYear = () => {
    setForm({
      title: 'Selamat Tahun Baru 2027!', body: 'Akemashite omedetou! Terima kasih sudah belajar bareng PokiPoki. Buka hadiah tahun domba ini.',
      diamonds: 500, items: NEW_YEAR_ITEMS, starts: new Date() < NEW_YEAR ? local(NEW_YEAR) : '', expires: local(new Date(Math.max(NEW_YEAR.getTime(), Date.now()) + 14 * 864e5)), event: true,
    })
    setEveryone(true); setMsg(''); setError('')
  }
  const news = () => {
    setForm({ ...EMPTY(), title: 'Fitur baru di PokiPoki', body: '' })
    setEveryone(true); setMsg(''); setError('')
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setError(''); setMsg('')
    if (!everyone && !people.length) return setError(t('Pilih dulu penerimanya.', 'Choose at least one recipient.'))
    const who = everyone ? t('SEMUA pengguna', 'EVERYONE') : people.map((p) => p.display_name).join(', ')
    if (!confirm(t(`Kirim "${form.title}" ke ${who}?`, `Send "${form.title}" to ${who}?`))) return
    setBusy(true)
    try {
      await rpc('send_mail', {
        p_title: form.title, p_body: form.body, p_diamonds: canGift ? form.diamonds : 0, p_items: canGift ? form.items : [],
        p_to: everyone ? null : people.map((p) => p.id), p_starts: form.starts ? new Date(form.starts).toISOString() : null,
        p_expires: form.expires ? new Date(form.expires).toISOString() : null, p_event: form.event,
      })
      setMsg(form.starts && new Date(form.starts) > new Date() ? t('Dijadwalkan. Akan muncul otomatis pada waktunya.', 'Scheduled. It appears on time automatically.') : t('Terkirim', 'Sent'))
      setForm(EMPTY()); sent.reload(); refreshCounts()
    } catch (e) { setError(socialError(errorText(e), t)) }
    setBusy(false)
  }
  const revoke = async (id: number) => {
    if (!confirm(t('Tarik pesan ini? Yang belum klaim tidak bisa klaim lagi.', 'Withdraw this message? Unclaimed gifts will be gone.'))) return
    try { await rpc('revoke_mail', { p_id: id }); sent.reload() } catch (e) { setError(errorText(e)) }
  }

  const erase = async (id: number) => {
    if (!confirm(t('Hapus permanen dari riwayat? Pesan ini juga hilang dari kotak masuk semua orang. Hadiah yang sudah diklaim tetap milik mereka.', 'Delete permanently? It also disappears from every inbox. Claimed gifts stay claimed.'))) return
    try { await rpc('delete_mail', { p_id: id }); sent.reload(); refreshCounts() } catch (e) { setError(errorText(e)) }
  }

  return (
    <>
      <div className="presets">
        {canGift && <button type="button" className="preset" onClick={newYear}><img src={eventUrl} alt="" /><b>{t('Paket Tahun Baru 2027', 'New Year 2027 pack')}</b></button>}
        <button type="button" className="btn small" onClick={() => setPreview(true)}><Icon name="gift" size={17} /> {t('Lihat popup Tahun Baru', 'Preview the New Year popup')}</button>
        {preview && <Celebration text="" onClose={() => setPreview(false)} onClaim={() => setPreview(false)} />}
        <button type="button" className="btn small" onClick={news}><Icon name="megaphone" size={17} /> {t('Isi kabar fitur baru', 'Fill in the update note')}</button>
      </div>
      <form className="card stack" onSubmit={submit}>
        <h3>{canGift ? t('Kirim pesan atau hadiah', 'Send a message or gift') : t('Kirim pengumuman', 'Send an announcement')}</h3>
        <label>{t('Judul', 'Title')}<input value={form.title} onChange={(e) => set({ title: e.target.value })} required maxLength={80} /></label>
        <label>{t('Isi pesan', 'Message')}<textarea rows={3} placeholder={t('Tulis apa yang baru…', 'What is new…')} value={form.body} onChange={(e) => set({ body: e.target.value })} maxLength={1000} /></label>
        {canGift && <>
          <label>Diamond<input type="number" inputMode="numeric" min={0} max={100000} value={form.diamonds || ''} placeholder="0" onChange={(e) => set({ diamonds: Math.min(100000, Math.max(0, Math.floor(Number(e.target.value) || 0))) })} /></label>
          {form.items.length > 0 && <div className="picked">{form.items.map((id) => <button type="button" key={id} aria-label={`${t('Hapus', 'Remove')} ${cosmeticName(id, t)}`} onClick={() => set({ items: form.items.filter((x) => x !== id) })}><span className="item-art"><ItemArt id={id} /></span><Icon name="x" size={13} /></button>)}</div>}
          <button type="button" className="btn small" aria-expanded={picking} onClick={() => setPicking(!picking)}><Icon name="gift" size={17} /> {picking ? t('Tutup daftar barang', 'Close item list') : t('Lampirkan barang koleksi', 'Attach collection items')}</button>
          {picking && <>
            <select value={kind} onChange={(e) => setKind(e.target.value as Item['kind'])} aria-label={t('Jenis barang', 'Item type')}>
              <option value="avatar">Avatar</option><option value="frame">{t('Bingkai', 'Frame')}</option><option value="background">{t('Latar', 'Scene')}</option><option value="accessory">{t('Aksesori', 'Extras')}</option><option value="title">{t('Gelar', 'Title')}</option><option value="nameplate">{t('Border nama', 'Name border')}</option>
            </select>
            <div className="picker">{Object.keys(CATALOG).filter((id) => CATALOG[id].kind === kind).map((id) => {
              const on = form.items.includes(id)
              return <button type="button" key={id} className={on ? 'on' : ''} aria-pressed={on} onClick={() => set({ items: on ? form.items.filter((x) => x !== id) : [...form.items, id].slice(0, 20) })}><span className="item-art"><ItemArt id={id} /></span><small>{cosmeticName(id, t)}</small></button>
            })}</div>
          </>}
        </>}
        <Tabs value={everyone ? 'all' : 'some'} onChange={(v) => setEveryone(v === 'all')} items={[['all', t('Semua pengguna', 'Everyone')], ['some', t('Pilih orang', 'Choose people')]]} />
        {!everyone && <>
          <div className="chips">
            <button type="button" onClick={() => add(profile!)}><Icon name="plus" size={14} /> {t('Saya sendiri', 'Myself')}</button>
            {people.map((p) => <button type="button" key={p.id} className="on" onClick={() => setPeople(people.filter((x) => x.id !== p.id))}>{p.display_name} <Icon name="x" size={13} /></button>)}
          </div>
          <div className="search"><Icon name="magnifying-glass" /><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('Cari nama atau UID', 'Search a name or UID')} aria-label={t('Cari penerima', 'Find recipient')} /></div>
          {found.map((u) => <button type="button" className="row person-pick" key={u.id} onClick={() => add(u)}><Avatar id={u.avatar} frame={u.frame} photo={u.photo} size={36} /><span className="grow thread"><b>{u.display_name}</b><small className="muted">UID {u.uid}</small></span><Icon name="plus" /></button>)}
        </>}
        <label>{t('Muncul mulai (kosong = sekarang)', 'Appears from (empty = now)')}<input type="datetime-local" value={form.starts} onChange={(e) => set({ starts: e.target.value })} /></label>
        <label>{t('Berakhir (kosong = tidak ada batas)', 'Ends (empty = never)')}<input type="datetime-local" value={form.expires} min={inDays(0)} onChange={(e) => set({ expires: e.target.value })} /></label>
        {canGift && <label className="check"><input type="checkbox" checked={form.event} onChange={(e) => set({ event: e.target.checked })} />{t('Tampilkan sebagai event bergambar Tahun Baru', 'Show as the illustrated New Year event')}</label>}
        {error && <ErrorBox error={error} />}
        {msg && <div className="notice" role="status">{msg}</div>}
        <button className="btn primary big" disabled={busy}><Icon name="paper-plane-right-fill" /> {t('Kirim', 'Send')}</button>
      </form>
      <button type="button" className="btn history-toggle" aria-expanded={history} onClick={() => setHistory(!history)}><Icon name="envelope-duotone" size={20} /> {t('Riwayat terkirim', 'Sent history')}{sent.data ? ` (${sent.data.length})` : ''}<span className="grow" />{history ? t('Tutup', 'Hide') : t('Buka', 'Show')}</button>
      {history && <div className="history">
      {sent.error ? <ErrorBox error={sent.error} retry={sent.reload} /> : !sent.data ? <Loading /> : sent.data.length === 0 ? <p className="muted small-text">{t('Belum ada.', 'Nothing yet.')}</p> :
        sent.data.map((s) => (
          <div className="card stack tight" key={s.id}>
            <b>{s.title}</b>
            <small className="muted">{s.recipients ? `${t('Untuk', 'To')}: ${s.recipients}` : t('Untuk semua', 'To everyone')}{s.diamonds ? ` · ${s.diamonds} diamond` : ''}{s.items.length ? ` · ${s.items.length} ${t('barang', 'items')}` : ''}{s.diamonds || s.items.length ? ` · ${s.claimed} ${t('klaim', 'claimed')}` : ''}</small>
            <small className="muted">{new Date(s.starts_at) > new Date() ? t('Dijadwalkan ', 'Scheduled ') : ''}{new Date(s.starts_at).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })}</small>
            {s.revoked ? <span className="badge">{t('Ditarik', 'Withdrawn')}</span> : <button type="button" className="btn small danger" onClick={() => revoke(s.id)}>{t('Tarik kembali', 'Withdraw')}</button>}
            <button type="button" className="btn small" onClick={() => erase(s.id)}><Icon name="trash" size={16} /> {t('Hapus', 'Delete')}</button>
          </div>))}
      </div>}
    </>
  )
}
