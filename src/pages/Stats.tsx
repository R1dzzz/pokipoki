import { supabase, fetchAll } from '../lib/supabase'
import { useT, useSettings } from '../lib/settings'
import { useStore } from '../lib/data'
import { Page, Loading, ErrorBox, useAsync, Empty } from '../components/ui'

type Log = { card_id: number; rating: number; state_before: number; reviewed_at: string }

export default function Stats() {
  const t = useT()
  const { settings } = useSettings()
  const { cards, states } = useStore()
  const logs = useAsync(() => fetchAll<Log>((from, to) => supabase.from('review_logs').select('card_id,rating,state_before,reviewed_at')
    .gte('reviewed_at', new Date(Date.now() - 30 * 864e5).toISOString()).order('reviewed_at', { ascending: false }).range(from, to)))
  const all = [...states.values()]
  const count = (f: (s: (typeof all)[number]) => boolean) => all.filter(f).length
  const data = logs.data ?? []
  const reviews = data.filter((l) => l.state_before === 2)
  const retention = reviews.length ? Math.round((reviews.filter((l) => l.rating > 1).length / reviews.length) * 100) : null
  const days = Array.from({ length: 14 }, (_, i) => new Date(Date.now() - (13 - i) * 864e5))
  const perDay = days.map((d) => data.filter((l) => new Date(l.reviewed_at).toDateString() === d.toDateString()).length)
  const max = Math.max(1, ...perDay)
  const forecast = Array.from({ length: 7 }, (_, i) => count((s) => { const n = Math.max(0, Math.floor((new Date(s.due).getTime() - Date.now()) / 864e5)); return n === i }))
  const byId = new Map(cards.map((c) => [c.id, c]))
  return (
    <Page title={t('Statistik', 'Statistics')} back="/">
      <div className="stats3 card"><div><b>{retention === null ? '—' : retention + '%'}</b><small>{t('Retensi 30 hari', '30-day retention')}</small></div><div><b>{data.length}</b><small>{t('Jawaban', 'Reviews')}</small></div><div><b>{all.length}</b><small>{t('Kartu dimulai', 'Cards started')}</small></div></div>
      <div className="stats3 card"><div><b>{count((s) => s.state === 1 || s.state === 3)}</b><small>Learning</small></div><div><b>{count((s) => s.state === 2 && s.stability < 21)}</b><small>Young</small></div><div><b>{count((s) => s.state === 2 && s.stability >= 21)}</b><small>Mature</small></div></div>
      {logs.error ? <ErrorBox error={logs.error} retry={logs.reload} /> : !logs.data ? <Loading /> : (
        <>
          <section className="card"><h3>{t('Aktivitas 14 hari', 'Last 14 days')}</h3><div className="bars">{perDay.map((n, i) => <div key={i} title={`${n}`}><small>{n || ''}</small><i style={{ height: `${(n / max) * 100}%` }} /><span>{days[i].getDate()}</span></div>)}</div></section>
          <section className="card"><h3>{t('Jadwal 7 hari ke depan', 'Due in the next 7 days')}</h3><div className="bars">{forecast.map((n, i) => <div key={i}><small>{n || ''}</small><i style={{ height: `${(n / Math.max(1, ...forecast)) * 100}%` }} /><span>{i === 0 ? t('Kini', 'Now') : '+' + i}</span></div>)}</div></section>
          <h3>{t('Riwayat terakhir', 'Recent history')}</h3>
          {data.length === 0 ? <Empty icon="chart-bar-duotone" title={t('Belum ada riwayat', 'No history yet')} /> :
            <ul className="list">{data.slice(0, 30).map((l, i) => <li key={i} className="card row"><span className="jp" lang="ja">{byId.get(l.card_id)?.written ?? '—'}</span><span className="grow muted">{byId.get(l.card_id)?.meaning}</span><span className="badge">{['Again', 'Hard', 'Good', 'Easy'][l.rating - 1]}</span><small className="muted">{new Date(l.reviewed_at).toLocaleDateString(settings.lang, { day: 'numeric', month: 'short' })}</small></li>)}</ul>}
        </>
      )}
    </Page>
  )
}
