import { useState } from 'react'
import { go } from '../lib/router'
import { useT } from '../lib/settings'
import { useStore } from '../lib/data'
import { supabase } from '../lib/supabase'
import { parseLines, pdfText } from '../lib/importer'
import { Page, Empty, useAsync, Loading, ErrorBox, Japanese, errorText } from '../components/ui'
import Icon from '../components/Icon'

export default function Decks({ deckId }: { deckId: string }) {
  return deckId ? <Deck id={deckId} key={deckId} /> : <DeckList />
}

function DeckList() {
  const t = useT()
  const [name, setName] = useState(''), [error, setError] = useState('')
  const decks = useAsync(async () => {
    const { data, error } = await supabase.from('decks').select('id,name,deck_items(count)').order('created_at')
    if (error) throw error
    return data as { id: string; name: string; deck_items: { count: number }[] }[]
  })
  async function create(e: React.FormEvent) {
    e.preventDefault()
    const { data, error } = await supabase.from('decks').insert({ name: name.trim() }).select().single()
    if (error) return setError(error.message)
    go('/decks/' + data.id)
  }
  return (
    <Page title={t('Deck pribadi', 'My decks')} back="/learn">
      <form className="row" onSubmit={create}><input className="grow" placeholder={t('Nama deck baru', 'New deck name')} value={name} onChange={(e) => setName(e.target.value)} required maxLength={60} /><button className="btn primary">{t('Buat', 'Create')}</button></form>
      {error && <ErrorBox error={error} />}
      {decks.error && <ErrorBox error={decks.error} retry={decks.reload} />}
      {!decks.data ? !decks.error && <Loading /> : decks.data.length === 0 ? <Empty icon="cards-duotone" title={t('Belum ada deck', 'No decks yet')}>{t('Buat deck, lalu tulis atau impor kartu Anda sendiri.', 'Create a deck, then write or import your own cards.')}</Empty> :
        <ul className="list">{decks.data.map((d) => <li key={d.id}><button className="card row wide" onClick={() => go('/decks/' + d.id)}><b className="grow">{d.name}</b><span className="muted">{d.deck_items[0]?.count ?? 0} {t('kartu', 'cards')}</span> ›</button></li>)}</ul>}
    </Page>
  )
}

