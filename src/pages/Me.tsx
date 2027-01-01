import { useRef, useState } from 'react'
import { rpc, supabase } from '../lib/supabase'
import { go } from '../lib/router'
import { useT } from '../lib/settings'
import { useStore } from '../lib/data'
import { uploadPhoto } from '../lib/art'
import { levelOf } from '../lib/types'
import { useCounts } from '../lib/social'
import { openTutorial } from '../lib/tour'
import { Page, Loading, ErrorBox, errorText } from '../components/ui'
import Showcase from '../components/Showcase'
import Sheet from '../components/Sheet'
import Icon, { type IconName } from '../components/Icon'
import { Diamonds, League, Name } from '../components/Name'

type Menu = 'social' | 'progress' | 'more'

export default function Me() {
  const t = useT()
  const { profile, refreshProfile } = useStore()
  const [menu, setMenu] = useState<Menu | null>(null)
  const counts = useCounts()
  const [error, setError] = useState(''), [name, setName] = useState<string | null>(null), [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  if (!profile) return <Loading />

  const act = async (fn: () => Promise<unknown>) => {
    setError(''); setBusy(true)
    try { await fn(); await refreshProfile() } catch (e) { setError(friendly(errorText(e))) }
    setBusy(false)
  }
  const friendly = (m: string) => /size|exceeded|mime/i.test(m) ? t('Foto ditolak. Pakai JPG atau PNG.', 'Photo rejected. Use JPG or PNG.') : m
  const saveName = async (e: React.FormEvent) => {
    e.preventDefault()
    const { error } = await supabase.from('profiles').update({ display_name: name!.trim() }).eq('id', profile.id)
    if (error) return setError(error.message)
    setName(null); refreshProfile()
  }
  const news: Record<string, number> = { friends: counts.friends, chat: counts.chat, inbox: counts.mail }
  const groups: Record<Menu, { title: string; items: [string, IconName, string][] }> = {
    social: { title: t('Teman & chat', 'Friends & chat'), items: [['friends', 'users-three-duotone', t('Teman', 'Friends')], ['chat', 'chats-circle-duotone', 'Chat'], ['inbox', 'envelope-duotone', t('Kotak masuk', 'Inbox')]] },
    progress: { title: t('Progres', 'Progress'), items: [['checkin', 'calendar-check-duotone', t('Check-in harian', 'Daily check-in')], ['quests', 'trophy-duotone', 'Quest'], ['ranks', 'ranking-duotone', t('Peringkat', 'Ranking')], ['stats', 'chart-bar-duotone', t('Statistik', 'Statistics')]] },
    more: { title: t('Lainnya', 'More'), items: [['kana', 'translate-duotone', t('Starter pack kana', 'Kana starter pack')], ['tour', 'question-duotone', t('Ulangi tutorial', 'Replay tutorial')], ['settings', 'gear-six', t('Pengaturan', 'Settings')], ['about', 'info-duotone', t('Tentang', 'About')], ...(profile.role === 'admin' ? [['admin', 'shield-check-duotone', 'Admin'] as [string, IconName, string]] : [])] },
  }

  return (
    <Page title={t('Profil', 'Profile')}>
      <Showcase profile={profile} plate={name === null} footer={<span className="wallet"><Diamonds value={profile.diamonds ?? 0} size={22} /></span>}>
        {name === null ? <button className="bare name-btn" onClick={() => setName(profile.display_name)}><h2><Name verified={profile.verified && profile.role === 'admin'}>{profile.display_name}</Name></h2><Icon name="pencil-simple" size={16} /></button> :
          <form className="row" onSubmit={saveName}><input value={name} onChange={(e) => setName(e.target.value)} minLength={2} maxLength={24} required autoFocus /><button className="btn small primary" aria-label={t('Simpan', 'Save')}><Icon name="check" /></button></form>}
      </Showcase>
      <div className="row center"><button className="uid" onClick={() => navigator.clipboard?.writeText(profile.friend_code).then(() => setCopied(true))}>UID <b>{profile.friend_code}</b> <Icon name={copied ? 'check' : 'copy'} size={16} /></button></div>
      <div className="row center wrap">
        <input ref={file} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) act(() => uploadPhoto(profile.id, profile.photo, f)) }} />
        <button className="btn small" disabled={busy} onClick={() => file.current?.click()}><Icon name="camera" size={17} /> {profile.photo ? t('Ganti foto', 'Change photo') : t('Unggah foto', 'Upload photo')}</button>
        {profile.photo && <button className="btn small" disabled={busy} onClick={() => act(async () => { await rpc('set_photo', { p_path: null }); await supabase.storage.from('avatars').remove([profile.photo!]) })}><Icon name="trash" size={17} /> {t('Hapus foto', 'Remove photo')}</button>}
      </div>
      {error && <ErrorBox error={error} />}
      <div className="stats3 card"><div><b>{levelOf(profile.xp)}</b><small>Level</small></div><div><b>{profile.best_streak}</b><small>{t('Streak terbaik', 'Best streak')}</small></div><div><b><League rating={profile.rating} /></b><small>Liga</small></div></div>
      <div className="links two">
        <button onClick={() => go('/collection')}><Icon name="mask-happy-duotone" size={28} /><small>{t('Koleksi', 'Collection')}</small></button>
        <button onClick={() => setMenu('social')}><Icon name="chats-circle-duotone" size={28} /><small>{t('Teman & chat', 'Friends & chat')}</small>{counts.mail + counts.chat + counts.friends > 0 && <i className="count">{counts.mail + counts.chat + counts.friends}</i>}</button>
        <button onClick={() => setMenu('progress')}><Icon name="chart-bar-duotone" size={28} /><small>{t('Progres', 'Progress')}</small></button>
        <button onClick={() => setMenu('more')}><Icon name="dots-three-vertical" size={28} /><small>{t('Lainnya', 'More')}</small></button>
      </div>

      {menu && <Sheet label={menu} onClose={() => setMenu(null)}>
        <h2>{groups[menu].title}</h2>
        {groups[menu].items.map(([p, icon, label]) => <button key={p} className="btn menu-row" onClick={() => { setMenu(null); if (p === 'tour') openTutorial(); else go('/' + p) }}><Icon name={icon} size={22} /> {label}{news[p] > 0 && <i className="count">{news[p]}</i>}</button>)}
        {menu === 'more' && <button className="btn menu-row danger" onClick={() => supabase.auth.signOut().then(() => go('/'))}><Icon name="sign-out" size={22} /> {t('Keluar akun', 'Sign out')}</button>}
      </Sheet>}
    </Page>
  )
}
