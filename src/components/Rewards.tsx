import { useT } from '../lib/settings'
import { CATALOG } from '../lib/catalog'
import { bgUrl, cosmeticName, frameTopUrl, frameUrl, itemUrl, plateTopUrl, plateUrl, GEM } from '../lib/art'

export function ItemArt({ id }: { id: string }) {
  const item = CATALOG[id]
  if (!item) return null
  if (item.kind === 'frame') return <span className="art-stack frame"><img src={frameUrl(id)} alt="" loading="lazy" />{item.top && <img src={frameTopUrl(id)} alt="" loading="lazy" />}</span>
  if (item.kind === 'nameplate') return <span className="art-stack plate-thumb"><img src={plateUrl(id)} alt="" loading="lazy" />{item.top && <img src={plateTopUrl(id)} alt="" loading="lazy" />}</span>
  if (item.kind === 'background') return <img className="art-scene" src={bgUrl(id, true)} alt="" loading="lazy" />
  return <img className="art-item" src={itemUrl(item.art!)} alt="" loading="lazy" />
}

export default function Rewards({ diamonds, items }: { diamonds: number; items: string[] }) {
  const t = useT()
  const kind = { avatar: 'Avatar', frame: t('Bingkai', 'Frame'), background: t('Latar', 'Scene'), accessory: t('Aksesori', 'Extra'), title: t('Gelar', 'Title'), nameplate: t('Border nama', 'Name border') }
  return (
    <ul className="rewards">
      {diamonds > 0 && <li style={{ ['--i' as string]: 0 }}><span className="item-art"><img className="art-item" src={itemUrl(GEM)} alt="" /></span><b>{diamonds.toLocaleString('id-ID')}</b><small>Diamond</small></li>}
      {items.filter((id) => CATALOG[id]).map((id, i) => <li key={id} style={{ ['--i' as string]: i + 1 }}><span className="item-art"><ItemArt id={id} /></span><b>{cosmeticName(id, t)}</b><small>{kind[CATALOG[id].kind]}</small></li>)}
    </ul>
  )
}
