import { useState } from 'react'
import { rpc } from '../lib/supabase'
import { useT } from '../lib/settings'
import { useStore } from '../lib/data'
import { CATALOG, type Item } from '../lib/catalog'
import { cosmeticName, isNew, rarityName, RARITIES } from '../lib/art'
import { type Profile } from '../lib/types'
import { Page, Tabs, Loading, ErrorBox, useAsync, errorText } from '../components/ui'
import Showcase from '../components/Showcase'
import Sheet from '../components/Sheet'
import Icon, { type IconName } from '../components/Icon'
import { Diamonds } from '../components/Name'
import { ItemArt } from '../components/Rewards'
import { ShareSheet } from '../components/Share'

type Kind = Item['kind']
type Cos = { id: string; kind: Kind; unlock_type: string; unlock_value: string | null; price: number | null; owned: boolean }

const rank = (id: string) => (isNew(id) ? 0 : 1) * 10 + RARITIES.indexOf(CATALOG[id].r)

export default function Collection() {
  const t = useT()
  const { profile, refreshProfile } = useStore()
  const [kind, setKind] = useState<Kind>('avatar')
  const [mine, setMine] = useState(false)
  const [error, setError] = useState(''), [busy, setBusy] = useState(false)
  const [open, setOpen] = useState<Cos | null>(null)
  const cos = useAsync(async () => { await rpc('get_achievements'); return rpc<Cos[]>('my_cosmetics') })
  if (!profile) return <Loading />

  const act = async (fn: () => Promise<unknown>) => {
    setError(''); setBusy(true)
    try { await fn(); await refreshProfile() } catch (e) { setError(errorText(e)) }
    setBusy(false)
  }
  const known = cos.data?.filter((c) => CATALOG[c.id]) ?? []
  // new items first, then by rarity
  const all = known.filter((c) => c.kind === kind).sort((a, b) => rank(a.id) - rank(b.id))
  const shown = mine ? all.filter((c) => c.owned) : all
  const fresh = new Set(known.filter((c) => isNew(c.id)).map((c) => c.kind))
  const tabs: [Kind, IconName, string][] = [['avatar', 'smiley', 'Avatar'], ['frame', 'circle-dashed', t('Bingkai', 'Frame')], ['nameplate', 'identification-badge', 'Border'], ['background', 'image', t('Latar', 'Scene')], ['accessory', 'eyeglasses', t('Aksesori', 'Extras')], ['title', 'crown-simple', t('Gelar', 'Title')]]

  return (
    <Page title={t('Koleksi', 'Collection')} back="/me" action={<span className="wallet"><Diamonds value={profile.diamonds ?? 0} size={22} /></span>}>
      {error && <ErrorBox error={error} />}
      {cos.data && <small className="muted">{known.filter((c) => c.owned).length}/{known.length} {t('dimiliki', 'owned')}</small>}
      <div className="cats" role="tablist">{tabs.map(([k, icon, label]) => <button key={k} role="tab" aria-selected={k === kind} className={k === kind ? 'on' : ''} onClick={() => setKind(k)}><Icon name={icon} size={22} /><small>{label}</small>{fresh.has(k) && <i className="new-dot" aria-label={t('ada yang baru', 'has new items')} />}</button>)}</div>
      <Tabs value={mine ? 'mine' : 'all'} onChange={(v) => setMine(v === 'mine')} items={[['all', t('Semua', 'All')], ['mine', t('Milik saya', 'Mine')]]} />
      {cos.error ? <ErrorBox error={cos.error} retry={cos.reload} /> : !cos.data ? <Loading /> : (
        <div className={`collection k-${kind}`} key={kind + String(mine)}>
          {kind !== 'avatar' && <button className={`item none ${!profile[kind] ? 'on' : ''}`} disabled={busy} onClick={() => act(() => rpc('equip', { p_kind: kind, p_id: null }))}><span className="item-art"><Icon name="prohibit" size={30} /></span><b>{t('Kosong', 'None')}</b></button>}
          {shown.map((c, i) => (
            <button key={c.id} className={`item r-${CATALOG[c.id].r} ${profile[kind] === c.id && !(kind === 'avatar' && profile.photo) ? 'on' : ''} ${c.owned ? '' : 'locked'}`} style={{ ['--i' as string]: Math.min(i, 11) }} onClick={() => setOpen(c)}>
              {isNew(c.id) && <i className="new-tag">{t('Baru', 'New')}</i>}
              <span className="item-art"><ItemArt id={c.id} /></span>
              <b>{cosmeticName(c.id, t)}</b>
              <span className="rarity">{rarityName(CATALOG[c.id].r)}</span>
              <Status item={c} equipped={profile[kind] === c.id} />
            </button>))}
        </div>
      )}
      {open && <Detail item={cos.data?.find((c) => c.id === open.id) ?? open} profile={profile} onClose={() => setOpen(null)} reload={cos.reload} />}
    </Page>
  )
}

const lockedLabel = (type: string, t: (a: string, b: string) => string) =>
  type === 'event' ? 'Event' : type === 'season' ? t('Hadiah musim', 'Season') : type === 'checkin' ? 'Check-in' : t('Pencapaian', 'Achievement')

function Status({ item, equipped }: { item: Cos; equipped: boolean }) {
  const t = useT()
  if (equipped) return <small className="state-tag used"><Icon name="check-circle-fill" size={13} /> {t('Dipakai', 'In use')}</small>
  if (item.owned) return <small className="state-tag">{t('Dimiliki', 'Owned')}</small>
  if (item.price) return <small className="state-tag"><Diamonds value={item.price} size={14} /></small>
  return <small className="state-tag"><Icon name="lock-simple-fill" size={12} /> {lockedLabel(item.unlock_type, t)}</small>
}

