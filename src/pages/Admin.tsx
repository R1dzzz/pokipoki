import { useState } from 'react'
import { supabase, rpc } from '../lib/supabase'
import Icon from '../components/Icon'
import { Name } from '../components/Name'
import AdminMail from './AdminMail'
import AdminReports from './AdminReports'
import { useT } from '../lib/settings'
import { useStore } from '../lib/data'
import { parseLines, pdfText } from '../lib/importer'
import { LEVELS } from '../lib/types'
import { Page, Tabs, Empty, Loading, ErrorBox, useAsync, errorText, categoryName } from '../components/ui'

type Row = { id: number; written: string; reading: string; meaning: string; category: string; level: string | null; level_source: string; origin: string; flag: string | null; fix: Record<string, string> | null; dup: string | null; sources: string[]; status: string; is_guest: boolean }
const COLS = 'id,written,reading,meaning,category,level,level_source,origin,flag,fix,dup,sources,status,is_guest'
type Filter = 'clean' | 'flag' | 'ai' | 'dup' | 'approved' | 'rejected'

export default function Admin({ arg }: { arg?: string }) {
  const t = useT()
  const { profile } = useStore()
  const giftTo = arg?.startsWith('gift-') ? arg.slice(5) : undefined
  const [tab, setTab] = useState<'review' | 'import' | 'mail' | 'reports' | 'team'>(arg ? 'mail' : 'review')
  if (profile?.role !== 'admin') return <Page title="Admin" back="/"><Empty icon="lock-simple" title={t('Khusus admin', 'Admins only')} /></Page>
  return (
    <Page title="Admin" back="/me">
      <div className="chips" role="tablist">{([['review', t('Tinjau materi', 'Review')], ['import', t('Impor', 'Import')], ['mail', t('Pesan & hadiah', 'Messages & gifts')], ['reports', t('Laporan', 'Reports')], ['team', t('Admin & centang', 'Admins')]] as const).map(([k, label]) => <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{label}</button>)}</div>
      {tab === 'review' ? <Review /> : tab === 'import' ? <Import /> : tab === 'mail' ? <AdminMail giftTo={giftTo} /> : tab === 'reports' ? <AdminReports /> : <Team />}
    </Page>
  )
}

// eslint-disable-next-line
function apply(q: any, f: Filter) {
  q = q.is('owner_id', null)
  if (f === 'approved') return q.eq('status', 'approved')
  if (f === 'rejected') return q.eq('status', 'rejected')
  q = q.eq('status', 'pending')
  if (f === 'flag') return q.not('flag', 'is', null)
  if (f === 'ai') return q.eq('origin', 'ai_suggestion').is('flag', null)
  if (f === 'dup') return q.not('dup', 'is', null).is('flag', null)
  return q.is('flag', null).is('dup', null).eq('origin', 'source')
}

