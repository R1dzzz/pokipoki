import { useEffect, useState } from 'react'
import { rpc } from '../lib/supabase'
import { useCounts, type Mail } from '../lib/social'
import Sheet from '../components/Sheet'
import CheckinCard from '../components/CheckinCard'
import { readJSON, writeJSON } from '../lib/settings'
import { go } from '../lib/router'
import { useT, useSettings } from '../lib/settings'
import { useStore, pendingCount } from '../lib/data'
import { levelOf, xpForLevel, league } from '../lib/types'
import Icon, { type IconName } from '../components/Icon'
import { Diamonds, Name } from '../components/Name'
import { eventUrl, itemUrl } from '../lib/art'
import { Page, Progress, ErrorBox, Loading } from '../components/ui'

export default function Home() {
  const t = useT()
  const { settings } = useSettings()
  const { profile, cards, states, loading, error, refresh } = useStore()
  const counts = useCounts()
  const [more, setMore] = useState(false)
  if (!profile) return loading ? <Loading /> : <Page title="PokiPoki"><ErrorBox error={error ?? t('Profil belum termuat', 'Profile not loaded')} retry={refresh} /></Page>
  const now = Date.now()
  const due = cards.filter((c) => { const s = states.get(c.id); return s && new Date(s.due).getTime() <= now }).length
  const today = new Date().toDateString()
  const newToday = [...states.values()].filter((s) => s.reps === 1 && new Date(s.last_review).toDateString() === today).length
  const fresh = Math.max(0, Math.min(settings.newPerDay - newToday, cards.filter((c) => !states.has(c.id)).length))
  const level = levelOf(profile.xp), lo = xpForLevel(level), hi = xpForLevel(level + 1)
  const jakarta = (d: number) => new Date(d).toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' })
  const alive = profile.last_active === jakarta(now) || profile.last_active === jakarta(now - 864e5)
  const week = Array.from({ length: 7 }, (_, i) => new Date(now - (6 - i) * 864e5))
  const studied = new Set([...states.values()].map((s) => new Date(s.last_review).toDateString()))
  return (
    <Page title={<>{t('Halo,', 'Hi,')} <span className="dim"><Name verified={profile.verified && profile.role === 'admin'}>{profile.display_name}</Name></span></>} action={<div className="row head-actions">
      <button className="icon-btn" aria-label={t('Kotak masuk', 'Inbox')} onClick={() => go('/inbox')}><Icon name="envelope-simple" size={22} />{counts.mail > 0 && <i className="count">{counts.mail}</i>}</button>
      <button className="icon-btn" aria-label="Chat" onClick={() => go('/chat')}><Icon name="chat-circle-dots" size={22} />{counts.chat > 0 && <i className="count">{counts.chat}</i>}</button></div>}>
      <EventBanner />
      <CheckinCard />
      {counts.friends > 0 && <button className="notice wide tappable" onClick={() => go('/friends')}><Icon name="user-plus" /> <span className="grow">{counts.friends} {t('permintaan pertemanan baru', 'new friend requests')}</span><Icon name="arrow-right" /></button>}
      {error && <ErrorBox error={error} retry={refresh} />}
      {pendingCount() > 0 && <div className="notice">{pendingCount()} {t('jawaban menunggu sinkron', 'answers waiting to sync')}</div>}
      <div className="stats3 card">
        <div><b className="diamonds"><Icon name="fire-fill" size={20} className="flame" />{alive ? profile.streak : 0}</b><small>Streak</small></div>
        <div><b><Diamonds value={profile.diamonds ?? 0} size={20} /></b><small>Diamond</small></div>
        <div><b className="diamonds"><img src={itemUrl(league(profile.rating).art)} width={20} height={20} alt="" />{profile.rating}</b><small>{league(profile.rating).name}</small></div>
      </div>
      <div className="stack tight">
        <div className="row between small-text"><b>Level {level}</b><span className="muted">{hi - profile.xp} {t('diamond lagi ke level', 'diamonds to level')} {level + 1}</span></div>
        <Progress value={profile.xp - lo} max={hi - lo} />
      </div>
      <div className="week">{week.map((d) => <div key={d.toISOString()} className={`${studied.has(d.toDateString()) ? 'done' : ''} ${d.toDateString() === today ? 'today' : ''}`}><i />{d.toLocaleDateString(settings.lang, { weekday: 'short' })}<b>{d.getDate()}</b></div>)}</div>
      {states.size === 0 && <button className="card row starter" onClick={() => go('/kana')}>
        <span className="starter-kana" lang="ja" aria-hidden="true">あア</span>
        <span className="grow thread"><b>{t('Baru mulai? Kenali kana dulu', 'New here? Learn kana first')}</b><small className="muted">{t('Starter pack hiragana & katakana', 'Hiragana & katakana starter pack')}</small></span>
        <Icon name="arrow-right" />
      </button>}
      <section className="hero-card">
        <div><h2>{due + fresh} {t('kartu menunggu', 'cards waiting')}</h2><p>{due} {t('ulang', 'review')} · {fresh} {t('baru', 'new')}</p></div>
        <button className="btn invert big" disabled={!due && !fresh} onClick={() => go('/study/due')}>{t('Mulai', 'Start')} <Icon name="arrow-right" /></button>
      </section>
      {!loading && cards.length === 0 && <div className="notice">{t('Belum ada materi yang diterbitkan.', 'No material has been published yet.')} {profile.role === 'admin' && <a href="#/admin">{t('Buka panel admin', 'Open admin panel')}</a>}</div>}
      <div className="grid2">
        <button className="card tile" onClick={() => go('/quests')}><Icon name="trophy-duotone" size={30} className="tile-icon" /><b>Quest</b><small className="muted">{t('Harian & mingguan', 'Daily & weekly')}</small></button>
        <button className="card tile" onClick={() => setMore(true)}><Icon name="cards-duotone" size={30} className="tile-icon" /><b>{t('Menu lainnya', 'More')}</b><small className="muted">{t('Deck, peringkat, statistik', 'Decks, ranking, stats')}</small></button>
      </div>
      {more && <Sheet label={t('Menu lainnya', 'More')} onClose={() => setMore(false)}>
        <h2>{t('Menu lainnya', 'More')}</h2>
        {([['checkin', 'calendar-check-duotone', t('Check-in harian', 'Daily check-in')], ['decks', 'cards-duotone', t('Deck: buat & impor', 'Decks: create & import')], ['ranks', 'ranking-duotone', t('Peringkat', 'Ranking')], ['friends', 'users-three-duotone', t('Teman', 'Friends')], ['stats', 'chart-bar-duotone', t('Statistik', 'Statistics')]] as [string, IconName, string][]).map(([p, i, label]) => <button key={p} className="btn menu-row" onClick={() => go('/' + p)}><Icon name={i} size={22} /> {label}{p === 'friends' && counts.friends > 0 && <i className="count">{counts.friends}</i>}</button>)}
      </Sheet>}
    </Page>
  )
}

