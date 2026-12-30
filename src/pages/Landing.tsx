import { go } from '../lib/router'
import { useT } from '../lib/settings'
import { useStore } from '../lib/data'
import Icon from '../components/Icon'
import { PokiMark } from '../components/Logo'

export default function Landing() {
  const t = useT()
  const { cards, loading } = useStore()
  const fan = [['山', 'やま'], ['水', 'みず'], ['学ぶ', 'まなぶ'], ['花', 'はな'], ['空', 'そら']]
  return (
    <main className="landing">
      <header className="landing-bar">
        <span className="brand"><PokiMark /> PokiPoki</span>
        <button className="btn small" onClick={() => go('/login')}>{t('Masuk', 'Sign in')}</button>
      </header>
      <section className="hero">
        <h1>{t('Satu kartu setiap hari,', 'One card at a time,')}<br /><span>{t('sampai bisa.', 'until it sticks.')}</span></h1>
        <p className="muted">{t('Flashcard bahasa Jepang → Indonesia dengan jadwal ulang FSRS, latihan, dan battle langsung. Gratis selamanya, tanpa paket premium.', 'Japanese → Indonesian flashcards with FSRS scheduling, practice and live battles. Free forever, no premium tier.')}</p>
        <div className="row center">
          <button className="btn primary big" onClick={() => go('/login')}>{t('Daftar gratis', 'Sign up free')}</button>
          <button className="btn big" onClick={() => go('/study/guest')} disabled={loading}>{t('Coba 10 kartu', 'Try 10 cards')}</button>
        </div>
        <div className="fan" aria-hidden>{fan.map(([k, r], i) => <div key={k} className="fan-card" style={{ ['--i' as string]: i - 2 }}><small>{r}</small><b lang="ja">{k}</b></div>)}</div>
        {!loading && cards.length === 0 && <p className="muted">{t('Kartu contoh belum diterbitkan oleh admin.', 'Sample cards have not been published yet.')}</p>}
      </section>
      <section className="features">
        {([['brain-duotone', 'FSRS', t('Kartu muncul lagi tepat sebelum Anda lupa.', 'Cards return just before you forget.')],
          ['sword-duotone', 'Battle', t('Soal sama, skor langsung, penilaian di server.', 'Same questions, live score, judged on the server.')],
          ['mask-happy-duotone', 'RPG', t('Diamond, streak, quest, liga, dan koleksi.', 'Diamonds, streaks, quests, leagues and a collection.')],
          ['device-mobile-duotone', t('Ringan', 'Light'), t('Bisa dipasang di HP dan tetap jalan saat sinyal lemah.', 'Installable and keeps working on weak signal.')]] as const).map(([i, h, p]) => (
          <article key={h} className="card"><Icon name={i} size={32} className="tile-icon" /><h3>{h}</h3><p className="muted">{p}</p></article>
        ))}
      </section>
      <footer className="muted center">DYSTANCEE WORKS · <a href="#/about">{t('Tentang', 'About')}</a> · <a href="#/settings">{t('Pengaturan', 'Settings')}</a></footer>
    </main>
  )
}