function Review() {
  const t = useT()
  const { refresh } = useStore()
  const [filter, setFilter] = useState<Filter>('clean'), [q, setQ] = useState(''), [page, setPage] = useState(0)
  const [msg, setMsg] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false)
  const [edit, setEdit] = useState<Row | null>(null)
  const counts = useAsync(async () => Object.fromEntries(await Promise.all((['clean', 'flag', 'ai', 'dup', 'approved', 'rejected'] as Filter[]).map(async (f) => {
    const { count, error } = await apply(supabase.from('cards').select('id', { count: 'exact', head: true }), f)
    if (error) throw error
    return [f, count ?? 0]
  }))) as Record<Filter, number>)
  const rows = useAsync(async () => {
    let query = apply(supabase.from('cards').select(COLS), filter)
    const needle = q.replace(/[,()%]/g, '').trim()
    if (needle) query = query.or(`written.ilike.%${needle}%,reading.ilike.%${needle}%,meaning.ilike.%${needle}%`)
    const { data, error } = await query.order('id').range(page * 30, page * 30 + 29)
    if (error) throw error
    return data as Row[]
  }, [filter, q, page])
  const reload = () => { rows.reload(); counts.reload() }
  async function run(fn: () => PromiseLike<{ error: { message: string } | null }>, done = '') {
    setBusy(true); setError(''); setMsg('')
    const { error } = await fn()
    setBusy(false)
    if (error) return setError(error.message)
    setMsg(done); reload()
  }
  const update = (id: number, patch: Partial<Row>) => run(() => supabase.from('cards').update(patch).eq('id', id))
  const bulk = () => {
    if (!confirm(t(`Terbitkan semua ${counts.data?.[filter]} kartu di daftar ini?`, `Publish all ${counts.data?.[filter]} cards in this list?`))) return
    run(() => apply(supabase.from('cards').update({ status: 'approved' }), filter), t('Diterbitkan', 'Published')).then(refresh)
  }
  async function pickSample() {
    setError('')
    const { data, error } = await supabase.from('cards').select('id').is('owner_id', null).eq('status', 'approved').eq('level', 'N5').is('flag', null).eq('origin', 'source').in('category', ['kosakata', 'kanji']).order('id').limit(400)
    if (error) return setError(error.message)
    if (data.length === 0) return setError(t('Terbitkan materi dulu', 'Publish material first'))
    const ids = data.sort(() => Math.random() - 0.5).slice(0, 10).map((d) => d.id)
    await run(() => supabase.from('cards').update({ is_guest: false }).eq('is_guest', true))
    await run(() => supabase.from('cards').update({ is_guest: true }).in('id', ids), t('10 kartu tamu dipilih', '10 guest cards chosen'))
  }
  const labels: Record<Filter, string> = { clean: t('Siap', 'Ready'), flag: t('Dugaan salah', 'Suspected errors'), ai: t('Saran AI', 'AI drafts'), dup: t('Duplikat?', 'Duplicate?'), approved: t('Terbit', 'Published'), rejected: t('Ditolak', 'Rejected') }
  return (
    <>
      <div className="chips">{(Object.keys(labels) as Filter[]).map((f) => <button key={f} className={f === filter ? 'on' : ''} onClick={() => { setFilter(f); setPage(0) }}>{labels[f]} {counts.data?.[f] ?? ''}</button>)}</div>
      <input placeholder={t('Cari…', 'Search…')} value={q} onChange={(e) => { setQ(e.target.value); setPage(0) }} />
      <div className="row wrap">
        {(filter === 'clean' || filter === 'ai') && !!counts.data?.[filter] && <button className="btn primary" disabled={busy} onClick={bulk}><Icon name="check" /> {t('Setujui semua', 'Approve all')} ({counts.data[filter]})</button>}
        {filter === 'approved' && <button className="btn" disabled={busy} onClick={pickSample}><Icon name="dice-five" /> {t('Pilih 10 kartu tamu', 'Pick 10 guest cards')}</button>}
      </div>
      {filter === 'ai' && <div className="notice">{t('Cara baca dan arti di daftar ini dibuat AI karena sumbernya hanya berisi kanji. Periksa sebelum menyetujui.', 'Readings and meanings here were drafted by AI because the source lists only kanji. Check before approving.')}</div>}
      {msg && <div className="notice">{msg}</div>}
      {(error || rows.error || counts.error) && <ErrorBox error={error || rows.error || counts.error!} retry={reload} />}
      {!rows.data ? !rows.error && <Loading /> : rows.data.length === 0 ? <Empty icon="check-circle" title={t('Daftar kosong', 'Nothing here')} /> :
        <ul className="list">{rows.data.map((r) => (
          <li key={r.id} className="card stack tight">
            {edit?.id === r.id ? (
              <form className="stack" onSubmit={(e) => { e.preventDefault(); update(r.id, { written: edit.written, reading: edit.reading, meaning: edit.meaning, level: edit.level, level_source: 'admin', category: edit.category, flag: null, fix: null }); setEdit(null) }}>
                <input value={edit.written} onChange={(e) => setEdit({ ...edit, written: e.target.value })} required />
                <input value={edit.reading} onChange={(e) => setEdit({ ...edit, reading: e.target.value })} />
                <input value={edit.meaning} onChange={(e) => setEdit({ ...edit, meaning: e.target.value })} required />
                <div className="row"><select value={edit.level ?? ''} onChange={(e) => setEdit({ ...edit, level: e.target.value || null })}><option value="">—</option>{LEVELS.map((l) => <option key={l}>{l}</option>)}</select>
                  <select value={edit.category} onChange={(e) => setEdit({ ...edit, category: e.target.value })}>{['kosakata', 'verb', 'adj_i', 'adj_na', 'kanji', 'safety', 'expression'].map((c) => <option key={c} value={c}>{categoryName(c, t)}</option>)}</select></div>
                <div className="row"><button className="btn primary small">{t('Simpan', 'Save')}</button><button type="button" className="btn small" aria-label={t('Batal', 'Cancel')} onClick={() => setEdit(null)}><Icon name="x" /></button></div>
              </form>
            ) : (
              <>
                <div><span className="jp" lang="ja">{r.written}</span> <span className="muted" lang="ja">{r.reading !== r.written && r.reading}</span></div>
                <div>{r.meaning}</div>
                <small className="muted">{categoryName(r.category, t)} · {r.level ?? '—'}{r.level_source === 'suggested' ? ' (' + t('perkiraan', 'estimate') + ')' : ''} {r.is_guest && '· ' + t('tamu', 'guest')}<br />{r.sources.join(' • ')}</small>
                {r.flag && <div className="notice bad"><Icon name="warning" /><span className="grow">{r.flag}{r.fix && <> — {t('usulan', 'suggestion')}: <b>{Object.values(r.fix).join(' ')}</b></>}</span>
                  {r.fix && <button className="btn small" onClick={() => update(r.id, { ...r.fix, flag: null, fix: null })}>{t('Pakai', 'Apply')}</button>}</div>}
                {r.dup && <small className="notice">{r.dup}</small>}
                <div className="row">
                  {r.status !== 'approved' && <button className="btn small primary" disabled={busy} onClick={() => update(r.id, { status: 'approved' })}><Icon name="check" /> {t('Setujui', 'Approve')}</button>}
                  {r.status !== 'rejected' && <button className="btn small" disabled={busy} onClick={() => update(r.id, { status: 'rejected', is_guest: false })}><Icon name="x" /> {t('Tolak', 'Reject')}</button>}
                  <button className="btn small" onClick={() => setEdit(r)}><Icon name="pencil-simple" /> Edit</button>
                </div>
              </>
            )}
          </li>))}</ul>}
      <div className="row between"><button className="btn small" disabled={page === 0} onClick={() => setPage(page - 1)} aria-label="Previous"><Icon name="arrow-left" /></button><small className="muted">{t('Halaman', 'Page')} {page + 1}</small><button className="btn small" disabled={(rows.data?.length ?? 0) < 30} onClick={() => setPage(page + 1)} aria-label="Next"><Icon name="arrow-right" /></button></div>
    </>
  )
}

