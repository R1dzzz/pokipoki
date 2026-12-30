import { useRef, useState } from 'react'
import { rpc, supabase } from '../lib/supabase'
import { go } from '../lib/router'
import { useT } from '../lib/settings'
import { useStore } from '../lib/data'
import { CATALOG, type Item } from '../lib/catalog'
import { bgUrl, cosmeticName, itemUrl, uploadPhoto } from '../lib/art'
import { levelOf, type Profile } from '../lib/types'
import { Page, Tabs, Loading, ErrorBox, useAsync, errorText } from '../components/ui'
import Avatar from '../components/Avatar'
import Sheet from '../components/Sheet'
import Icon, { type IconName } from '../components/Icon'
import { Diamonds, League, Name } from '../components/Name'

type Kind = Item['kind']
type Cos = { id: string; kind: Kind; unlock_type: string; unlock_value: string | null; price: number | null; owned: boolean }

export default function Me() {
  const t = useT()
  const { profile, refreshProfile } = useStore()
  const [kind, setKind] = useState<Kind>('avatar')
  const [mine, setMine] = useState(false)
  const [error, setError] = useState(''), [name, setName] = useState<string | null>(null), [busy, setBusy] = useState(false)
  const [open, setOpen] = useState<Cos | null>(null)
  const file = useRef<HTMLInputElement>(null)
  const cos = useAsync(async () => { await rpc('get_achievements'); return rpc<Cos[]>('my_cosmetics') })
  if (!profile) return <Loading />

  const act = async (fn: () => Promise<unknown>) => {
    setError(''); setBusy(true)
    try { await fn(); await refreshProfile() } catch (e) { setError(friendly(errorText(e))) }
    setBusy(false)
  }
  const friendly = (m: string) => m.includes('not_enough_diamonds') ? t('Diamond belum cukup.', 'Not enough diamonds.')
    : m.includes('already_owned') ? t('Sudah kamu miliki.', 'Already yours.')
    : /size|exceeded|mime/i.test(m) ? t('Foto ditolak. Pakai JPG atau PNG.', 'Photo rejected. Use JPG or PNG.') : m
  const saveName = async (e: React.FormEvent) => {
    e.preventDefault()
    const { error } = await supabase.from('profiles').update({ display_name: name!.trim() }).eq('id', profile.id)
    if (error) return setError(error.message)
    setName(null); refreshProfile()
  }
  const all = cos.data?.filter((c) => c.kind === kind && CATALOG[c.id]) ?? []
  const shown = mine ? all.filter((c) => c.owned) : all
  const tabs: [Kind, IconName, string][] = [['avatar', 'smiley', 'Avatar'], ['frame', 'circle-dashed', t('Bingkai', 'Frame')], ['background', 'image', t('Latar', 'Scene')], ['accessory', 'eyeglasses', t('Aksesori', 'Extras')], ['title', 'crown-simple', t('Gelar', 'Title')]]
  const links: [string, IconName, string][] = [['quests', 'trophy-duotone', 'Quest'], ['friends', 'users-three-duotone', t('Teman', 'Friends')], ['ranks', 'ranking-duotone', t('Peringkat', 'Ranking')], ['stats', 'chart-bar-duotone', t('Statistik', 'Stats')], ['about', 'info-duotone', t('Tentang', 'About')], ...(profile.role === 'admin' ? [['admin', 'shield-check-duotone', 'Admin'] as [string, IconName, string]] : [])]

  return (
    <Page title={t('Profil', 'Profile')} action={<button className="icon-btn" onClick={() => go('/settings')} aria-label={t('Pengaturan', 'Settings')}><Icon name="gear-six" /></button>}>
      <Showcase profile={profile}>
        {name === null ? <button className="bare name-btn" onClick={() => setName(profile.display_name)}><h2><Name verified={profile.verified && profile.role === 'admin'}>{profile.display_name}</Name></h2><Icon name="pencil-simple" size={16} /></button> :
          <form className="row" onSubmit={saveName}><input value={name} onChange={(e) => setName(e.target.value)} minLength={2} maxLength={24} required autoFocus /><button className="btn small primary" aria-label={t('Simpan', 'Save')}><Icon name="check" /></button></form>}
      </Showcase>
      <div className="row center wrap">
        <input ref={file} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) act(() => uploadPhoto(profile.id, profile.photo, f)) }} />
        <button className="btn small" disabled={busy} onClick={() => file.current?.click()}><Icon name="camera" size={17} /> {profile.photo ? t('Ganti foto', 'Change photo') : t('Unggah foto', 'Upload photo')}</button>
        {profile.photo && <button className="btn small" disabled={busy} onClick={() => act(async () => { await rpc('set_photo', { p_path: null }); await supabase.storage.from('avatars').remove([profile.photo!]) })}><Icon name="trash" size={17} /> {t('Hapus foto', 'Remove photo')}</button>}
      </div>
      {error && <ErrorBox error={error} />}
      <div className="stats3 card"><div><b>{levelOf(profile.xp)}</b><small>Level</small></div><div><b>{profile.best_streak}</b><small>{t('Streak terbaik', 'Best streak')}</small></div><div><b><League rating={profile.rating} /></b><small>Liga</small></div></div>
      <div className="links">{links.map(([p, icon, label]) => <button key={p} onClick={() => go('/' + p)}><Icon name={icon} size={26} /><small>{label}</small></button>)}</div>

      <div className="row between"><h3>{t('Koleksi', 'Collection')}</h3>{cos.data && <small className="muted">{cos.data.filter((c) => c.owned).length}/{cos.data.length} {t('dimiliki', 'owned')}</small>}</div>
      <div className="cats" role="tablist">{tabs.map(([k, icon, label]) => <button key={k} role="tab" aria-selected={k === kind} className={k === kind ? 'on' : ''} onClick={() => setKind(k)}><Icon name={icon} size={22} /><small>{label}</small></button>)}</div>
      <Tabs value={mine ? 'mine' : 'all'} onChange={(v) => setMine(v === 'mine')} items={[['all', t('Semua', 'All')], ['mine', t('Milik saya', 'Mine')]]} />
      {cos.error ? <ErrorBox error={cos.error} retry={cos.reload} /> : !cos.data ? <Loading /> : (
        <div className={`collection k-${kind}`} key={kind + String(mine)}>
          {kind !== 'avatar' && <button className={`item none ${profile[kind] === null ? 'on' : ''}`} disabled={busy} onClick={() => act(() => rpc('equip', { p_kind: kind, p_id: null }))}><span className="item-art"><Icon name="prohibit" size={30} /></span><b>{t('Kosong', 'None')}</b></button>}
          {shown.map((c, i) => (
            <button key={c.id} className={`item ${profile[kind] === c.id && !(kind === 'avatar' && profile.photo) ? 'on' : ''} ${c.owned ? '' : 'locked'}`} style={{ ['--i' as string]: Math.min(i, 11) }} onClick={() => setOpen(c)}>
              <span className="item-art"><Art id={c.id} /></span>
              <b>{cosmeticName(c.id, t)}</b>
              <Status item={c} equipped={profile[kind] === c.id} />
            </button>))}
        </div>
      )}
      {open && <Detail item={cos.data?.find((c) => c.id === open.id) ?? open} profile={profile} onClose={() => setOpen(null)} reload={cos.reload} />}
      <button className="btn" onClick={() => supabase.auth.signOut().then(() => go('/'))}><Icon name="sign-out" /> {t('Keluar akun', 'Sign out')}</button>
    </Page>
  )
}

