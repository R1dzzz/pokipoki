import { CATALOG } from '../lib/catalog'
import { frameUrl, itemUrl, photoUrl } from '../lib/art'

export default function Avatar({ id, frame, accessory, photo, size = 48 }: { id: string; frame?: string | null; accessory?: string | null; photo?: string | null; size?: number }) {
  const face = CATALOG[id] ?? CATALOG.av_kitsune
  const acc = accessory ? CATALOG[accessory] : undefined
  const framed = !!frame && !!CATALOG[frame]
  return (
    <span className={`avatar ${framed ? 'framed' : ''}`} style={{ width: size, height: size }}>
      <span className="avatar-body">
        <span className="avatar-disc" style={{ ['--tint' as string]: face.extra }}>
          {photo ? <img className="photo" src={photoUrl(photo)} alt="" loading="lazy" /> : <img className="face-art" src={itemUrl(face.art!)} alt="" />}
        </span>
        {acc && <img className={`acc acc-${acc.extra}`} src={itemUrl(acc.art!)} alt="" />}
      </span>
      {framed && <img className="avatar-frame" src={frameUrl(frame!)} alt="" />}
    </span>
  )
}
