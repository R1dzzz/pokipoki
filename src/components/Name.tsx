import { useEffect, useState } from 'react'
import { rpc } from '../lib/supabase'
import { itemUrl, GEM } from '../lib/art'
import { league } from '../lib/types'
import Icon from './Icon'

export type Badge = { id: string; photo: string | null; verified: boolean; nameplate: string | null }

/** Photo and blue check for a list of players. Missing data just means neither is shown. */
export function useBadges(ids: (string | undefined)[]) {
  const [map, setMap] = useState<Record<string, Badge>>({})
  const key = ids.filter(Boolean).sort().join(',')
  useEffect(() => {
    if (!key) return
    let live = true
    rpc<Badge[]>('badges', { p_ids: key.split(',') }).then((r) => live && setMap(Object.fromEntries(r.map((b) => [b.id, b])))).catch(() => {})
    return () => { live = false }
  }, [key])
  return map
}

export function Name({ children, verified }: { children: React.ReactNode; verified?: boolean }) {
  return <span className="name"><span className="name-text">{children}</span>{verified && <Icon name="seal-check-fill" className="verified" size={18} label="Terverifikasi" />}</span>
}

export const Gem = ({ size = 18 }: { size?: number }) => <img className="gem" src={itemUrl(GEM)} width={size} height={size} alt="diamond" />
export const Diamonds = ({ value, plus, size }: { value: number; plus?: boolean; size?: number }) =>
  <span className="diamonds"><Gem size={size} />{plus ? '+' : ''}{value.toLocaleString('id-ID')}</span>

export function League({ rating, label }: { rating: number; label?: boolean }) {
  const l = league(rating)
  return <span className="diamonds"><img src={itemUrl(l.art)} width={18} height={18} alt={l.name} />{label ? l.name : rating}</span>
}
