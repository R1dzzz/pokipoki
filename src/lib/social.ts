import { useEffect, useSyncExternalStore } from 'react'
import { rpc } from './supabase'

export type UserCard = { id: string; uid: string; display_name: string; avatar: string; frame: string | null; accessory: string | null; photo: string | null; verified: boolean; xp: number; rating: number }
export type FullUser = UserCard & {
  background: string | null; title: string | null; nameplate: string | null; best_streak: number; created_at: string; is_me: boolean; friends: number
  friendship: { id: number; status: 'pending' | 'accepted'; incoming: boolean } | null; blocked: boolean
}
export type Mail = { id: number; kind: 'news' | 'gift' | 'event'; title: string; body: string; diamonds: number; items: string[]; sent_at: string; expires_at: string | null; seen: boolean; claimed: boolean }
export const hasReward = (m: Pick<Mail, 'diamonds' | 'items'>) => m.diamonds > 0 || m.items.length > 0

export type Counts = { chat: number; mail: number; friends: number }
let counts: Counts = { chat: 0, mail: 0, friends: 0 }
const listeners = new Set<() => void>()
export function refreshCounts() {
  return rpc<Counts>('notif_counts').then((c) => { counts = c; listeners.forEach((f) => f()) }).catch(() => {})
}
export const useCounts = () => useSyncExternalStore((f) => { listeners.add(f); return () => { listeners.delete(f) } }, () => counts)
/** Mounted once: keeps the unread badges fresh while the app is on screen. */
export function useCountsPoll(userId: string | null) {
  useEffect(() => {
    counts = { chat: 0, mail: 0, friends: 0 }
    if (!userId) return
    const tick = () => { if (document.visibilityState === 'visible') refreshCounts() }
    tick()
    const timer = setInterval(tick, 20000)
    document.addEventListener('visibilitychange', tick)
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', tick) }
  }, [userId])
}

export function socialError(message: string, t: (a: string, b: string) => string) {
  const known: [string, string][] = [
    ['too_fast', t('Terlalu cepat. Tunggu sebentar.', 'Too fast. Wait a moment.')],
    ['muted', t('Kamu sedang dibisukan oleh admin.', 'An admin has muted you.')],
    ['blocked', t('Pesan tidak bisa dikirim ke pengguna ini.', 'You cannot message this user.')],
    ['bad_reply', t('Pesan yang dibalas sudah tidak ada.', 'The message you replied to is gone.')],
    ['bad_message', t('Pesan harus 1–500 huruf.', 'Messages must be 1–500 characters.')],
    ['user_not_found', t('Pengguna tidak ditemukan.', 'User not found.')],
    ['already_claimed', t('Hadiah ini sudah diklaim.', 'Already claimed.')],
    ['not_available', t('Hadiah ini sudah tidak tersedia.', 'This gift is no longer available.')],
    ['cannot_gift', t('Akunmu belum diizinkan mengirim hadiah.', 'You are not allowed to send gifts.')],
    ['bad_dates', t('Tanggal berakhir harus setelah tanggal mulai.', 'The end date must be after the start.')],
    ['bad_amount', t('Jumlah diamond 0 sampai 100.000.', 'Diamonds must be 0–100,000.')],
  ]
  return known.find(([k]) => message.includes(k))?.[1] ?? message
}