function Detail({ item, profile, onClose, reload }: { item: Cos; profile: Profile; onClose: () => void; reload: () => void }) {
  const t = useT()
  const { refreshProfile } = useStore()
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [bought, setBought] = useState(false)
  const [sharing, setSharing] = useState(false)
  const equipped = profile[item.kind] === item.id && !(item.kind === 'avatar' && profile.photo)
  const short = item.price ? item.price - (profile.diamonds ?? 0) : 0
  const preview: Profile = { ...profile, [item.kind]: item.id, ...(item.kind === 'avatar' ? { photo: null } : {}) }
  const rarity = CATALOG[item.id].r
  const effects: Record<string, string> = {
    common: t('Tampilan klasik', 'Classic look'), rare: t('Cahaya berdenyut', 'Pulsing glow'), epic: t('Cahaya + kilau menyapu', 'Glow and shine sweep'),
    legendary: t('Kilau, partikel, ornamen bergerak', 'Shine, particles, moving ornaments'), mythic: t('Semua efek + orbit cahaya', 'Every effect plus orbiting lights'),
  }
  const goals: Record<string, string> = {
    streak_7: t('Streak 7 hari', '7-day streak'), streak_30: t('Streak 30 hari', '30-day streak'), streak_100: t('Streak 100 hari', '100-day streak'),
    reviews_500: t('Jawab 500 kartu', 'Answer 500 cards'), reviews_5000: t('Jawab 5000 kartu', 'Answer 5000 cards'), practice_100: t('100 latihan benar', '100 correct practice answers'),
    mature_100: t('Kuasai 100 kartu', 'Mature 100 cards'), wins_1: t('Menangkan 1 battle', 'Win 1 battle'), wins_25: t('Menangkan 25 battle', 'Win 25 battles'), friends_3: t('Punya 3 teman', 'Make 3 friends'),
  }
  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true); setError('')
    try { await fn(); await refreshProfile(); reload() } catch (e) { setError(errorText(e)) }
    setBusy(false)
  }
  return (
    <Sheet label={cosmeticName(item.id, t)} onClose={onClose}>
      <Showcase profile={preview} footer={<span className="wallet"><Diamonds value={profile.diamonds ?? 0} size={22} /></span>}><h2>{profile.display_name}</h2></Showcase>
      <div className={`detail-head r-${rarity}`}>
        <h3 className={bought ? 'pop' : ''}>{cosmeticName(item.id, t)}</h3>
        <span className="rarity-chip">{rarityName(rarity)}</span>
        {isNew(item.id) && <span className="badge hot">{t('Baru', 'New')}</span>}
        {item.price && !item.owned ? <b className="price"><Diamonds value={item.price} /></b> : null}
      </div>
      {(item.kind === 'frame' || item.kind === 'nameplate') && <small className="muted">{item.kind === 'nameplate' && rarity === 'mythic' ? t('Semua efek: kilau, bintang berkelip, ornamen bergerak', 'Every effect: shine, twinkling stars, moving ornaments') : effects[rarity]}</small>}
      {error && <ErrorBox error={error} />}
      {bought && <p className="center ok-text">{t('Berhasil dibeli!', 'Purchased!')}</p>}
      {equipped ? <button className="btn big" disabled><Icon name="check" /> {t('Sedang dipakai', 'In use')}</button>
        : item.owned ? <button className="btn primary big" disabled={busy} onClick={() => run(async () => { await rpc('equip', { p_kind: item.kind, p_id: item.id }); onClose() })}>{t('Pakai', 'Use')}</button>
          : item.price ? <button className="btn primary big" disabled={busy || short > 0} onClick={() => run(async () => { await rpc('buy_cosmetic', { p_id: item.id }); setBought(true) })}>{short > 0 ? <>{t('Kurang', 'Need')} <Diamonds value={short} /></> : <>{t('Beli', 'Buy')} <Diamonds value={item.price} /></>}</button>
            : <p className="notice">{item.unlock_type === 'event' ? t('Hadiah event Tahun Baru. Tidak dijual di toko.', 'A New Year event gift. Not sold in the shop.') : item.unlock_type === 'season' ? t('Hanya bisa didapat sebagai hadiah akhir musim.', 'Only awarded at the end of a season.') : item.unlock_type === 'checkin' ? t('Hadiah eksklusif check-in harian. Tidak dijual di toko.', 'A daily check-in exclusive. Not sold in the shop.') : `${t('Terbuka setelah', 'Unlocks after')}: ${goals[item.unlock_value ?? ''] ?? item.unlock_value}`}</p>}
      {short > 0 && !item.owned && <p className="muted small-text center">{t('Kumpulkan diamond dengan belajar kartu, latihan, quest, battle, dan check-in.', 'Earn diamonds by studying, practising, quests, battles and check-ins.')}</p>}
      {item.owned && <button className="btn" onClick={() => setSharing(true)}><Icon name="share-network" /> {t('Bagikan ke chat', 'Share to chat')}</button>}
      {sharing && <ShareSheet pick={{ ref: item.id, share: { kind: 'item', id: item.id } }} onClose={() => setSharing(false)} />}
      <button className="btn" onClick={onClose}>{t('Tutup', 'Close')}</button>
    </Sheet>
  )
}
