import { useT } from '../lib/settings'
import { CATALOG } from '../lib/catalog'
import { cosmeticName, rarityName } from '../lib/art'
import { ItemArt } from './Rewards'

export type Share =
  | { kind: 'item'; id: string; note?: string }
  | { kind: 'card'; written: string; reading: string; meaning: string; level: string | null; note?: string }

/** What someone is showing off in chat. Spans only, so it can sit inside a message bubble. */
export default function ShareCard({ share }: { share: Share }) {
  const t = useT()
  const note = share.note && <span className="share-note">{share.note}</span>
  if (share.kind === 'card') {
    return (
      <>
        <span className="share study-card">
          <span className="share-head">{t('Kartu dipelajari', 'Card studied')}{share.level && <i>{share.level}</i>}</span>
          <span className="share-jp" lang="ja">{share.written}</span>
          {share.reading && share.reading !== share.written && <span className="share-reading" lang="ja">{share.reading}</span>}
          <span className="share-meaning">{share.meaning}</span>
        </span>
        {note}
      </>
    )
  }
  const item = CATALOG[share.id]
  if (!item) return <span>{t('Perbarui aplikasi untuk melihat koleksi ini.', 'Update the app to see this item.')}</span>
  const kind = { avatar: 'Avatar', frame: t('Bingkai', 'Frame'), background: t('Latar', 'Scene'), accessory: t('Aksesori', 'Extra'), title: t('Gelar', 'Title'), nameplate: t('Border nama', 'Name border') }
  return (
    <>
      <span className={`share trophy r-${item.r} k-${item.kind}`}>
        <span className="share-head">{t('Pamer koleksi', 'From my collection')}</span>
        <span className="share-art"><ItemArt id={share.id} /></span>
        <b>{cosmeticName(share.id, t)}</b>
        <span className="share-tags"><i className="rarity-chip">{rarityName(item.r)}</i><small>{kind[item.kind]}</small></span>
      </span>
      {note}
    </>
  )
}
