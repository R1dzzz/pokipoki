import { useMemo, useState } from 'react'
import { go } from '../lib/router'
import { useT } from '../lib/settings'
import { useStore, unitsFor } from '../lib/data'
import { LEVELS } from '../lib/types'
import { supabase } from '../lib/supabase'
import { Page, Tabs, Progress, Empty, Japanese, LevelBadge, categoryName, useAsync, Loading, ErrorBox } from '../components/ui'

export default function Learn() {
  const t = useT()
  const [tab, setTab] = useState<'path' | 'library'>('path')
  return (
    <Page title={t('Belajar', 'Learn')} action={<button className="btn small" onClick={() => go('/decks')}>{t('Deck saya', 'My decks')}</button>}>
      <Tabs value={tab} onChange={setTab} items={[['path', t('Jalur terpandu', 'Guided path')], ['library', t('Pustaka resmi', 'Official library')]]} />
      {tab === 'path' ? <Path /> : <Library />}
    </Page>
  )
}

function Path() {
  const t = useT()
  const { cards, states, loading } = useStore()
  const [level, setLevel] = useState<string>(() => sessionStorage.getItem('pp_level') ?? 'N5')
  const units = useMemo(() => unitsFor(cards, level), [cards, level])
  if (loading) return <Loading />
  const seen = units.map((u) => u.filter((c) => states.has(c.id)).length)
  return (
    <>
      <div className="chips">{[...LEVELS, 'safety'].map((l) => <button key={l} className={l === level ? 'on' : ''} onClick={() => { setLevel(l); sessionStorage.setItem('pp_level', l) }}>{l === 'safety' ? '⚠️ K3' : l}</button>)}</div>
      {units.length === 0 ? <Empty title={t('Belum ada materi', 'No material yet')}>{t('Materi level ini akan muncul setelah admin menerbitkannya.', 'This level appears once an admin publishes material for it.')}</Empty> : (
        <ol className="path">{units.map((u, i) => {
          const locked = i > 0 && seen[i - 1] < units[i - 1].length * 0.8 && seen[i] === 0
          const done = seen[i] === u.length
          const mature = u.filter((c) => (states.get(c.id)?.state ?? 0) === 2).length
          return (
            <li key={i} style={{ ['--x' as string]: Math.round(Math.sin(i * 0.9) * 20) + 'px' }}>
              <button className={`node ${done ? 'done' : ''}`} disabled={locked} onClick={() => go(`/study/unit-${level}-${i}`)} aria-label={`Unit ${i + 1}`}>{locked ? '🔒' : done ? '★' : i + 1}</button>
              <div className="grow"><b>Unit {i + 1}</b> <small className="muted">{categoryName(u[0].category, t)}</small>
                <p className="muted small-text" lang="ja">{u.slice(0, 4).map((c) => c.written).join('・')}…</p>
                <Progress value={seen[i]} max={u.length} /><small className="muted">{seen[i]}/{u.length} {t('dipelajari', 'seen')} · {mature} {t('dikuasai', 'in review')}</small></div>
            </li>)
        })}</ol>
      )}
    </>
  )
}

function Library() {
  const t = useT()
  const { cards, userId } = useStore()
  const [q, setQ] = useState(''), [cat, setCat] = useState(''), [level, setLevel] = useState(''), [limit, setLimit] = useState(30)
  const [msg, setMsg] = useState('')
  const decks = useAsync(async () => { const { data, error } = await supabase.from('decks').select('id,name').order('created_at'); if (error) throw error; return data }, [userId])
  const [deck, setDeck] = useState('')
  const needle = q.trim().toLowerCase()
  const list = cards.filter((c) => !c.owner_id && (!cat || c.category === cat || c.tags.includes(cat)) && (!level || c.level === level) &&
    (!needle || [c.written, c.reading, c.meaning, ...c.alt].some((s) => s.toLowerCase().includes(needle))))
  async function add(id: number) {
    const { error } = await supabase.from('deck_items').upsert({ deck_id: deck, card_id: id })
    setMsg(error ? error.message : t('Ditambahkan ke deck', 'Added to deck'))
  }
  return (
    <>
      <input placeholder={t('Cari Jepang atau Indonesia…', 'Search Japanese or Indonesian…')} value={q} onChange={(e) => { setQ(e.target.value); setLimit(30) }} />
      <div className="row">
        <select value={cat} onChange={(e) => setCat(e.target.value)}><option value="">{t('Semua kategori', 'All categories')}</option>{['kosakata', 'verb', 'adj_i', 'adj_na', 'kanji', 'safety'].map((c) => <option key={c} value={c}>{categoryName(c, t)}</option>)}</select>
        <select value={level} onChange={(e) => setLevel(e.target.value)}><option value="">{t('Semua level', 'All levels')}</option>{LEVELS.map((l) => <option key={l}>{l}</option>)}</select>
      </div>
      {decks.error && <ErrorBox error={decks.error} retry={decks.reload} />}
      {!!decks.data?.length && <select value={deck} onChange={(e) => setDeck(e.target.value)}><option value="">{t('Pilih deck untuk menambah kartu…', 'Pick a deck to add cards to…')}</option>{decks.data.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select>}
      <div className="row between"><small className="muted">{list.length} {t('kartu', 'cards')} {msg && `· ${msg}`}</small>
        {(cat || level) && <button className="btn small primary" onClick={() => go(`/study/filter-${level || 'all'}-${cat || 'all'}`)}>{t('Pelajari pilihan ini', 'Study this set')}</button>}</div>
      {list.length === 0 && <Empty title={t('Tidak ada kartu', 'No cards')} />}
      <ul className="list">{list.slice(0, limit).map((c) => (
        <li key={c.id} className="card row">
          <div className="grow"><Japanese card={c} /><div>{c.meaning}</div><LevelBadge card={c} /></div>
          {deck && <button className="icon-btn" onClick={() => add(c.id)} aria-label="Add">＋</button>}
        </li>))}</ul>
      {list.length > limit && <button className="btn" onClick={() => setLimit(limit + 50)}>{t('Tampilkan lagi', 'Show more')}</button>}
    </>
  )
}