/** The profile as others see it: scenery, avatar, name, title. */
function Showcase({ profile, children }: { profile: Profile; children: React.ReactNode }) {
  const t = useT()
  const title = profile.title ? CATALOG[profile.title] : null
  return (
    <section className="showcase">
      <div className="scene" style={{ backgroundImage: `url(${bgUrl(profile.background && CATALOG[profile.background] ? profile.background : 'bg_grid')})` }} />
      <div className="showcase-body">
        <Avatar id={profile.avatar} frame={profile.frame} accessory={profile.accessory} photo={profile.photo} size={132} />
        {children}
        {title && <span className="title-pill"><img src={itemUrl(title.art!)} width={20} height={20} alt="" />{cosmeticName(profile.title!, t)}</span>}
        <span className="wallet"><Diamonds value={profile.diamonds ?? 0} size={22} /></span>
      </div>
    </section>
  )
}

function Art({ id }: { id: string }) {
  const item = CATALOG[id]
  if (item.kind === 'background') return <img className="art-scene" src={bgUrl(id, true)} alt="" loading="lazy" />
  if (item.kind === 'frame') return <img className="art-frame" src={`/art/frame/${id}.webp`} alt="" loading="lazy" />
  return <img className="art-item" src={itemUrl(item.art!)} alt="" loading="lazy" />
}