function Import() {
  const t = useT()
  const [text, setText] = useState(''), [source, setSource] = useState(''), [level, setLevel] = useState(''), [category, setCategory] = useState('kosakata')
  const [msg, setMsg] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false)
  const preview = text ? parseLines(text) : null

  async function insert(rows: Record<string, unknown>[]) {
    let added = 0
    for (let i = 0; i < rows.length; i += 200) {
      const { data, error } = await supabase.from('cards').upsert(rows.slice(i, i + 200), { onConflict: 'seed_key', ignoreDuplicates: true }).select('id')
      if (error) throw error
      added += data.length
      setMsg(`${Math.min(i + 200, rows.length)}/${rows.length}…`)
    }
    setMsg(`${added} ${t('kartu masuk antrean tinjauan', 'cards added to the review queue')}, ${rows.length - added} ${t('sudah ada', 'already there')}`)
  }
  const guard = async (fn: () => Promise<void>) => {
    setBusy(true); setError(''); setMsg('')
    try { await fn() } catch (e) { setError(errorText(e)) }
    setBusy(false)
  }
  const pack = (f?: File) => f && guard(async () => {
    const data = JSON.parse(await f.text())
    if (data?.format !== 'pokipoki-pack' || !Array.isArray(data.cards)) throw new Error(t('Bukan paket materi PokiPoki', 'Not a PokiPoki material pack'))
    await insert(data.cards.map((c: Record<string, unknown>) => ({ ...c, owner_id: null, status: 'pending', is_guest: false })))
  })
  const read = (f?: File) => f && guard(async () => {
    if (f.size > 10e6) throw new Error('Max 10 MB')
    const ext = f.name.split('.').pop()!.toLowerCase()
    // keep the original in private storage for later checking
    const up = await supabase.storage.from('sources').upload(`${Date.now()}.${ext}`, f)
    if (up.error) throw up.error
    setSource(f.name)
    setText(ext === 'pdf' ? await pdfText(f) : await f.text())
  })
  const submit = () => guard(async () => {
    const enc = new TextEncoder()
    const rows = await Promise.all(preview!.rows.map(async (r) => {
      const hash = await crypto.subtle.digest('SHA-1', enc.encode(`${r.written}|${r.reading}|${r.meaning}`))
      return { ...r, category, tags: [category], level: level || null, level_source: level ? 'admin' : 'suggested', sources: [source || 'Impor admin'], seed_key: [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join(''), status: 'pending' }
    }))
    // mark entries that share a written form with an existing card
    for (let i = 0; i < rows.length; i += 100) {
      const part = rows.slice(i, i + 100)
      const { data, error } = await supabase.from('cards').select('written,meaning,seed_key').is('owner_id', null).in('written', part.map((r) => r.written))
      if (error) throw error
      for (const r of part) {
        const same = data.find((d) => d.written === r.written && d.seed_key !== r.seed_key)
        if (same) Object.assign(r, { dup: `Kemungkinan duplikat: ${same.written} (${same.meaning})` })
      }
    }
    await insert(rows)
    setText('')
  })
  return (
    <>
      <section className="card stack"><h3><Icon name="package-duotone" /> {t('Paket materi awal', 'Initial material pack')}</h3>
        <p className="muted small-text">{t('Pilih file pokipoki-materi.json. Aman diulang: kartu yang sudah ada dilewati.', 'Choose pokipoki-materi.json. Safe to repeat: existing cards are skipped.')}</p>
        <input type="file" accept=".json,application/json" disabled={busy} onChange={(e) => pack(e.target.files?.[0])} />
      </section>
      <section className="card stack"><h3><Icon name="file-arrow-up-duotone" /> TXT / CSV / PDF</h3>
        <p className="muted small-text">{t('Format per baris: Jepang | cara baca | arti. Periksa teks hasil PDF; tata letak kolom bisa bergeser.', 'Per line: Japanese | reading | meaning. Check PDF text; columns can shift.')}</p>
        <input type="file" accept=".txt,.csv,.tsv,.pdf" disabled={busy} onChange={(e) => read(e.target.files?.[0])} />
        <textarea rows={8} value={text} onChange={(e) => setText(e.target.value)} />
        <input placeholder={t('Nama sumber', 'Source name')} value={source} onChange={(e) => setSource(e.target.value)} />
        <div className="row"><select value={category} onChange={(e) => setCategory(e.target.value)}>{['kosakata', 'verb', 'adj_i', 'adj_na', 'kanji', 'safety', 'expression'].map((c) => <option key={c} value={c}>{categoryName(c, t)}</option>)}</select>
          <select value={level} onChange={(e) => setLevel(e.target.value)}><option value="">{t('Level tak diketahui', 'Level unknown')}</option>{LEVELS.map((l) => <option key={l}>{l}</option>)}</select></div>
        {preview && <p className="small-text">{preview.rows.length} {t('terbaca', 'parsed')}, {preview.skipped.length} {t('dilewati', 'skipped')}{preview.skipped.length > 0 && <>: <span className="muted">{preview.skipped.slice(0, 5).join(' / ')}…</span></>}</p>}
        <button className="btn primary" disabled={busy || !preview?.rows.length} onClick={submit}>{t('Kirim ke antrean tinjauan', 'Send to review queue')}</button>
      </section>
      {msg && <div className="notice">{msg}</div>}
      {error && <ErrorBox error={error} />}
    </>
  )
}

