import { useEffect, useRef, useState } from 'react'
import { go } from '../lib/router'
import { useT, useSettings } from '../lib/settings'
import { useStore, shuffle } from '../lib/data'
import { rpc } from '../lib/supabase'
import { type Card } from '../lib/types'
import { hasKanji, isKana, romajiToKana, toHiragana } from '../lib/kana'
import { speak, canSpeak, hasJapaneseVoice } from '../lib/speech'
import Icon, { type IconName } from '../components/Icon'
import { Diamonds } from '../components/Name'
import { LevelOptions, Page, Japanese, Empty, Progress } from '../components/ui'

const MODES = ['quiz', 'reverse', 'listening', 'kanji', 'typing', 'conjugation'] as const
type Mode = (typeof MODES)[number]
type Question = { card: Card; prompt: string; choices?: string[]; answer: string; serverMode: string; hint?: string }

function pool(cards: Card[], mode: Mode) {
  if (mode === 'kanji') return cards.filter((c) => hasKanji(c.written) && c.reading && c.reading !== c.written)
  if (mode === 'typing') return cards.filter((c) => isKana(c.reading))
  if (mode === 'conjugation') return cards.filter((c) => c.extra?.te)
  return cards
}

function build(all: Card[], source: Card[], mode: Mode, t: (a: string, b: string) => string): Question[] {
  const distract = (answer: string, from: string[]) => shuffle([answer, ...shuffle([...new Set(from)].filter((x) => x && x.toLowerCase() !== answer.toLowerCase())).slice(0, 3)])
  return shuffle(source).slice(0, 10).map((card): Question => {
    if (mode === 'reverse') return { card, prompt: card.meaning, answer: card.written, serverMode: 'mc_id', choices: distract(card.written, all.filter((c) => c.meaning !== card.meaning).map((c) => c.written)) }
    if (mode === 'kanji') return { card, prompt: card.written, answer: card.reading, serverMode: 'kanji', choices: distract(card.reading, source.map((c) => c.reading)) }
    if (mode === 'typing') return { card, prompt: card.meaning, answer: card.reading, serverMode: 'typing', hint: hasKanji(card.written) ? card.written : undefined }
    if (mode === 'conjugation') {
      const forms = [['te', 'conj_te', 'て'], ['dict', 'conj_dict', t('kamus', 'dictionary')], ['nai', 'conj_nai', 'ない'], ['ta', 'conj_ta', 'た']] as const
      const [k, server, label] = forms[Math.floor(Math.random() * 4)]
      return { card, prompt: card.written, answer: card.extra![k]!, serverMode: server, hint: t(`Ubah ke bentuk ${label}`, `Change to the ${label} form`) }
    }
    return { card, prompt: card.written, answer: card.meaning, serverMode: mode === 'listening' ? 'listening' : 'mc_jp', choices: distract(card.meaning, all.map((c) => c.meaning)) }
  })
}

export default function Practice({ mode }: { mode: string }) {
  const t = useT()
  const { cards, states } = useStore()
  const [level, setLevel] = useState('')
  const [onlySeen, setOnlySeen] = useState(false)
  if ((MODES as readonly string[]).includes(mode)) return <Session mode={mode as Mode} level={level} onlySeen={onlySeen} key={mode} />
  const info: Record<Mode, [IconName, string, string]> = {
    quiz: ['question-duotone', 'Quiz', t('Jepang → arti', 'Japanese → meaning')],
    reverse: ['arrows-left-right-duotone', t('Quiz balik', 'Reverse quiz'), t('Arti → Jepang', 'Meaning → Japanese')],
    listening: ['headphones-duotone', t('Mendengar', 'Listening'), t('Dengar lalu pilih arti', 'Hear it, pick the meaning')],
    kanji: ['translate-duotone', t('Kenali kanji', 'Kanji recognition'), t('Pilih cara baca', 'Pick the reading')],
    typing: ['keyboard-duotone', t('Ketik kosakata', 'Vocabulary typing'), t('Ketik romaji atau kana', 'Type romaji or kana')],
    conjugation: ['puzzle-piece-duotone', t('Perubahan kata kerja', 'Verb conjugation'), t('Tata bahasa: て, kamus, ない, た', 'Grammar: te, dictionary, nai, ta')],
  }
  const base = cards.filter((c) => (!level || c.level === level) && (!onlySeen || states.has(c.id)))
  return (
    <Page title={t('Pusat latihan', 'Practice Center')}>
      <div className="row"><select value={level} onChange={(e) => setLevel(e.target.value)}><LevelOptions cards={cards} /></select>
        <label className="check"><input type="checkbox" checked={onlySeen} onChange={(e) => setOnlySeen(e.target.checked)} />{t('Hanya yang sudah dipelajari', 'Only studied cards')}</label></div>
      <div className="grid2">{MODES.map((m) => {
        const n = pool(base, m).length
        return <button key={m} className="card tile" disabled={n < 4} onClick={() => go('/practice/' + m)}><Icon name={info[m][0]} size={30} className="tile-icon" /><b>{info[m][1]}</b><small className="muted">{info[m][2]}</small><small className="muted">{n} {t('kartu', 'cards')}</small></button>
      })}</div>
      <Empty icon="book-open-duotone" title="Reading & Listening JLPT">{t('Belum ada teks bacaan atau rekaman di bahan sumber, jadi bagian ini belum diisi. Mendengar memakai suara Jepang bawaan perangkat.', 'The source material has no reading passages or recordings yet. Listening uses your device’s Japanese voice.')}</Empty>
    </Page>
  )
}

