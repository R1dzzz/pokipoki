import type { CSSProperties } from 'react'
import { CATALOG } from '../lib/catalog'
import { frameTopUrl, frameUrl, itemUrl, photoUrl } from '../lib/art'
import Sparks from './Sparks'

export default function Avatar({ id, frame, accessory, photo, size = 48, online }: { id: string; frame?: string | null; accessory?: string | null; photo?: string | null; size?: number; online?: boolean }) {
  const face = CATALOG[id] ?? CATALOG.av_kitsune
  const acc = accessory ? CATALOG[accessory] : undefined
  const ring = frame ? CATALOG[frame] : undefined
  // lists stay still; only a large avatar (profile, preview) is animated
  const live = !!ring && size >= 100
  return (
    <span className={`avatar ${ring ? `framed r-${ring.r}` : ''} ${live ? 'live' : ''}`} style={{ width: size, height: size }}>
      {online && <i className="online-dot" role="img" aria-label="Online" />}
      {live && <i className="aura" />}
      <span className="avatar-body">
        <span className="avatar-disc" style={{ ['--tint' as string]: face.extra }}>
          {photo ? <img className="photo" src={photoUrl(photo)} alt="" loading="lazy" /> : <img className="face-art" src={itemUrl(face.art!)} alt="" />}
        </span>
        {acc && <img className={`acc acc-${acc.extra}`} src={itemUrl(acc.art!)} alt="" />}
      </span>
      {ring && <img className="avatar-frame" src={frameUrl(frame!)} alt="" />}
      {ring?.top && <img className="avatar-frame top" src={frameTopUrl(frame!)} alt="" />}
      {live && <i className="shine" style={{ '--mask': `url(${frameUrl(frame!)})` } as CSSProperties} />}
      {live && (ring!.r === 'legendary' || ring!.r === 'mythic') && <Sparks type="rise" n={ring!.r === 'mythic' ? 10 : 6} />}
      {live && ring!.r === 'mythic' && <i className="orbit"><b /><b /><b /></i>}
    </span>
  )
}
