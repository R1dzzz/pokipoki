import { useEffect, useRef, useState } from 'react'
import { Rating, State, type Grade } from 'ts-fsrs'
import { go } from '../lib/router'
import { useT, useSettings } from '../lib/settings'
import { useStore, schedule, shuffle, unitsFor } from '../lib/data'
import { rpc, supabase } from '../lib/supabase'
import type { Card } from '../lib/types'
import Icon from '../components/Icon'
import { Diamonds } from '../components/Name'
import { speak, canSpeak } from '../lib/speech'
import { Japanese, LevelBadge, Loading, Empty, Progress, ErrorBox, errorText, romajiOf, categoryName } from '../components/ui'
import { ShareSheet } from '../components/Share'

/** Builds the session queue. scope: due | guest | unit-N5-0 | filter-N5-verb | deck-<uuid> */
function useQueue(scope: string) {
  const { cards, states, loading } = useStore()
  const { settings } = useSettings()
  const [queue, setQueue] = useState<Card[] | null>(null)
  const [error, setError] = useState('')
  const built = useRef(false)
  useEffect(() => {
    if (built.current || loading) return
    built.current = true
    const now = Date.now()
    const isDue = (c: Card) => { const s = states.get(c.id); return !!s && new Date(s.due).getTime() <= now }
    const mix = (pool: Card[], newMax: number) => [...shuffle(pool.filter(isDue)), ...pool.filter((c) => !states.has(c.id)).slice(0, newMax)]
    const today = new Date().toDateString()
    const newLeft = Math.max(0, settings.newPerDay - [...states.values()].filter((s) => s.reps === 1 && new Date(s.last_review).toDateString() === today).length)
    const [kind, a, b] = scope.split('-')
    if (scope === 'guest') setQueue(cards.slice(0, 10))
    else if (kind === 'due') setQueue(mix(cards, newLeft).slice(0, 100))
    else if (kind === 'unit') { const u = unitsFor(cards, a)[Number(b)]?.cards ?? []; const q = mix(u, u.length); setQueue(q.length ? q : u) }
    else if (kind === 'filter') setQueue(mix(cards.filter((c) => !c.owner_id && (a === 'all' || c.level === a) && (b === 'all' || c.category === scope.split('-').slice(2).join('-'))), 20).slice(0, 60))
    else if (kind === 'deck') {
      supabase.from('deck_items').select('card_id').eq('deck_id', scope.slice(5)).then(({ data, error }) => {
        if (error) return setError(error.message)
        const ids = new Set(data.map((d) => d.card_id))
        const pool = cards.filter((c) => ids.has(c.id))
        const q = mix(pool, newLeft || 5)
        setQueue(q.length ? q : shuffle(pool))
      })
    } else setQueue([])
  }, [loading]) // eslint-disable-line
  return { queue, setQueue, error }
}