/** An unopened event gift takes the top of the screen, and pops up once per device. */
function EventBanner() {
  const t = useT()
  const counts = useCounts()
  const { profile } = useStore()
  const [mail, setMail] = useState<Mail | null>(null)
  const [popup, setPopup] = useState(false)
  useEffect(() => {
    let live = true
    rpc<Mail[]>('inbox').then((list) => {
      const m = list.find((x) => x.kind === 'event' && !x.claimed) ?? null
      if (!live) return
      setMail(m)
      if (m && !m.items.includes('ev_hitsuji') && !readJSON<number[]>('pp_event_seen', []).includes(m.id)) setPopup(true)
    }).catch(() => {})
    return () => { live = false }
  }, [counts.mail])
  if (!mail) return null
  const dismiss = () => { setPopup(false); writeJSON('pp_event_seen', [...readJSON<number[]>('pp_event_seen', []), mail.id]) }
  const openIt = () => { dismiss(); go('/event/' + mail.id) }
  return (
    <>
      <button className="event-banner" onClick={openIt}>
        <img src={eventUrl} alt="" width={960} height={640} />
        <span className="event-caption"><b>{mail.title}</b><span className="btn primary small"><Icon name="gift-fill" size={16} /> {t('Buka hadiah', 'Open gift')}</span></span>
      </button>
      {popup && profile?.tutorial_done !== false && <Sheet label={mail.title} onClose={dismiss}>
        <div className="event-art"><img src={eventUrl} alt="" /></div>
        <h2 className="center">{mail.title}</h2>
        {mail.body && <p className="center muted">{mail.body}</p>}
        <button className="btn primary big" onClick={openIt}><Icon name="gift-fill" /> {t('Buka hadiah', 'Open gift')}</button>
        <button className="btn" onClick={dismiss}>{t('Nanti', 'Later')}</button>
      </Sheet>}
    </>
  )
}