function Session({ mode, level, onlySeen }: { mode: Mode; level: string; onlySeen: boolean }) {
  const t = useT()
  const { settings } = useSettings()
  const { cards, states, refreshProfile } = useStore()
  const make = () => build(cards, pool(cards.filter((c) => (!level || c.level === level) && (!onlySeen || states.has(c.id))), mode), mode, t)
  const [qs, setQs] = useState(make)
  const [i, setI] = useState(0)
  const [picked, setPicked] = useState<string | null>(null)
  const [typed, setTyped] = useState('')
  const [score, setScore] = useState({ right: 0, xp: 0 })
  const [wrong, setWrong] = useState<Card[]>([])
  const q = qs[i]
  const lock = useRef(false)
  const play = () => q && speak(q.card.reading || q.card.written, settings.rate)
  useEffect(() => { lock.current = false; if (mode === 'listening') setTimeout(play, 300) }, [q]) // eslint-disable-line

  const norm = (s: string) => toHiragana(s.replace(/[\s～〜。、.]/g, ''))
  function answer(value: string) {
    if (lock.current || !q) return
    lock.current = true
    const typedMode = !q.choices
    const sent = typedMode ? (/^[a-zA-Z'\-\s]+$/.test(value) ? romajiToKana(value) : value) : value
    const ok = typedMode ? [q.answer, ...(q.serverMode === 'typing' ? [q.card.written] : [])].some((a) => norm(a) === norm(sent)) : value === q.answer
    setPicked(sent || '—')
    setScore((s) => ({ ...s, right: s.right + (ok ? 1 : 0) }))
    if (!ok) setWrong((w) => [...w, q.card])
    rpc<{ xp: number }>('submit_practice', { p_card: q.card.id, p_mode: q.serverMode, p_answer: sent })
      .then((r) => setScore((s) => ({ ...s, xp: s.xp + r.xp }))).catch(() => {})
  }
  function next() {
    setPicked(null); setTyped(''); setI(i + 1)
    if (i + 1 >= qs.length) refreshProfile().catch(() => {})
  }
  const restart = () => { setQs(make()); setI(0); setPicked(null); setTyped(''); setScore({ right: 0, xp: 0 }); setWrong([]) }

  if (!qs.length) return <Page title={t('Latihan', 'Practice')} back="/practice"><Empty title={t('Kartu belum cukup', 'Not enough cards')} /></Page>
  if (!q) {
    return (
      <Page title={t('Hasil', 'Results')} back="/practice">
        <div className="card stack center pop"><Icon name={score.right >= 8 ? 'trophy-duotone' : 'barbell'} size={48} className="state-icon" /><h2>{score.right}/{qs.length}</h2><p><Diamonds value={score.xp} plus size={22} /></p><button className="btn primary big" onClick={restart}>{t('Main lagi', 'Play again')}</button></div>
        {wrong.length > 0 && <><h3>{t('Perlu diulang', 'Worth reviewing')}</h3><ul className="list">{wrong.map((c) => <li key={c.id} className="card"><Japanese card={c} /><div>{c.meaning}</div></li>)}</ul></>}
      </Page>
    )
  }
  const typedMode = !q.choices
  const correct = picked !== null && (typedMode ? [q.answer, ...(q.serverMode === 'typing' ? [q.card.written] : [])].some((a) => norm(a) === norm(picked)) : picked === q.answer)
  return (
    <Page title={<Progress value={i + 1} max={qs.length} />} back="/practice">
      {mode === 'listening' && !hasJapaneseVoice() && <div className="notice">{t('Suara Jepang belum terpasang. Aktifkan di pengaturan Text-to-Speech HP Anda.', 'No Japanese voice installed. Add it in your phone’s Text-to-Speech settings.')}</div>}
      <div className="prompt card">
        {mode === 'listening' && picked === null ? (canSpeak() ? <button className="btn primary big" onClick={play}><Icon name="speaker-high-fill" /> {t('Putar', 'Play')}</button> : <p>{t('Perangkat ini tidak mendukung suara.', 'This device has no speech support.')}</p>)
          : <span className={mode === 'reverse' || mode === 'typing' ? 'meaning' : 'jp-big'} lang={mode === 'reverse' || mode === 'typing' ? 'id' : 'ja'}>{q.prompt}</span>}
        {q.hint && <p className="muted">{q.hint}</p>}
      </div>
      {typedMode ? (
        <form className="stack" onSubmit={(e) => { e.preventDefault(); picked === null ? answer(typed) : next() }}>
          <input autoFocus autoCapitalize="none" autoCorrect="off" spellCheck={false} value={typed} onChange={(e) => setTyped(e.target.value)} readOnly={picked !== null} placeholder="taberu → たべる" />
          {typed && picked === null && /^[a-zA-Z'\-\s]+$/.test(typed) && <p className="center" lang="ja">{romajiToKana(typed)}</p>}
          {picked === null && <button className="btn primary big" disabled={!typed.trim()}>{t('Periksa', 'Check')}</button>}
        </form>
      ) : (
        <div className="choices">{q.choices!.map((c) => <button key={c} className={`choice ${picked === null ? '' : c === q.answer ? 'right' : c === picked ? 'wrong' : ''}`} disabled={picked !== null} onClick={() => answer(c)}>{c}</button>)}</div>
      )}
      {picked !== null && (
        <div className={`feedback ${correct ? 'right' : 'wrong'}`}>
          <b>{correct ? t('Benar!', 'Correct!') : t('Belum tepat', 'Not quite')}</b>
          <span><Japanese card={q.card} /> — {q.card.meaning}{mode === 'conjugation' && <> → <span lang="ja">{q.answer}</span></>}</span>
          <button className="btn invert" onClick={next}>{t('Lanjut', 'Next')}</button>
        </div>
      )}
    </Page>
  )
}
