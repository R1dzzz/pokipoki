import { useState } from 'react'
import { rpc } from '../lib/supabase'
import { useT, useSettings } from '../lib/settings'
import { useStore } from '../lib/data'
import { Page, Tabs, Loading, ErrorBox, useAsync, Progress, errorText } from '../components/ui'
import { cosmeticName } from '../lib/art'
import Icon from '../components/Icon'
import { Diamonds, Gem } from '../components/Name'

type Quest = { id: string; period: string; metric: string; target: number; xp: number; progress: number; claimed: boolean }
type Ach = { id: string; metric: string; target: number; progress: number; unlocked: boolean }
type Season = { id: string; starts_at: string; ends_at: string; my_xp: number; claimed: boolean }

export default function Quests() {
  const t = useT()
  const { settings } = useSettings()
  const { refreshProfile } = useStore()
  const [tab, setTab] = useState<'quests' | 'ach' | 'season'>('quests')
  const [msg, setMsg] = useState<React.ReactNode>('')
  const quests = useAsync(() => rpc<Quest[]>('get_quests'))
  const ach = useAsync(() => rpc<Ach[]>('get_achievements'))
  const seasons = useAsync(() => rpc<Season[]>('get_seasons'))
  const goal: Record<string, (n: number) => string> = {
    reviews: (n) => t(`Jawab ${n} kartu`, `Answer ${n} cards`),
    practice_correct: (n) => t(`${n} jawaban latihan benar`, `${n} correct practice answers`),
    battles: (n) => t(`Selesaikan ${n} battle`, `Finish ${n} battle(s)`),
    battle_wins: (n) => t(`Menangkan ${n} battle`, `Win ${n} battle(s)`),
    best_streak: (n) => t(`Streak ${n} hari`, `${n}-day streak`),
    friends: (n) => t(`Punya ${n} teman`, `Make ${n} friends`),
    mature: (n) => t(`Kuasai ${n} kartu (stabil 21+ hari)`, `Mature ${n} cards (21+ days)`),
  }
  const claim = async (fn: () => Promise<React.ReactNode>, reload: () => void) => {
    try { setMsg(await fn()); reload(); refreshProfile().catch(() => {}) } catch (e) { setMsg(errorText(e)) }
  }
  const current = tab === 'quests' ? quests : tab === 'ach' ? ach : seasons
  return (
    <Page title="Quest" back="/">
      <Tabs value={tab} onChange={setTab} items={[['quests', 'Quest'], ['ach', t('Pencapaian', 'Achievements')], ['season', t('Musim', 'Seasons')]]} />
      {msg && <div className="notice">{msg}</div>}
      {current.error ? <ErrorBox error={current.error} retry={current.reload} /> : !current.data && <Loading />}
      {tab === 'quests' && (['daily', 'weekly'] as const).map((p) => quests.data && (
        <section key={p}><h3>{p === 'daily' ? t('Harian', 'Daily') : t('Mingguan', 'Weekly')}</h3><ul className="list">{quests.data.filter((q) => q.period === p).map((q) => (
          <li key={q.id} className="card row"><div className="grow"><b>{goal[q.metric](q.target)}</b><Progress value={q.progress} max={q.target} /><small className="muted">{q.progress}/{q.target} · <Diamonds value={q.xp} plus size={14} /></small></div>
            <button className="btn small primary" disabled={q.claimed || q.progress < q.target} onClick={() => claim(async () => <Diamonds value={await rpc<number>('claim_quest', { p_id: q.id })} plus />, quests.reload)}>{q.claimed ? <Icon name="check" /> : t('Klaim', 'Claim')}</button></li>))}</ul></section>
      ))}
      {tab === 'ach' && <ul className="list">{ach.data?.map((a) => <li key={a.id} className={`card row ${a.unlocked ? '' : 'locked'}`}><Icon name={a.unlocked ? 'medal-duotone' : 'lock-simple'} size={28} className="tile-icon" /><div className="grow"><b>{a.id === 'first_review' ? t('Kartu pertama', 'First card') : goal[a.metric](a.target)}</b><Progress value={a.progress} max={a.target} /><small className="muted">{a.progress}/{a.target}</small></div></li>)}</ul>}
      {tab === 'season' && (
        <>
          <p className="muted small-text">{t('Setelah musim berakhir: 500 diamond → latar musim; 10 besar → bingkai emas; juara 1 → bingkai & gelar juara.', 'After a season ends: 500 diamonds → season background; top 10 → gold frame; 1st → champion frame and title.')}</p>
          <ul className="list">{seasons.data?.map((s) => {
            const over = new Date(s.ends_at).getTime() <= Date.now()
            return <li key={s.id} className="card row"><div className="grow"><b>{t('Musim', 'Season')} {s.id}</b><br /><small className="muted">{over ? t('Selesai', 'Ended') : t('Berakhir', 'Ends') + ' ' + new Date(s.ends_at).toLocaleDateString(settings.lang)} · {s.my_xp} <Gem size={13} /></small></div>
              {over && <button className="btn small primary" disabled={s.claimed || s.my_xp < 500} onClick={() => claim(async () => (await rpc<string[]>('claim_season', { p_id: s.id })).map((c) => cosmeticName(c, t)).join(', '), seasons.reload)}>{s.claimed ? <Icon name="check" /> : t('Klaim', 'Claim')}</button>}</li>
          })}</ul>
        </>
      )}
    </Page>
  )
}
