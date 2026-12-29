import { useState } from 'react'
import { rpc, supabase } from '../lib/supabase'
import { go } from '../lib/router'
import { useT } from '../lib/settings'
import { useStore } from '../lib/data'
import { levelOf, league } from '../lib/types'
import { Page, Tabs, Loading, ErrorBox, useAsync, errorText } from '../components/ui'
import Avatar from '../components/Avatar'

const NAMES: Record<string, [string, string]> = {
  av_kitsune: ['Kitsune', 'Kitsune'], av_neko: ['Neko', 'Neko'], av_hana: ['Hana', 'Hana'], av_ren: ['Ren', 'Ren'], av_tanuki: ['Tanuki', 'Tanuki'], av_yuki: ['Yuki', 'Yuki'], av_sora: ['Sora', 'Sora'], av_oni: ['Oni kecil', 'Little oni'],
  ic_fuji: ['Fuji', 'Fuji'], ic_onigiri: ['Onigiri', 'Onigiri'], ic_torii: ['Torii', 'Torii'], ic_daruma: ['Daruma', 'Daruma'],
  fr_line: ['Garis', 'Line'], fr_sakura: ['Sakura', 'Sakura'], fr_wave: ['Ombak', 'Wave'], fr_gold: ['Emas', 'Gold'], fr_champion: ['Juara', 'Champion'],
  bg_grid: ['Kisi', 'Grid'], bg_seigaiha: ['Seigaiha', 'Seigaiha'], bg_sunset: ['Senja', 'Sunset'], bg_stars: ['Malam berbintang', 'Starry night'], bg_season: ['Musim', 'Season'],
  ac_hachimaki: ['Hachimaki', 'Hachimaki'], ac_glasses: ['Kacamata', 'Glasses'], ac_flower: ['Bunga', 'Flower'], ac_crown: ['Mahkota', 'Crown'],
  tl_newbie: ['Pendatang Baru', 'Newcomer'], tl_diligent: ['Si Rajin', 'The Diligent'], tl_scholar: ['Cendekia', 'Scholar'], tl_master: ['Sensei', 'Sensei'], tl_duelist: ['Pendekar', 'Duelist'], tl_friend: ['Sahabat', 'Companion'], tl_iron: ['Tekad Baja', 'Iron Will'], tl_champion: ['Juara Musim', 'Season Champion'],
}
export const cosmeticName = (id: string, t: (a: string, b: string) => string) => (NAMES[id] ? t(...NAMES[id]) : id)

type Cos = { id: string; kind: 'avatar' | 'frame' | 'background' | 'accessory' | 'title'; unlock_type: string; unlock_value: string; owned: boolean }

export default function Me() {
  const t = useT()
  const { profile, refreshProfile } = useStore()
  const [kind, setKind] = useState<Cos['kind']>('avatar')
  const [error, setError] = useState(''), [name, setName] = useState<string | null>(null)
  const cos = useAsync(async () => { await rpc('get_achievements'); return rpc<Cos[]>('my_cosmetics') })
  if (!profile) return <Loading />
  const equip = async (id: string | null) => {
    setError('')
    try { await rpc('equip', { p_kind: kind, p_id: id }); await refreshProfile() } catch (e) { setError(errorText(e)) }
  }
  const saveName = async (e: React.FormEvent) => {
    e.preventDefault()
    const { error } = await supabase.from('profiles').update({ display_name: name!.trim() }).eq('id', profile.id)
    if (error) return setError(error.message)
    setName(null); refreshProfile()
  }
  const lock = (c: Cos) => c.unlock_type === 'level' ? `Level ${c.unlock_value}` : c.unlock_type === 'season' ? t('Hadiah musim', 'Season reward') : t('Pencapaian', 'Achievement')
  return (
    <Page title={t('Profil', 'Profile')} action={<button className="icon-btn" onClick={() => go('/settings')} aria-label="Settings">⚙</button>}>
      <section className={`profile-hero ${profile.background ?? 'bg_grid'}`}>
        <Avatar id={profile.avatar} frame={profile.frame} accessory={profile.accessory} size={96} />
        {name === null ? <button className="bare" onClick={() => setName(profile.display_name)}><h2>{profile.display_name} ✎</h2></button> :
          <form className="row" onSubmit={saveName}><input value={name} onChange={(e) => setName(e.target.value)} minLength={2} maxLength={24} required autoFocus /><button className="btn small primary">✓</button></form>}
        {profile.title && <span className="badge ok">{cosmeticName(profile.title, t)}</span>}
        <div className="stats3"><div><b>{levelOf(profile.xp)}</b><small>Level</small></div><div><b>{profile.best_streak}</b><small>{t('Streak terbaik', 'Best streak')}</small></div><div><b>{league(profile.rating).icon} {profile.rating}</b><small>{league(profile.rating).name}</small></div></div>
      </section>
      <div className="chips">
        {([['quests', '🏆 Quest'], ['friends', '👥 ' + t('Teman', 'Friends')], ['ranks', '📈 ' + t('Peringkat', 'Ranking')], ['stats', '📊 ' + t('Statistik', 'Stats')], ['about', 'ⓘ ' + t('Tentang', 'About')], ...(profile.role === 'admin' ? [['admin', '🛠 Admin']] : [])] as [string, string][]).map(([p, l]) => <button key={p} onClick={() => go('/' + p)}>{l}</button>)}
      </div>
      <h3>{t('Koleksi', 'Collection')}</h3>
      <Tabs value={kind} onChange={setKind} items={[['avatar', 'Avatar'], ['frame', t('Bingkai', 'Frame')], ['background', t('Latar', 'Back')], ['accessory', t('Aksesori', 'Extra')], ['title', t('Gelar', 'Title')]]} />
      {error && <ErrorBox error={error} />}
      {cos.error ? <ErrorBox error={cos.error} retry={cos.reload} /> : !cos.data ? <Loading /> : (
        <div className="collection">
          {kind !== 'avatar' && <button className={`card tile ${profile[kind] === null ? 'on' : ''}`} onClick={() => equip(null)}><span className="state-icon">∅</span><small>{t('Kosong', 'None')}</small></button>}
          {cos.data.filter((c) => c.kind === kind).map((c) => (
            <button key={c.id} disabled={!c.owned} className={`card tile ${profile[kind] === c.id ? 'on' : ''}`} onClick={() => equip(c.id)}>
              {kind === 'avatar' ? <Avatar id={c.id} size={56} /> : kind === 'frame' ? <Avatar id={profile.avatar} frame={c.id} size={56} /> : kind === 'accessory' ? <Avatar id={profile.avatar} accessory={c.id} size={56} /> : kind === 'background' ? <span className={`swatch ${c.id}`} /> : <span className="state-icon">🎖️</span>}
              <small>{cosmeticName(c.id, t)}</small>{!c.owned && <small className="muted">🔒 {lock(c)}</small>}
            </button>))}
        </div>
      )}
      <button className="btn" onClick={() => supabase.auth.signOut().then(() => go('/'))}>{t('Keluar akun', 'Sign out')}</button>
    </Page>
  )
}
