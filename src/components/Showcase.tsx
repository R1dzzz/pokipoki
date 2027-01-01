import type { ReactNode } from 'react'
import { useT } from '../lib/settings'
import { CATALOG } from '../lib/catalog'
import { bgUrl, cosmeticName, itemUrl } from '../lib/art'
import Avatar from './Avatar'
import Nameplate from './Nameplate'
import Sparks from './Sparks'

type Look = { avatar: string; frame: string | null; accessory: string | null; background: string | null; title: string | null; photo: string | null; nameplate: string | null }

/** The profile as others see it: scenery, avatar, name, title. */
export default function Showcase({ profile, children, footer, plate = true }: { profile: Look; children: ReactNode; footer?: ReactNode; plate?: boolean }) {
  const t = useT()
  const title = profile.title ? CATALOG[profile.title] : null
  const scene = profile.background && CATALOG[profile.background] ? profile.background : 'bg_grid'
  const move = CATALOG[scene]?.fx
  return (
    <section className="showcase">
      <div className="scene" style={{ backgroundImage: `url(${bgUrl(scene)})` }}>{move && <Sparks type={move} n={move === 'clouds' ? 3 : 14} />}</div>
      <div className="showcase-body">
        <Avatar id={profile.avatar} frame={profile.frame} accessory={profile.accessory} photo={profile.photo} size={148} />
        {plate ? <Nameplate id={profile.nameplate} live>{children}</Nameplate> : children}
        {title && <span className="title-pill"><img src={itemUrl(title.art!)} width={20} height={20} alt="" />{cosmeticName(profile.title!, t)}</span>}
        {footer}
      </div>
    </section>
  )
}
