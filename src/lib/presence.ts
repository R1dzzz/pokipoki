import { useEffect, useState } from 'react'
import { rpc } from './supabase'

export type Presence = Record<string, { online: boolean; seen: string }>

/** Tells the server the app is on screen. Friends see this as "online". */
export function usePresencePing(userId: string | null) {
  useEffect(() => {
    if (!userId) return
    const ping = (here: boolean) => { rpc('ping', { p_here: here }).catch(() => {}) }
    const change = () => ping(document.visibilityState === 'visible')
    change()
    const timer = setInterval(() => { if (document.visibilityState === 'visible') ping(true) }, 60_000)
    document.addEventListener('visibilitychange', change)
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', change) }
  }, [userId])
}

/** Online state of accepted friends only; the server leaves everyone else out. */
export function useFriendsPresence() {
  const [map, setMap] = useState<Presence>({})
  useEffect(() => {
    let live = true
    const load = () => { if (document.visibilityState === 'visible') rpc<Presence>('friends_presence').then((r) => live && setMap(r ?? {})).catch(() => {}) }
    load()
    const timer = setInterval(load, 30_000)
    document.addEventListener('visibilitychange', load)
    return () => { live = false; clearInterval(timer); document.removeEventListener('visibilitychange', load) }
  }, [])
  return map
}

export function presenceText(p: Presence[string], t: (id: string, en: string) => string) {
  if (p.online) return 'Online'
  const d = new Date(p.seen), today = d.toDateString() === new Date().toDateString()
  const when = today ? d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) : d.toLocaleDateString(t('id-ID', 'en-GB'), { day: 'numeric', month: 'short' })
  return t('Terakhir dilihat ', 'Last seen ') + when
}