function Deck({ id }: { id: string }) {
  const t = useT()
  const { cards, userId, refresh } = useStore()
  const [form, setForm] = useState({ written: '', reading: '', meaning: '' })
  const [bulk, setBulk] = useState(''), [msg, setMsg] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false)
  const deck = useAsync(async () => {
    const [d, items] = await Promise.all([supabase.from('decks').select('name').eq('id', id).single(), supabase.from('deck_items').select('card_id').eq('deck_id', id)])
    if (d.error) throw d.error
    if (items.error) throw items.error
    return { name: d.data.name as string, ids: new Set(items.data.map((i) => i.card_id)) }
  }, [id])
  const list = cards.filter((c) => deck.data?.ids.has(c.id))
  const preview = bulk ? parseLines(bulk) : null

  async function addCards(rows: { written: string; reading: string; meaning: string }[]) {
    setBusy(true); setError(''); setMsg('')
    try {
      for (let i = 0; i < rows.length; i += 500) {
        const { data, error } = await supabase.from('cards').insert(rows.slice(i, i + 500).map((r) => ({ ...r, owner_id: userId }))).select('id')
        if (error) throw error
        const link = await supabase.from('deck_items').insert(data.map((c) => ({ deck_id: id, card_id: c.id })))
        if (link.error) throw link.error
      }
      await refresh(); deck.reload()
      setMsg(`${rows.length} ${t('kartu ditambahkan', 'cards added')}`)
      setForm({ written: '', reading: '', meaning: '' }); setBulk('')
    } catch (e) { setError(errorText(e)) }
    setBusy(false)
  }
  async function file(f?: File) {
    if (!f) return
    setError('')
    if (f.size > 8e6) return setError(t('File maksimal 8 MB', 'Files up to 8 MB'))
    try { setBulk(f.name.toLowerCase().endsWith('.pdf') ? await pdfText(f) : await f.text()) } catch (e) { setError(errorText(e)) }
  }
  async function removeCard(cardId: number, mine: boolean) {
    const res = mine ? await supabase.from('cards').delete().eq('id', cardId) : await supabase.from('deck_items').delete().eq('deck_id', id).eq('card_id', cardId)
    if (res.error) return setError(res.error.message)
    if (mine) await refresh()
    deck.reload()
  }
  async function removeDeck() {
    if (!confirm(t('Hapus deck ini beserta kartu buatan Anda di dalamnya?', 'Delete this deck and your own cards in it?'))) return
    const mine = list.filter((c) => c.owner_id === userId).map((c) => c.id)
    for (let i = 0; i < mine.length; i += 200) await supabase.from('cards').delete().in('id', mine.slice(i, i + 200))
    const { error } = await supabase.from('decks').delete().eq('id', id)
    if (error) return setError(error.message)
    await refresh(); go('/decks')
  }
  if (deck.error) return <Page title="Deck" back="/decks"><ErrorBox error={deck.error} retry={deck.reload} /></Page>
  if (!deck.data) return <Loading />
  return (
    <Page title={deck.data.name} sub={`${list.length} ${t('kartu', 'cards')}`} back="/decks" action={<button className="btn primary small" disabled={!list.length} onClick={() => go('/study/deck-' + id)}>{t('Pelajari', 'Study')}</button>}>
      {error && <ErrorBox error={error} />}
      {msg && <div className="notice">{msg}</div>}
      <details className="card"><summary><Icon name="plus" /> {t('Tambah satu kartu', 'Add one card')}</summary>
        <form className="stack" onSubmit={(e) => { e.preventDefault(); addCards([form]) }}>
          <input lang="ja" placeholder={t('Bahasa Jepang', 'Japanese')} value={form.written} onChange={(e) => setForm({ ...form, written: e.target.value })} required maxLength={200} />
          <input lang="ja" placeholder={t('Cara baca (opsional)', 'Reading (optional)')} value={form.reading} onChange={(e) => setForm({ ...form, reading: e.target.value })} maxLength={200} />
          <input placeholder={t('Arti Indonesia', 'Indonesian meaning')} value={form.meaning} onChange={(e) => setForm({ ...form, meaning: e.target.value })} required maxLength={500} />
          <button className="btn primary" disabled={busy}>{t('Simpan', 'Save')}</button>
        </form>
      </details>
      <details className="card"><summary><Icon name="file-arrow-up" /> {t('Impor TXT / CSV / PDF', 'Import TXT / CSV / PDF')}</summary>
        <div className="stack">
          <p className="muted small-text">{t('Satu kartu per baris: Jepang | arti, atau Jepang | cara baca | arti. Periksa hasil PDF sebelum menyimpan.', 'One card per line: Japanese | meaning, or Japanese | reading | meaning. Check PDF results before saving.')}</p>
          <input type="file" accept=".txt,.csv,.tsv,.pdf" onChange={(e) => file(e.target.files?.[0])} />
          <textarea rows={6} value={bulk} onChange={(e) => setBulk(e.target.value)} placeholder="ねこ | kucing" />
          {preview && <p className="small-text">{preview.rows.length} {t('terbaca', 'parsed')}, {preview.skipped.length} {t('dilewati', 'skipped')}{preview.rows[0] && <> · {t('contoh', 'e.g.')} <b>{preview.rows[0].written}</b> = {preview.rows[0].meaning}</>}</p>}
          <button className="btn primary" disabled={busy || !preview?.rows.length} onClick={() => addCards(preview!.rows)}>{busy ? '…' : t('Impor', 'Import')}</button>
        </div>
      </details>
      {list.length === 0 && <Empty title={t('Deck kosong', 'Empty deck')}>{t('Tambahkan kartu di atas, atau pilih dari Pustaka resmi.', 'Add cards above, or pick from the official library.')}</Empty>}
      <ul className="list">{list.slice(0, 200).map((c) => <li key={c.id} className="card row"><div className="grow"><Japanese card={c} /><div>{c.meaning}</div></div>{c.owner_id && <small className="badge">{t('milik saya', 'mine')}</small>}<button className="icon-btn" onClick={() => removeCard(c.id, c.owner_id === userId)} aria-label="Delete"><Icon name="trash" /></button></li>)}</ul>
      <button className="btn danger" onClick={removeDeck}>{t('Hapus deck', 'Delete deck')}</button>
    </Page>
  )
}
