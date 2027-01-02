import { Component, lazy, Suspense, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import type { Grade } from 'ts-fsrs'
import { supabase, rpc } from './lib/supabase'
import { go, useRoute } from './lib/router'
import { applySettings, loadSettings, readJSON, writeJSON, SettingsContext, useSettings, useT, type Settings } from './lib/settings'
import { StoreContext, flushOutbox, loadCards, loadStates, queueReview, schedule, sendReview, type Store } from './lib/data'
import type { Card, Profile, ReviewState } from './lib/types'
import { Loading, errorText } from './components/ui'
import Icon, { type IconName } from './components/Icon'
import { bgUrl } from './lib/art'
import { useCounts, useCountsPoll } from './lib/social'
import { CATALOG } from './lib/catalog'
import { PokiMark } from './components/Logo'
import Tutorial from './components/Tutorial'
import NewYear from './components/NewYear'
import { NewsPopup, UpdatePopup } from './components/Popups'
import { onOpenTutorial } from './lib/tour'
import { syncPush } from './lib/push'
import { usePresencePing } from './lib/presence'

const Landing = lazy(() => import('./pages/Landing'))
const Auth = lazy(() => import('./pages/Auth'))
const Home = lazy(() => import('./pages/Home'))
const Learn = lazy(() => import('./pages/Learn'))
const Study = lazy(() => import('./pages/Study'))
const Decks = lazy(() => import('./pages/Decks'))
const Practice = lazy(() => import('./pages/Practice'))
const Battle = lazy(() => import('./pages/Battle'))
const Social = lazy(() => import('./pages/Social'))
const Quests = lazy(() => import('./pages/Quests'))
const Me = lazy(() => import('./pages/Me'))
const Collection = lazy(() => import('./pages/Collection'))
const Checkin = lazy(() => import('./pages/Checkin'))
const Stats = lazy(() => import('./pages/Stats'))
const SettingsPage = lazy(() => import('./pages/Settings'))
const About = lazy(() => import('./pages/About'))
const Profile_ = lazy(() => import('./pages/Profile'))
const Chat = lazy(() => import('./pages/Chat'))
const Inbox = lazy(() => import('./pages/Inbox'))
const EventPage = lazy(() => import('./pages/Event'))
const Kana = lazy(() => import('./pages/Kana'))
const Admin = lazy(() => import('./pages/Admin'))

export default function App() {
  const [settings, setSettings] = useState<Settings>(loadSettings)
  useEffect(() => applySettings(settings), [settings])
  const value = useMemo(() => ({ settings, set: (p: Partial<Settings>) => setSettings((s) => ({ ...s, ...p })) }), [settings])
  return <SettingsContext.Provider value={value}><Crash><Root /></Crash></SettingsContext.Provider>
}

class Crash extends Component<{ children: ReactNode }, { error?: string }> {
  state: { error?: string } = {}
  static getDerivedStateFromError(e: unknown) { return { error: errorText(e) } }
  render() {
    if (!this.state.error) return this.props.children
    return <div className="state"><strong>Terjadi kesalahan / Something went wrong</strong><p className="muted">{this.state.error}</p><button className="btn primary" onClick={() => location.reload()}>Muat ulang / Reload</button></div>
  }
}

function Root() {
  const t = useT()
  const route = useRoute()
  const [session, setSession] = useState<Session | null | undefined>()
  const [profile, setProfile] = useState<Profile | null>(null)
  const [cards, setCards] = useState<Card[]>([])
  const [states, setStates] = useState<Map<number, ReviewState>>(new Map())
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const userId = session?.user.id ?? null
  const { settings } = useSettings()
  useCountsPoll(userId)
  usePresencePing(userId)
  const [replay, setReplay] = useState(false)
  useEffect(() => onOpenTutorial(() => setReplay(true)), [])
  useEffect(() => { if (userId) syncPush() }, [userId])
  const counts = useCounts()
  const scene = profile?.background && CATALOG[profile.background] ? profile.background : 'bg_grid'

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = supabase.auth.onAuthStateChange((e, s) => { setSession(s); if (e === 'PASSWORD_RECOVERY') go('/settings') })
    return () => data.subscription.unsubscribe()
  }, [])

  const refreshProfile = useCallback(async () => {
    if (!userId) return setProfile(null)
    const { data, error } = await supabase.from('profiles').select('*').eq('id', userId).single()
    if (error) throw error
    setProfile(data as Profile)
    writeJSON(`pp_profile_${userId}`, data)
  }, [userId])

  const refresh = useCallback(async () => {
    setError(null)
    const key = userId ?? 'guest'
    // show the cached copy first so the app opens instantly on slow connections
    const cached = readJSON<Card[]>(`pp_cards_${key}`, [])
    setCards(cached)
    setStates(new Map(readJSON<ReviewState[]>(`pp_states_${key}`, []).map((s) => [s.card_id, s])))
    setProfile(userId ? readJSON<Profile | null>(`pp_profile_${userId}`, null) : null)
    setLoading(cached.length === 0)
    try {
      if (userId) await flushOutbox(userId)
      const [c, s] = await Promise.all([loadCards(userId), userId ? loadStates() : Promise.resolve([]), refreshProfile()])
      setCards(c)
      setStates(new Map(s.map((x) => [x.card_id, x])))
      writeJSON(`pp_cards_${key}`, c)
      writeJSON(`pp_states_${key}`, s)
    } catch (e) {
      setError(navigator.onLine ? errorText(e) : t('Sedang offline. Menampilkan data tersimpan.', 'You are offline. Showing saved data.'))
    } finally { setLoading(false) }
  }, [userId, refreshProfile]) // eslint-disable-line

  useEffect(() => { if (session !== undefined) refresh() }, [session === undefined, userId]) // eslint-disable-line
  useEffect(() => {
    if (!userId) return
    const online = () => flushOutbox(userId).then(refreshProfile).catch(() => {})
    addEventListener('online', online)
    return () => removeEventListener('online', online)
  }, [userId, refreshProfile])

  const review = useCallback(async (card: Card, rating: Grade) => {
    const now = new Date()
    const state = schedule(card.id, states.get(card.id), rating, now)
    if (!userId) return { state, xp: 0 } // guests keep nothing
    const next = new Map(states).set(card.id, state)
    setStates(next)
    writeJSON(`pp_states_${userId}`, [...next.values()])
    const pending = { card: card.id, rating, state, at: now.toISOString(), user: userId }
    let xp = 0
    try {
      if (!navigator.onLine) throw new Error('offline')
      xp = (await sendReview(pending)).xp
      setProfile((p) => (p ? { ...p, xp: p.xp + xp, diamonds: (p.diamonds ?? 0) + xp } : p))
    } catch (e) {
      if (!(e as { code?: string }).code) queueReview(pending)
      else throw e
    }
    return { state, xp }
  }, [states, userId])

  const store: Store = { userId, profile, cards, states, loading, error, refresh, refreshProfile, review }

  if (session === undefined) return <Loading />
  const path = route.split('?')[0]
  const [, head = '', arg = ''] = path.split('/')
  const bare = head === 'study' || (head === 'chat' && !!arg) // full-screen pages

  let page: ReactNode
  if (head === 'about') page = <About />
  else if (head === 'settings') page = <SettingsPage />
  else if (!session) {
    page = head === 'login' ? <Auth /> : head === 'study' && arg === 'guest' ? <Study scope="guest" /> : <Landing />
  } else {
    page = {
      '': <Home />, login: <Home />, learn: <Learn />, study: <Study scope={arg || 'due'} />, decks: <Decks deckId={arg} />,
      practice: <Practice mode={arg} />, battle: <Battle id={arg} />, friends: <Social tab="friends" />, ranks: <Social tab="ranks" />,
      quests: <Quests />, me: <Me />, collection: <Collection />, checkin: <Checkin />, stats: <Stats />, admin: <Admin arg={arg} />,
      u: <Profile_ who={arg} />, chat: <Chat room={arg} />, inbox: <Inbox />, event: <EventPage mail={arg} />, kana: <Kana lesson={arg} />,
    }[head] ?? <Home />
  }
  const nav: [string, IconName, IconName, string][] = [
    ['', 'house-duotone', 'house-fill', t('Beranda', 'Home')], ['learn', 'books-duotone', 'books-fill', t('Belajar', 'Learn')], ['practice', 'pencil-simple-line-duotone', 'pencil-simple-line-fill', t('Latihan', 'Practice')],
    ['battle', 'sword-duotone', 'sword-fill', 'Battle'], ['me', 'user-circle-duotone', 'user-circle-fill', t('Saya', 'Me')],
  ]
  return (
    <StoreContext.Provider value={store}>
      {settings.wallpaper && <div className="wallpaper" style={{ backgroundImage: `url(${bgUrl(scene)})` }} />}
      {session && !bare && (
        <nav className="nav">
          <button className="brand" onClick={() => go('/')}><PokiMark /> PokiPoki</button>
          {nav.map(([p, icon, active, label]) => <button key={p} className={head === p ? 'on' : ''} onClick={() => go('/' + p)}><span><Icon name={head === p ? active : icon} size={24} />{p === 'me' && counts.mail + counts.chat + counts.friends > 0 && <i className="dot" />}</span><small>{label}</small></button>)}
        </nav>
      )}
      {session && !(head === 'battle' && arg) && <Invites />}
      <UpdatePopup />
      {session && !bare && head !== 'battle' && profile && (profile.tutorial_done === false || replay
        ? <Tutorial onClose={() => { setReplay(false); setProfile((p) => (p ? { ...p, tutorial_done: true } : p)) }} />
        : <NewYear><NewsPopup /></NewYear>)}
      <div className={session && !bare ? 'with-nav' : ''} key={head}>
        <Suspense fallback={<Loading />}>{page}</Suspense>
      </div>
    </StoreContext.Provider>
  )
}

type Invite = { id: string; from_name: string }
function Invites() {
  const t = useT()
  const [invite, setInvite] = useState<Invite | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    const check = () => { if (document.visibilityState === 'visible') rpc<Invite[]>('my_invites').then((r) => setInvite(r[0] ?? null)).catch(() => {}) }
    check()
    const timer = setInterval(check, 8000)
    return () => clearInterval(timer)
  }, [])
  if (!invite) return null
  return (
    <div className="toast" role="alert">
      <Icon name="sword-duotone" size={24} /><span className="grow"><b>{invite.from_name}</b> {t('mengajak battle', 'invites you to battle')} {error && <em>{error}</em>}</span>
      <button className="btn small primary" onClick={async () => {
        try { await rpc('accept_invite', { p_id: invite.id }); setInvite(null); go('/battle/' + invite.id) }
        catch { setError(t('Undangan sudah berakhir', 'Invitation expired')) }
      }}>{t('Terima', 'Accept')}</button>
      <button className="btn small" onClick={() => { rpc('leave_battle', { p_id: invite.id }).catch(() => {}); setInvite(null) }}><Icon name="x" size={16} /></button>
    </div>
  )
}
