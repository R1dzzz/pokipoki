import { useMemo, useState } from 'react'
import { go } from '../lib/router'
import { useT } from '../lib/settings'
import { useStore, unitsFor, STAGES, type Unit } from '../lib/data'
import { LEVELS } from '../lib/types'
import { supabase } from '../lib/supabase'
import Icon from '../components/Icon'
import { loadKana } from './Kana'
import { KANA_TOTAL } from '../lib/kanaChart'
import { Page, Tabs, Progress, Empty, Japanese, LevelBadge, LevelOptions, categoryName, useAsync, Loading, ErrorBox } from '../components/ui'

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
  const filled = useMemo(() => new Set([...LEVELS, 'safety'].filter((l) => unitsFor(cards, l).length > 0)), [cards])
  const [open, setOpen] = useState<Record<string, boolean>>({})
  if (loading) return <Loading />
  const seen = units.map((u) => u.cards.filter((c) => states.has(c.id)).length)
  const stages = [...new Set(units.map((u) => u.stage))]
  // the stage to continue: the first one that still has unseen cards
  const current = units.find((u) => seen[u.index] < u.cards.length)?.stage ?? stages[0]

  const node = (u: Unit) => {
    const i = u.index
    const locked = i > 0 && seen[i - 1] < units[i - 1].cards.length * 0.8 && seen[i] === 0
    const done = seen[i] === u.cards.length
    const mature = u.cards.filter((c) => (states.get(c.id)?.state ?? 0) === 2).length
    return (
      <li key={i} style={{ ['--x' as string]: Math.round(Math.sin(i * 0.9) * 20) + 'px' }}>
        <button className={`node ${done ? 'done' : ''}`} disabled={locked} onClick={() => go(`/study/unit-${level}-${i}`)} aria-label={`Unit ${u.number}`}>{locked ? <Icon name="lock-simple-fill" /> : done ? <Icon name="star-fill" size={24} /> : u.number}</button>
        <div className="grow"><b>Unit {u.number}</b> <small className="muted">{categoryName(u.cards[0].category, t)}</small>
          <p className="muted small-text" lang="ja">{u.cards.slice(0, 4).map((c) => c.written).join('・')}…</p>
          <Progress value={seen[i]} max={u.cards.length} /><small className="muted">{seen[i]}/{u.cards.length} {t('dipelajari', 'seen')} · {mature} {t('dikuasai', 'in review')}</small></div>
      </li>)
  }
  return (
    <>
      <StarterCard />
      <div className="chips">{[...LEVELS, 'safety'].map((l) => <button key={l} className={`${l === level ? 'on' : ''} ${filled.has(l) ? '' : 'empty'}`} onClick={() => { setLevel(l); sessionStorage.setItem('pp_level', l) }}>{l === 'safety' ? <><Icon name="warning" size={15} /> K3</> : l}</button>)}</div>
      {units.length === 0 ? (
        <Empty icon="tray-duotone" title={t(`${level === 'safety' ? 'K3' : level} masih kosong`, `${level === 'safety' ? 'Safety' : level} is still empty`)}>{t('Materinya belum ada. Bagian ini terisi kalau admin sudah menerbitkan materinya.', 'There is no material yet. It fills up once an admin publishes some.')}</Empty>
      ) : stages.map((stage) => {
        const part = units.filter((u) => u.stage === stage)
        const total = part.reduce((n, u) => n + u.cards.length, 0)
        const learned = part.reduce((n, u) => n + seen[u.index], 0)
        const key = `${level}-${stage}`
        const isOpen = open[key] ?? (stage === current || stages.length === 1)
        const name = STAGES[stage] ? t(...STAGES[stage]) : t('Materi tambahan', 'More material')
        return (
          <section key={key} className="stage">
            <button className="card row wide" aria-expanded={isOpen} onClick={() => setOpen({ ...open, [key]: !isOpen })}>
              <div className="grow"><b>{STAGES[stage] && stage <= 9 ? `${stage}. ` : ''}{name}</b><Progress value={learned} max={total} /><small className="muted">{learned}/{total} {t('kartu', 'cards')}</small></div>
              <Icon name="caret-down" className={`caret ${isOpen ? 'open' : ''}`} />
            </button>
            {isOpen && <ol className="path">{part.map(node)}</ol>}
          </section>)
      })}
    </>
  )
}

function StarterCard() {
  const t = useT()
  const done = useAsync(loadKana)
  const n = done.data?.size ?? 0
  return (
    <button className="card row starter" onClick={() => go('/kana')}>
      <span className="starter-kana" lang="ja" aria-hidden="true">あア</span>
      <span className="grow thread"><b>{t('Starter pack: Hiragana & Katakana', 'Starter pack: Hiragana & Katakana')}</b>
        <Progress value={n} max={KANA_TOTAL} /><small className="muted">{n >= KANA_TOTAL ? t('Selesai. Bisa diulang kapan saja.', 'Done. Revisit any time.') : n ? `${n}/${KANA_TOTAL} ${t('baris', 'rows')}` : t('Belum kenal huruf Jepang? Mulai di sini.', 'New to Japanese letters? Start here.')}</small></span>
      <Icon name="arrow-right" />
    </button>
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
        <select value={level} onChange={(e) => setLevel(e.target.value)}><LevelOptions cards={cards} /></select>
      </div>
      {decks.error && <ErrorBox error={decks.error} retry={decks.reload} />}
      {!!decks.data?.length && <select value={deck} onChange={(e) => setDeck(e.target.value)}><option value="">{t('Pilih deck untuk menambah kartu…', 'Pick a deck to add cards to…')}</option>{decks.data.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select>}
      <div className="row between"><small className="muted">{list.length} {t('kartu', 'cards')} {msg && `· ${msg}`}</small>
        {(cat || level) && <button className="btn small primary" onClick={() => go(`/study/filter-${level || 'all'}-${cat || 'all'}`)}>{t('Pelajari pilihan ini', 'Study this set')}</button>}</div>
      {list.length === 0 && <Empty title={t('Tidak ada kartu', 'No cards')} />}
      <ul className="list">{list.slice(0, limit).map((c) => (
        <li key={c.id} className="card row">
          <div className="grow"><Japanese card={c} /><div>{c.meaning}</div><LevelBadge card={c} /></div>
          {deck && <button className="icon-btn" onClick={() => add(c.id)} aria-label="Add"><Icon name="plus" /></button>}
        </li>))}</ul>
      {list.length > limit && <button className="btn" onClick={() => setLimit(limit + 50)}>{t('Tampilkan lagi', 'Show more')}</button>}
    </>
  )
}