function Status({ item, equipped }: { item: Cos; equipped: boolean }) {
  const t = useT()
  if (equipped) return <small className="state-tag used"><Icon name="check-circle-fill" size={13} /> {t('Dipakai', 'In use')}</small>
  if (item.owned) return <small className="state-tag">{t('Dimiliki', 'Owned')}</small>
  if (item.price) return <small className="state-tag"><Diamonds value={item.price} size={14} /></small>
  return <small className="state-tag"><Icon name="lock-simple-fill" size={12} /> {item.unlock_type === 'season' ? t('Hadiah musim', 'Season') : t('Pencapaian', 'Achievement')}</small>
}

function Detail({ item, profile, onClose, reload }: { item: Cos; profile: Profile; onClose: () => void; reload: () => void }) {
  const t = useT()
  const { refreshProfile } = useStore()
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [bought, setBought] = useState(false)
  const equipped = profile[item.kind] === item.id && !(item.kind === 'avatar' && profile.photo)
  const short = item.price ? item.price - (profile.diamonds ?? 0) : 0
  const preview: Profile = { ...profile, [item.kind]: item.id, ...(item.kind === 'avatar' ? { photo: null } : {}) }
  const rarity = !item.price ? (item.unlock_type === 'free' ? t('Gratis', 'Free') : t('Eksklusif', 'Exclusive'))
    : item.price <= 200 ? t('Biasa', 'Common') : item.price <= 500 ? t('Langka', 'Rare') : item.price <= 1000 ? t('Epik', 'Epic') : t('Legenda', 'Legendary')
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
      <Showcase profile={preview}><h2 className={bought ? 'pop' : ''}>{cosmeticName(item.id, t)}</h2></Showcase>
      <div className="row between"><span className="badge">{rarity}</span>{item.price && !item.owned ? <b><Diamonds value={item.price} /></b> : null}</div>
      {error && <ErrorBox error={error} />}
      {bought && <p className="center ok-text">{t('Berhasil dibeli!', 'Purchased!')}</p>}
      {equipped ? <button className="btn big" disabled><Icon name="check" /> {t('Sedang dipakai', 'In use')}</button>
        : item.owned ? <button className="btn primary big" disabled={busy} onClick={() => run(async () => { await rpc('equip', { p_kind: item.kind, p_id: item.id }); onClose() })}>{t('Pakai', 'Use')}</button>
          : item.price ? <button className="btn primary big" disabled={busy || short > 0} onClick={() => run(async () => { await rpc('buy_cosmetic', { p_id: item.id }); setBought(true) })}>{short > 0 ? <>{t('Kurang', 'Need')} <Diamonds value={short} /></> : <>{t('Beli', 'Buy')} <Diamonds value={item.price} /></>}</button>
            : <p className="notice">{item.unlock_type === 'season' ? t('Hanya bisa didapat sebagai hadiah akhir musim.', 'Only awarded at the end of a season.') : `${t('Terbuka setelah', 'Unlocks after')}: ${goals[item.unlock_value ?? ''] ?? item.unlock_value}`}</p>}
      {short > 0 && !item.owned && <p className="muted small-text center">{t('Kumpulkan diamond dengan belajar kartu, latihan, quest, dan battle.', 'Earn diamonds by studying, practising, quests and battles.')}</p>}
      <button className="btn" onClick={onClose}>{t('Tutup', 'Close')}</button>
    </Sheet>
  )
}
