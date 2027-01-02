import { useState } from 'react'
import { useT } from '../lib/settings'
import { Page } from '../components/ui'
import { DystanceeMark, PokiMark } from '../components/Logo'
import { TEAM, LINKS } from '../team'

/** Shows an official logo file if the owner adds it to public/brand/, otherwise the plain name. */
function Brand({ file, name }: { file: string; name: string }) {
  const [ok, setOk] = useState(true)
  return <span className="brand-chip">{ok && <img src={`/brand/${file}`} alt="" onError={() => setOk(false)} />}{name}</span>
}

export default function About() {
  const t = useT()
  return (
    <Page title={t('Tentang', 'About')} back="/">
      <section className="card stack center">
        <div className="row center"><PokiMark size={56} /><span className="dim">×</span><DystanceeMark /></div>
        <h2>PokiPoki</h2>
        <small className="muted">{t('Versi', 'Version')} {__APP_VERSION__}</small>
        <p>{t('Ekosistem belajar bahasa Jepang yang gratis selamanya, dikembangkan oleh', 'A free-forever Japanese learning ecosystem by')} <b>DYSTANCEE WORKS</b>.</p>
      </section>
      <h3>{t('Tim', 'Team')}</h3>
      <div className="grid2">{TEAM.map((m) => (
        <article key={m.name} className="card stack center team">
          <span className="initials">{m.initials}</span><b>{m.name}</b>
          <small className="muted">{m.role === 'builder' ? t('Pengembang', 'Developer') : 'Reviewer'}</small>
          {m.github && <a href={`https://github.com/${m.github}`} target="_blank" rel="noreferrer">GitHub @{m.github}</a>}
          {m.instagram && <a href={`https://instagram.com/${m.instagram}`} target="_blank" rel="noreferrer">Instagram @{m.instagram}</a>}
        </article>))}</div>
      <section className="card stack">
        <p>{t('Ekosistem PokiPoki dibangun oleh Farid Alfiyansah dengan bantuan Claude AI dan ChatGPT. Halim, Fauzan Yusuf Pratama, dan Eka Ardiansyah berkontribusi sebagai reviewer.', 'PokiPoki was built by Farid Alfiyansah with help from Claude AI and ChatGPT. Halim, Fauzan Yusuf Pratama and Eka Ardiansyah contribute as reviewers.')}</p>
        <div className="row wrap"><Brand file="claude.svg" name="Claude AI" /><Brand file="chatgpt.svg" name="ChatGPT" /></div>
      </section>
      <section className="card stack"><h3>{t('Ikon dan gambar', 'Icons and artwork')}</h3>
        <p className="small-text">{t('Ikon dari Phosphor Icons (lisensi MIT). Avatar, aksesori, dan gelar memakai Fluent Emoji buatan Microsoft (lisensi MIT). Bingkai dan border nama digambar khusus untuk PokiPoki; ornamennya dari game-icons.net (Lorc, Delapouite, dan kontributor lain; lisensi CC BY 3.0, warnanya diubah). Latar dari seri “53 Stasiun Tōkaidō” karya Utagawa Hiroshige (domain publik) serta lukisan asli PokiPoki.', 'Icons by Phosphor Icons (MIT). Avatars, accessories and titles use Microsoft Fluent Emoji (MIT). Frames and name borders are drawn for PokiPoki, with ornaments from game-icons.net (Lorc, Delapouite and other contributors; CC BY 3.0, recoloured). Scenes come from Utagawa Hiroshige’s “53 Stations of the Tōkaidō” (public domain) and original PokiPoki paintings.')}</p>
      </section>
      <section className="card stack"><h3>{t('Sumber materi', 'Material sources')}</h3>
        <p>{t('Sumber utama: bahan belajar LPKS X-JAPAN Kebumen. Sebagian daftar kata sifat berasal dari @kejepangan. Arti yang tidak ada di sumber ditandai sebagai saran AI dan baru terbit setelah disetujui admin.', 'Main source: LPKS X-JAPAN Kebumen study material. One adjective list comes from @kejepangan. Meanings missing from a source are marked as AI drafts and publish only after admin approval.')}</p>
        <a className="btn" href={LINKS.lpk} target="_blank" rel="noreferrer">lpksxjapan.com ↗</a>
        <p className="muted small-text">{t('PokiPoki tidak menyatakan dukungan atau kemitraan resmi dari LPKS X-JAPAN, Anthropic, atau OpenAI. Nama dan merek milik pemiliknya masing-masing.', 'PokiPoki claims no endorsement by or official partnership with LPKS X-JAPAN, Anthropic or OpenAI. Names and marks belong to their owners.')}</p>
      </section>
    </Page>
  )
}
