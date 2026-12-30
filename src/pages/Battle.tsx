import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase, rpc } from '../lib/supabase'
import { go } from '../lib/router'
import { useT } from '../lib/settings'
import { useStore } from '../lib/data'
import { LevelOptions, Page, Tabs, Empty, Loading, ErrorBox, useAsync, errorText, Progress } from '../components/ui'
import Avatar from '../components/Avatar'
import Icon from '../components/Icon'
import { Diamonds, League, Name, useBadges } from '../components/Name'

export default function Battle({ id }: { id: string }) {
  return id ? <Room id={id} key={id} /> : <Lobby />
}

type History = { id: string; mode: string; finished_at: string; my_score: number; opp_score: number; opp_name: string; result: string; delta: number }

function Lobby() {
  const t = useT()
  const { profile, cards } = useStore()
  const [mode, setMode] = useState<'casual' | 'ranked'>('casual')
  const [level, setLevel] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState('')
  const history = useAsync(() => rpc<History[]>('battle_history'))
  async function find() {
    setBusy(true); setError('')
    try { go('/battle/' + (await rpc<string>('find_match', { p_mode: mode, p_level: level || null }))) }
    catch (e) { setError(battleError(errorText(e), t)) }
    setBusy(false)
  }
  return (
    <Page title="Battle" sub={profile ? <><League rating={profile.rating} label /> · {profile.rating}</> : ''}>
      <Tabs value={mode} onChange={setMode} items={[['casual', 'Casual'], ['ranked', 'Ranked']]} />
      <section className="card stack">
        <p className="muted">{mode === 'ranked' ? t('Menang menaikkan rating liga. Lawan yang sama hanya mengubah rating 3 kali sehari.', 'Wins raise your league rating. The same opponent only counts 3 times a day.') : t('Santai, tanpa mengubah rating.', 'Relaxed, rating is unaffected.')} {t('10 soal, 12 detik per soal, jawaban cepat dapat bonus.', '10 questions, 12 seconds each, faster answers score more.')}</p>
        <select value={level} onChange={(e) => setLevel(e.target.value)}><LevelOptions cards={cards} /></select>
        <p className="row reward"><span>{t('Menang', 'Win')} <Diamonds value={120} /></span><span>{t('Seri', 'Draw')} <Diamonds value={80} /></span><span>{t('Kalah', 'Loss')} <Diamonds value={50} /></span></p>
        {error && <ErrorBox error={error} />}
        <button className="btn primary big" onClick={find} disabled={busy}><Icon name="sword-duotone" /> {t('Cari lawan', 'Find match')}</button>
        <button className="btn" onClick={() => go('/friends')}><Icon name="users-three-duotone" /> {t('Ajak teman', 'Invite a friend')}</button>
      </section>
      <h3>{t('Riwayat pertandingan', 'Match history')}</h3>
      {history.error ? <ErrorBox error={history.error} retry={history.reload} /> : !history.data ? <Loading /> : history.data.length === 0 ? <Empty icon="sword-duotone" title={t('Belum ada pertandingan', 'No matches yet')} /> :
        <ul className="list">{history.data.map((h) => <li key={h.id} className="card row"><span className={`result ${h.result}`}>{h.result === 'win' ? t('Menang', 'Win') : h.result === 'loss' ? t('Kalah', 'Loss') : t('Seri', 'Draw')}</span><div className="grow"><b>{h.opp_name}</b><br /><small className="muted">{h.mode} · {new Date(h.finished_at).toLocaleDateString()}</small></div><b>{h.my_score}–{h.opp_score}</b>{h.delta !== 0 && <small>{h.delta > 0 ? '+' : ''}{h.delta}</small>}</li>)}</ul>}
    </Page>
  )
}
export const battleError = (m: string, t: (a: string, b: string) => string) =>
  m.includes('not_enough_cards') ? t('Materi terbitan belum cukup untuk battle (minimal 4 kartu).', 'Not enough published cards for a battle (need 4).') : m

type Player = { id: string; name: string; avatar: string; frame: string | null; accessory: string | null; rating: number }
type BState = {
  status: 'waiting' | 'active' | 'finished' | 'cancelled'; mode: string; round: number; total: number; round_started_at: string; server_now: string
  me: 'host' | 'guest'; winner: string | null; host_score: number; guest_score: number; delta: number
  host: Player; guest: Player | null; question: { prompt: string; reading: string; choices: string[] } | null; my_choice: number | null
  last: { prompt: string; answer: string; mine: boolean | null; theirs: boolean | null } | null
}

