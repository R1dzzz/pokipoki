import { go } from '../lib/router'
import { useT } from '../lib/settings'
import { useStore } from '../lib/data'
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
        {[['🧠', 'FSRS', t('Kartu muncul lagi tepat sebelum Anda lupa.', 'Cards return just before you forget.')],
          ['⚔️', 'Battle', t('Soal sama, skor langsung, penilaian di server.', 'Same questions, live score, judged on the server.')],
          ['🎎', 'RPG', t('XP, streak, quest, liga, dan koleksi avatar.', 'XP, streaks, quests, leagues and avatars.')],
          ['📶', t('Ringan', 'Light'), t('Bisa dipasang di HP dan tetap jalan saat sinyal lemah.', 'Installable and keeps working on weak signal.')]].map(([i, h, p]) => (
          <article key={h} className="card"><span className="state-icon">{i}</span><h3>{h}</h3><p className="muted">{p}</p></article>
        ))}
      </section>
      <footer className="muted center">DYSTANCEE WORKS · <a href="#/about">{t('Tentang', 'About')}</a> · <a href="#/settings">{t('Pengaturan', 'Settings')}</a></footer>
    </main>
  )
}
