import { useMemo, useState } from 'react'
import { rpc, supabase } from '../lib/supabase'
import { go } from '../lib/router'
import { useSettings, useT } from '../lib/settings'
import { useStore } from '../lib/data'
import { kanaGroups, type KanaGroup, type Script } from '../lib/kanaChart'
import { speak } from '../lib/speech'
import { Page, Tabs, Progress, Loading, ErrorBox, useAsync, errorText } from '../components/ui'
import Icon from '../components/Icon'
import { Diamonds } from '../components/Name'
import { itemUrl } from '../lib/art'

export const loadKana = async () => {
  const { data, error } = await supabase.from('kana_progress').select('script,grp')
  if (error) throw error
  return new Set(data.map((r) => `${r.script}-${r.grp}`))
}

export default function Kana({ lesson }: { lesson: string }) {
  const [script, id] = lesson.split('-') as [Script, string]
  const group = id ? kanaGroups(script === 'k' ? 'k' : 'h').find((g) => g.id === id) : undefined
  return group ? <Lesson key={lesson} script={script} group={group} /> : <Overview />
}

function Overview() {
  const t = useT()
  const done = useAsync(loadKana)
  const [script, setScript] = useState<Script>(() => (sessionStorage.getItem('pp_kana') as Script) ?? 'h')
  const groups = kanaGroups(script)
  const finished = groups.filter((g) => done.data?.has(`${script}-${g.id}`)).length
  const next = groups.find((g) => !done.data?.has(`${script}-${g.id}`))
  return (
    <Page title={t('Starter pack kana', 'Kana starter pack')} sub={t('Kenali hurufnya dulu, baru masuk jalur belajar.', 'Learn the letters before the guided path.')} back="/learn">
      <Tabs value={script} onChange={(v) => { setScript(v); sessionStorage.setItem('pp_kana', v) }} items={[['h', 'Hiragana'], ['k', 'Katakana']]} />
      <p className="muted small-text">{script === 'h' ? t('Hiragana dipakai untuk kata asli Jepang dan partikel. Mulai dari sini.', 'Hiragana writes native words and particles. Start here.') : t('Katakana dipakai untuk kata serapan dan nama asing.', 'Katakana writes loanwords and foreign names.')}</p>
      {done.error && <ErrorBox error={done.error} retry={done.reload} />}
      <div className="stack tight"><div className="row between small-text"><b>{finished}/{groups.length} {t('baris selesai', 'rows done')}</b></div><Progress value={finished} max={groups.length} /></div>
      {!done.data ? <Loading /> : <ol className="list">{groups.map((g) => {
        const ok = done.data!.has(`${script}-${g.id}`)
        return (
          <li key={g.id}><button className={`card row wide kana-row ${g.id === next?.id ? 'next' : ''}`} onClick={() => go(`/kana/${script}-${g.id}`)}>
            <span className="grow thread"><b>{t(...g.label)}</b><small className="muted" lang="ja">{g.chars.map((c) => c.kana).join(' ')}</small></span>
            {ok ? <Icon name="check-circle-fill" size={26} className="done-mark" label={t('Selesai', 'Done')} /> : <Diamonds value={10} plus size={15} />}
          </button></li>)
      })}</ol>}
      <button className="btn" onClick={() => go('/learn')}>{t('Sudah hafal, ke jalur belajar', 'I know these, go to the path')}</button>
    </Page>
  )
}

const shuffle = <T,>(a: T[]) => a.map((v) => [Math.random(), v] as const).sort((x, y) => x[0] - y[0]).map((x) => x[1])

function Lesson({ script, group }: { script: Script; group: KanaGroup }) {
  const t = useT()
  const { settings } = useSettings()
  const { refreshProfile } = useStore()
  const [queue, setQueue] = useState<number[] | null>(null)
  const [picked, setPicked] = useState<string | null>(null)
  const [result, setResult] = useState<{ gems: number } | null>(null)
  const [error, setError] = useState('')
  const all = useMemo(() => kanaGroups(script).flatMap((g) => g.chars.map((c) => c.romaji)), [script])
  const current = queue?.length ? group.chars[queue[0]] : null
  const options = useMemo(() => current ? shuffle([current.romaji, ...shuffle([...new Set(all.filter((r) => r !== current.romaji))]).slice(0, 3)]) : [], [current?.kana, queue?.length]) // eslint-disable-line

  const finish = async () => {
    try { const gems = await rpc<number>('complete_kana', { p_script: script, p_group: group.id }); setResult({ gems }); if (gems) refreshProfile() }
    catch (e) { setError(errorText(e)) }
  }
  const answer = (choice: string) => {
    if (picked || !current) return
    setPicked(choice)
    const right = choice === current.romaji
    speak(current.kana, settings.rate)
    setTimeout(() => {
      setPicked(null)
      const [head, ...rest] = queue!
      const nextQueue = right ? rest : [...rest, head] // missed letters come back at the end
      setQueue(nextQueue)
      if (!nextQueue.length) finish()
    }, right ? 650 : 1400)
  }
  const title = `${script === 'h' ? 'Hiragana' : 'Katakana'} · ${t(...group.label)}`

  if (queue && !queue.length) return (
    <Page title={title} back="/kana">
      <div className="state card"><img src={itemUrl('1f389')} width={96} height={96} alt="" className="pop" /><strong>{t('Baris ini sudah kamu kuasai', 'Row complete')}</strong>
        {result && result.gems > 0 && <Diamonds value={result.gems} plus size={22} />}
        {error && <ErrorBox error={error} retry={finish} />}
      </div>
      <button className="btn primary big" onClick={() => go('/kana')}>{t('Lanjut', 'Continue')}</button>
    </Page>
  )
  if (current) return (
    <Page title={title} back="/kana">
      <Progress value={group.chars.length - new Set(queue).size} max={group.chars.length} />
      <div className="card kana-ask" lang="ja">{current.kana}</div>
      <div className="choices two">{options.map((o) => <button key={o} disabled={!!picked} className={`choice ${picked && o === current.romaji ? 'right' : picked === o ? 'wrong' : ''}`} onClick={() => answer(o)}>{o}</button>)}</div>
    </Page>
  )
  return (
    <Page title={title} back="/kana">
      <p className="muted small-text">{t('Ketuk huruf untuk mendengar bunyinya. Kalau sudah hafal, mulai kuis.', 'Tap a letter to hear it. Start the quiz when ready.')}</p>
      <div className="kana-grid">{group.chars.map((c) => <button key={c.kana} className="card" onClick={() => speak(c.kana, settings.rate)}><b lang="ja">{c.kana}</b><small>{c.romaji}</small></button>)}</div>
      <button className="btn primary big" onClick={() => setQueue(shuffle(group.chars.map((_, i) => i)))}>{t('Mulai kuis', 'Start quiz')}</button>
    </Page>
  )
}