type AdminRow = { id: string; email: string; display_name: string; is_owner: boolean; verified: boolean; can_gift: boolean }

/** Blue check, photo moderation and (owner only) who is an admin. The server re-checks every call. */
function Team() {
  const t = useT()
  const { profile, refreshProfile } = useStore()
  const owner = !!profile?.is_owner
  const [email, setEmail] = useState(''), [photoEmail, setPhotoEmail] = useState(''), [msg, setMsg] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false)
  const admins = useAsync(async () => owner ? rpc<AdminRow[]>('list_admins') : [], [owner])
  const known: Record<string, string> = {
    user_not_found: t('Email itu belum terdaftar. Minta orangnya daftar di aplikasi dulu.', 'That email has no account yet. Ask them to sign up first.'),
    owner_locked: t('Akun pemilik tidak bisa diubah.', 'The owner account cannot be changed.'),
  }
  async function run(fn: () => Promise<unknown>, done: string) {
    setBusy(true); setError(''); setMsg('')
    try { await fn(); setMsg(done); admins.reload(); await refreshProfile() } catch (e) { setError(known[errorText(e)] ?? errorText(e)) }
    setBusy(false)
  }
  const change = (target: string, admin: boolean) => run(async () => { await rpc('set_admin', { p_email: target, p_admin: admin }); setEmail('') }, admin ? t('Sekarang jadi admin', 'Now an admin') : t('Akses admin dicabut', 'Admin access removed'))
  const check = (id: string, on: boolean) => run(() => rpc('set_verified', { p_user: id, p_on: on }), on ? t('Centang biru dinyalakan', 'Blue check on') : t('Centang biru dimatikan', 'Blue check off'))
  const clearPhoto = () => run(async () => {
    const path = await rpc<string | null>('admin_clear_photo', { p_email: photoEmail })
    if (path) await supabase.storage.from('avatars').remove([path])
    setPhotoEmail('')
  }, t('Foto profil dihapus', 'Profile photo removed'))
  const Switch = ({ on, onClick, label }: { on: boolean; onClick: () => void; label: string }) =>
    <button type="button" role="switch" aria-checked={on} aria-label={label} className={`switch ${on ? 'on' : ''}`} disabled={busy} onClick={onClick}><i /></button>
  return (
    <>
      {msg && <div className="notice">{msg}</div>}
      {error && <ErrorBox error={error} />}
      <div className="card row"><Icon name="seal-check-fill" size={28} className="verified" />
        <div className="grow"><b>{t('Centang biru saya', 'My blue check')}</b><p className="muted small-text">{t('Tampil di samping namamu', 'Shown next to your name')}</p></div>
        <Switch on={!!profile?.verified} label={t('Centang biru saya', 'My blue check')} onClick={() => check(profile!.id, !profile!.verified)} /></div>
      {owner && <>
        <form className="card stack" onSubmit={(e) => { e.preventDefault(); change(email, true) }}>
          <h3>{t('Tambah admin', 'Add an admin')}</h3>
          <p className="muted small-text">{t('Pastikan teman Anda sendiri yang mendaftar dengan email itu. Admin bisa menerbitkan, mengubah, dan menghapus materi resmi.', 'Make sure your friend created that account themselves. Admins can publish, edit and delete official material.')}</p>
          <input type="email" placeholder={t('Email yang sudah terdaftar', 'Registered email')} value={email} onChange={(e) => setEmail(e.target.value)} required />
          <button className="btn primary" disabled={busy}>{t('Jadikan admin', 'Make admin')}</button>
        </form>
        {admins.error ? <ErrorBox error={admins.error} /> : !admins.data ? <Loading /> : admins.data.map((a) => (
          <div className="card stack tight" key={a.id}>
            <div className="row"><div className="grow"><b><Name verified={a.verified}>{a.display_name}</Name></b><p className="muted small-text">{a.email}{a.is_owner ? t(' · pemilik', ' · owner') : ''}</p></div>
              <Switch on={a.verified} label={`${t('Centang biru', 'Blue check')} ${a.email}`} onClick={() => check(a.id, !a.verified)} /></div>
            {!a.is_owner && <div className="row between"><span className="small-text">{t('Boleh mengirim hadiah', 'May send gifts')}</span>
              <Switch on={a.can_gift} label={`${t('Boleh kirim hadiah', 'May send gifts')} ${a.email}`} onClick={() => run(() => rpc('set_can_gift', { p_user: a.id, p_on: !a.can_gift }), a.can_gift ? t('Izin hadiah dicabut', 'Gift permission removed') : t('Sekarang boleh kirim hadiah', 'Can now send gifts'))} /></div>}
            {!a.is_owner && <button className="btn small danger" disabled={busy} onClick={() => confirm(t(`Cabut admin dari ${a.email}?`, `Remove admin from ${a.email}?`)) && change(a.email, false)}>{t('Cabut admin', 'Remove admin')}</button>}
          </div>
        ))}
      </>}
      <form className="card stack" onSubmit={(e) => { e.preventDefault(); clearPhoto() }}>
        <h3>{t('Hapus foto profil pengguna', 'Remove a user’s photo')}</h3>
        <p className="muted small-text">{t('Untuk foto yang tidak pantas.', 'For inappropriate pictures.')}</p>
        <input type="email" placeholder="Email" value={photoEmail} onChange={(e) => setPhotoEmail(e.target.value)} required />
        <button className="btn" disabled={busy}>{t('Hapus foto', 'Remove photo')}</button>
      </form>
    </>
  )
}