function Room({ id }: { id: string }) {
  const t = useT()
  const { userId, refreshProfile } = useStore()
  const [s, setS] = useState<BState>()
  const [error, setError] = useState('')
  const [picked, setPicked] = useState<{ round: number; choice: number } | null>(null)
  const offset = useRef(0)
  const [now, setNow] = useState(Date.now())
  const status = useRef('')

  const load = useCallback(async () => {
    try {
      const data = await rpc<BState>('battle_state', { p_id: id })
      offset.current = new Date(data.server_now).getTime() - Date.now()
      status.current = data.status
      setS(data); setError('')
      if (data.status === 'finished') refreshProfile().catch(() => {})
    } catch (e) { setError(errorText(e)) }
  }, [id, refreshProfile])

  useEffect(() => {
    load()
    // realtime pushes score changes; the slow poll covers dropped connections and timeouts
    const channel = supabase.channel('battle-' + id)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'battles', filter: `id=eq.${id}` }, () => { load() })
      .subscribe()
    const poll = setInterval(() => { if (status.current !== 'finished' && status.current !== 'cancelled') load() }, 2000)
    const clock = setInterval(() => setNow(Date.now()), 200)
    return () => { supabase.removeChannel(channel); clearInterval(poll); clearInterval(clock) }
  }, [id, load])

  const badges = useBadges([s?.host.id, s?.guest?.id])

  if (!s) return error ? <Page title="Battle" back="/battle"><ErrorBox error={error} retry={load} /></Page> : <Loading />
  const mine = s.me === 'host' ? s.host : s.guest!
  const foe = s.me === 'host' ? s.guest : s.host
  const myScore = s.me === 'host' ? s.host_score : s.guest_score
  const foeScore = s.me === 'host' ? s.guest_score : s.host_score
  const leave = async () => {
    if (s.status === 'active' && !confirm(t('Keluar berarti kalah. Yakin?', 'Leaving counts as a loss. Sure?'))) return
    if (s.status !== 'finished') await rpc('leave_battle', { p_id: id }).catch(() => {})
    go('/battle')
  }
  const elapsed = (now + offset.current - new Date(s.round_started_at).getTime()) / 1000
  const choice = s.my_choice ?? (picked?.round === s.round ? picked.choice : null)
  const answer = async (i: number) => {
    setPicked({ round: s.round, choice: i })
    try { await rpc('submit_answer', { p_id: id, p_round: s.round, p_choice: i }); load() } catch (e) { setError(errorText(e)); setPicked(null) }
  }
  const side = (p: Player | null, score: number) => (
    <div className="side">{p ? <Avatar id={p.avatar} frame={p.frame} accessory={p.accessory} photo={badges[p.id]?.photo} size={64} /> : <div className="spinner" />}<small><Name verified={p ? badges[p.id]?.verified : false}>{p?.name ?? '…'}</Name></small><b>{score}</b></div>
  )
  return (
    <Page title={s.mode === 'ranked' ? 'Ranked Battle' : 'Casual Battle'} action={<button className="btn small" onClick={leave}>{s.status === 'finished' || s.status === 'cancelled' ? t('Tutup', 'Close') : t('Keluar', 'Leave')}</button>}>
      {error && <ErrorBox error={error} retry={load} />}
      <div className="versus card">{side(mine, myScore)}<span className="vs">VS</span>{side(foe, foeScore)}</div>
      {s.status === 'waiting' && <Loading label={t('Menunggu lawan… biarkan halaman ini terbuka.', 'Waiting for an opponent… keep this page open.')} />}
      {s.status === 'cancelled' && <Empty icon="prohibit" title={t('Pertandingan dibatalkan', 'Match cancelled')} />}
      {s.status === 'active' && (elapsed < 0 ? (
        <div className="card center stack pop">
          {s.last && <><b className={s.last.mine ? 'ok-text' : 'bad-text'}>{s.last.mine ? t('Benar!', 'Correct!') : t('Meleset', 'Missed')}</b><p><span lang="ja">{s.last.prompt}</span> = {s.last.answer}</p><small className="muted">{t('Lawan', 'Opponent')}: <Icon name={s.last.theirs ? 'check' : 'x'} size={14} /></small></>}
          <h2>{t('Bersiap', 'Get ready')} {Math.ceil(-elapsed)}</h2>
        </div>
      ) : s.question && (
        <>
          <Progress value={Math.max(0, 12 - elapsed)} max={12} />
          <div className="prompt card"><small className="muted">{s.round + 1}/{s.total}</small><span className="jp-big" lang="ja">{s.question.prompt}</span>{s.question.reading && s.question.reading !== s.question.prompt && <span className="muted" lang="ja">{s.question.reading}</span>}</div>
          <div className="choices">{s.question.choices.map((c, i) => <button key={c} className={`choice ${choice === i ? 'picked' : ''}`} disabled={choice !== null || elapsed > 12} onClick={() => answer(i)}>{c}</button>)}</div>
          {choice !== null && <p className="muted center">{t('Terkunci. Menunggu lawan…', 'Locked in. Waiting for opponent…')}</p>}
        </>
      ))}
      {s.status === 'finished' && (
        <div className="card center stack pop">
          <Icon name={s.winner === userId ? 'trophy-duotone' : s.winner ? 'barbell' : 'users-three-duotone'} size={52} className="state-icon" />
          <h2>{s.winner === userId ? t('Menang!', 'You win!') : s.winner ? t('Kalah', 'You lose') : t('Seri', 'Draw')}</h2>
          <p>{myScore} – {foeScore}</p>
          {s.mode === 'ranked' && <p>{s.delta >= 0 ? '+' : ''}{s.delta} rating</p>}
          <button className="btn primary big" onClick={() => go('/battle')}>{t('Kembali ke lobi', 'Back to lobby')}</button>
        </div>
      )}
    </Page>
  )
}
