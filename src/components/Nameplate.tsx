import type { CSSProperties, ReactNode } from 'react'
import { CATALOG } from '../lib/catalog'
import { plateTopUrl, plateUrl } from '../lib/art'
import Sparks from './Sparks'

/** The decorated board behind a player's name. `live` adds the animated layers of its rarity. */
export default function Nameplate({ id, live, children }: { id?: string | null; live?: boolean; children: ReactNode }) {
  const item = id ? CATALOG[id] : undefined
  if (!item || item.kind !== 'nameplate') return <>{children}</>
  return (
    <span className={`plate r-${item.r} ink-${item.extra} ${live ? 'live' : ''}`}>
      {live && <i className="aura" />}
      <img src={plateUrl(id!)} alt="" />
      {item.top && <img className="top" src={plateTopUrl(id!)} alt="" />}
      {live && <i className="shine" style={{ '--mask': `url(${plateUrl(id!)})` } as CSSProperties} />}
      {live && <Sparks type="twinkle" n={item.r === 'mythic' ? 9 : 5} />}
      <span className="plate-text">{children}</span>
    </span>
  )
}