export default function Study({ scope }: { scope: string }) {
  const t = useT()
  const { settings, set } = useSettings()
  const { states, review } = useStore()
  const { queue, setQueue, error } = useQueue(scope)
  const [flipped, setFlipped] = useState(false)
  const [sharing, setSharing] = useState<typeof card | null>(null)
  const [done, setDone] = useState({ n: 0, good: 0, xp: 0 })
  const [fail, setFail] = useState('')
  const busy = useRef(false)
  const guest = scope === 'guest'
  // today's study diamonds have a limit; say so instead of silently showing +0
  const [cap, setCap] = useState<{ used: number; cap: number } | null>(null)
  useEffect(() => { if (scope !== 'guest') rpc<{ used: number; cap: number }>('study_cap').then(setCap).catch(() => {}) }, [scope])
  const full = !!cap && cap.used + done.xp >= cap.cap
  const fullText = full && t(`Batas diamond belajar hari ini sudah penuh (${cap!.cap.toLocaleString('id-ID')}). Progres kartumu tetap tersimpan. Diamond belajar dibuka lagi pukul 00.00 WIB.`, `You have reached today's study diamond limit (${cap!.cap.toLocaleString('en-GB')}). Your card progress is still saved. Study diamonds reopen at 00:00 WIB.`)
  const exit = () => go(guest ? '/' : scope.startsWith('deck') ? '/decks' : '/')
  const card = queue?.[0]

  async function rate(rating: Grade) {
    if (!card || busy.current) return
    busy.current = true
    if (settings.haptics) navigator.vibrate?.(rating === Rating.Again ? [18, 40, 18] : 12)
    try {
      const { state, xp } = await review(card, rating)
      setDone((d) => ({ n: d.n + 1, good: d.good + (rating > 1 ? 1 : 0), xp: d.xp + xp }))
      // short learning steps come back within this session
      const again = !guest && state.state !== State.Review && new Date(state.due).getTime() - Date.now() < 20 * 60e3
      setQueue((q) => [...q!.slice(1), ...(again ? [card] : [])])
      setFlipped(false)
      setFail('')
    } catch (e) { setFail(errorText(e)) }
    busy.current = false
  }

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest?.('input, dialog')) return
      if (e.code === 'Space') { e.preventDefault(); setFlipped(true) }
      if (flipped && ['1', '2', '3', '4'].includes(e.key)) rate(Number(e.key) as Grade)
    }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  })

  if (error) return <main className="page"><ErrorBox error={error} /><button className="btn" aria-label={t('Kembali', 'Back')} onClick={exit}><Icon name="arrow-left" /></button></main>
  if (!queue) return <Loading />
  if (!card) {
    return (
      <main className="page study-done">
        {done.n === 0 ? <Empty icon="sun-horizon-duotone" title={t('Tidak ada kartu untuk sekarang', 'Nothing to study right now')} /> : (
          <div className="card stack center pop">
            <Icon name="confetti-duotone" size={48} className="state-icon" /><h2>{t('Sesi selesai!', 'Session complete!')}</h2>
            <div className="stats3"><div><b>{done.n}</b><small>{t('jawaban', 'answers')}</small></div><div><b>{Math.round((done.good / done.n) * 100)}%</b><small>{t('ingat', 'recalled')}</small></div><div><b><Diamonds value={done.xp} plus /></b><small>diamond</small></div></div>
            {fullText && <p className="notice">{fullText}</p>}
            {guest && <p>{t('Daftar gratis untuk menyimpan progres dan membuka semua materi.', 'Sign up free to save progress and unlock everything.')}</p>}
          </div>)}
        {guest && <button className="btn primary big" onClick={() => go('/login')}>{t('Daftar gratis', 'Sign up free')}</button>}
        <button className="btn big" onClick={exit}>{t('Kembali', 'Back')}</button>
      </main>
    )
  }
  const prev = states.get(card.id)
  const interval = (r: Grade) => {
    const ms = new Date(schedule(card.id, prev, r).due).getTime() - Date.now()
    return ms < 3600e3 ? `${Math.max(1, Math.round(ms / 60e3))}m` : ms < 864e5 ? `${Math.round(ms / 3600e3)}${t('j', 'h')}` : `${Math.round(ms / 864e5)}${t('h', 'd')}`
  }
  return (
    <main className="study">
      <header className="row">
        <button className="icon-btn" onClick={exit} aria-label="Close"><Icon name="x" /></button>
        <div className="grow"><Progress value={done.n} max={done.n + queue.length} /></div>
        {!guest && <small className="muted"><Diamonds value={done.xp} plus size={15} /></small>}
        <small className="muted">{queue.length}</small>
        <button className={`icon-btn ${settings.romaji ? 'on' : ''}`} onClick={() => set({ romaji: !settings.romaji })} aria-label="Romaji">Aa</button>
      </header>
      {fail && <ErrorBox error={fail} />}
      {fullText && <div className="notice" role="status">{fullText}</div>}
      <div className={`flash ${flipped ? 'flipped' : ''}`} key={card.id + '-' + done.n} onClick={() => setFlipped(true)}>
        {!flipped ? (
          <div className="face">
            <span className="jp-big" lang="ja" data-len={[...card.written].length}>{card.written}</span>
            <p className="muted">{t('Ketuk untuk membalik', 'Tap to flip')}</p>
          </div>
        ) : (
          <div className="face back">
            <Japanese card={card} big />
            {card.reading && card.reading !== card.written && <div className="reading" lang="ja">{card.reading}</div>}
            {settings.romaji && romajiOf(card) && <div className="muted">{romajiOf(card)}</div>}
            <div className="meaning">{card.meaning}</div>
            {card.alt.length > 0 && <div className="muted small-text">{t('Juga', 'Also')}: {card.alt.join(' · ')}</div>}
            {card.example_jp && <blockquote><span lang="ja">{card.example_jp}</span><br />{card.example_id}</blockquote>}
            {card.extra?.te && <dl className="conj">{([['て', card.extra.te], [t('Kamus', 'Dict.'), card.extra.dict], ['ない', card.extra.nai], ['た', card.extra.ta]] as const).map(([k, v]) => <div key={k}><dt>{k}</dt><dd lang="ja">{v}</dd></div>)}</dl>}
            <div className="row center wrap"><span className="badge">{categoryName(card.category, t)}</span><LevelBadge card={card} />{card.origin === 'ai_suggestion' && <span className="badge">{t('arti: saran AI, disetujui admin', 'meaning: AI draft, admin-approved')}</span>}</div>
          </div>
        )}
        {flipped && !guest && states.has(card.id) && <button className="speak share-btn" onClick={(e) => { e.stopPropagation(); setSharing(card) }} aria-label={t('Bagikan kartu', 'Share card')}><Icon name="share-network" size={22} /></button>}
        {canSpeak() && <button className="speak" onClick={(e) => { e.stopPropagation(); speak(card.reading || card.written, settings.rate) }} aria-label="Audio"><Icon name="speaker-high-fill" size={22} /></button>}
      </div>
      {sharing && <ShareSheet pick={{ ref: String(sharing.id), share: { kind: 'card', written: sharing.written, reading: sharing.reading, meaning: sharing.meaning, level: sharing.level } }} onClose={() => setSharing(null)} />}
      {!flipped ? <button className="btn primary big" onClick={() => setFlipped(true)}>{t('Tampilkan jawaban', 'Show answer')}</button> : (
        <div className="ratings">
          {([[Rating.Again, 'Again', 'bad'], [Rating.Hard, 'Hard', 'warn'], [Rating.Good, 'Good', 'good'], [Rating.Easy, 'Easy', 'easy']] as const).map(([r, label, cls]) => (
            <button key={r} className={`rate ${cls}`} onClick={() => rate(r)}><b>{label}</b><small>{guest ? '' : interval(r)}</small></button>
          ))}
        </div>
      )}
    </main>
  )
}
