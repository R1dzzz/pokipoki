import { useEffect, useState, type ReactNode } from 'react'
import { go } from '../lib/router'
import { useSettings, useT } from '../lib/settings'
import Icon, { type IconName } from './Icon'
import { furigana, toRomaji } from '../lib/kana'
import { LEVELS, type Card } from '../lib/types'

export function Page({ title, sub, back, action, children }: { title: ReactNode; sub?: ReactNode; back?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <main className="page">
      <header className="page-head">
        {back && <button className="icon-btn" onClick={() => go(back)} aria-label="Back"><Icon name="arrow-left" /></button>}
        <div className="grow"><h1>{title}</h1>{sub && <p className="muted">{sub}</p>}</div>
        {action}
      </header>
      {children}
    </main>
  )
}
export const Loading = ({ label }: { label?: string }) => <div className="state" role="status"><div className="spinner" />{label}</div>
export function Empty({ icon = 'tray-duotone', title, children }: { icon?: IconName; title: string; children?: ReactNode }) {
  return <div className="state card"><Icon name={icon} size={40} className="state-icon" /><strong>{title}</strong>{children && <div className="muted">{children}</div>}</div>
}
export function ErrorBox({ error, retry }: { error: string; retry?: () => void }) {
  const t = useT()
  return <div className="notice bad" role="alert"><span className="grow">{error}</span>{retry && <button className="btn small" onClick={retry}>{t('Coba lagi', 'Retry')}</button>}</div>
}
export const errorText = (e: unknown) => (e as { message?: string })?.message ?? String(e)

/** Run an async loader on mount / when deps change, with loading and error state. */
export function useAsync<T>(fn: () => Promise<T>, deps: unknown[] = []) {
  const [data, setData] = useState<T>()
  const [error, setError] = useState<string>()
  const [n, setN] = useState(0)
  useEffect(() => {
    let live = true
    setError(undefined)
    fn().then((d) => live && setData(d)).catch((e) => live && setError(errorText(e)))
    return () => { live = false }
  }, [...deps, n]) // eslint-disable-line
  return { data, error, reload: () => setN((x) => x + 1) }
}

export function Tabs<T extends string>({ value, onChange, items }: { value: T; onChange: (v: T) => void; items: [T, string][] }) {
  return <div className="tabs" role="tablist">{items.map(([k, label]) => <button key={k} role="tab" aria-selected={k === value} className={k === value ? 'on' : ''} onClick={() => onChange(k)}>{label}</button>)}</div>
}
export const Progress = ({ value, max }: { value: number; max: number }) =>
  <div className="progress"><i style={{ width: `${max ? Math.min(100, (value / max) * 100) : 0}%` }} /></div>

export function Japanese({ card, big }: { card: Pick<Card, 'written' | 'reading'>; big?: boolean }) {
  const { settings } = useSettings()
  const f = furigana(card.written, card.reading)
  const long = [...card.written].length > 7
  return (
    <span className={big ? `jp-big ${long ? 'long' : ''}` : 'jp'} lang="ja">
      {f.pre}{f.base && (settings.furigana ? <ruby>{f.base}<rt>{f.ruby}</rt></ruby> : f.base)}{f.post}
    </span>
  )
}
export const romajiOf = (c: Pick<Card, 'reading' | 'written'>) => toRomaji(c.reading || c.written)

export function LevelBadge({ card }: { card: Pick<Card, 'level' | 'level_source' | 'category'> }) {
  const t = useT()
  if (card.category === 'safety') return <span className="badge"><Icon name="warning" size={13} /> {t('Keselamatan kerja', 'Workplace safety')}</span>
  if (!card.level) return null
  const verified = card.level_source !== 'suggested'
  return (
    <span className={`badge ${verified ? 'ok' : ''}`} title={verified ? t('Level tertulis di sumber atau diperiksa admin', 'Level stated by the source or checked by an admin') : t('Perkiraan level, belum diverifikasi', 'Estimated level, not verified')}>
      {card.level} {verified ? <Icon name="check" size={12} /> : '· ' + t('perkiraan', 'estimate')}
    </span>
  )
}
export const categoryName = (c: string, t: (a: string, b: string) => string) => ({
  kosakata: t('Kata benda & kosakata', 'Nouns & vocabulary'), verb: t('Kata kerja', 'Verbs'), adj_i: t('Kata sifat-I', 'I-adjectives'),
  adj_na: t('Kata sifat-NA', 'NA-adjectives'), kanji: 'Kanji', safety: t('Rambu keselamatan', 'Safety signs'), expression: t('Ungkapan', 'Expressions'),
}[c] ?? c)

/** Level filter options; levels without any published card are shown as empty and can't be picked. */
export function LevelOptions({ cards }: { cards: Card[] }) {
  const t = useT()
  return <>
    <option value="">{t('Semua level', 'All levels')}</option>
    {LEVELS.map((l) => { const has = cards.some((c) => !c.owner_id && c.level === l); return <option key={l} value={l} disabled={!has}>{l}{has ? '' : t(' — kosong', ' — empty')}</option> })}
  </>
}
