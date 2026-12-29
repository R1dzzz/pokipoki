import { createContext, useContext } from 'react'
import { createEmptyCard, fsrs, generatorParameters, type Card as FCard, type Grade } from 'ts-fsrs'
import { supabase, fetchAll, rpc } from './supabase'
import { CARD_COLUMNS, type Card, type Profile, type ReviewState } from './types'
import { readJSON, writeJSON } from './settings'

export type Store = {
  userId: string | null
  profile: Profile | null
  cards: Card[]
  states: Map<number, ReviewState>
  loading: boolean
  error: string | null
  refresh: () => Promise<void>
  refreshProfile: () => Promise<void>
  review: (card: Card, rating: Grade) => Promise<{ state: ReviewState; xp: number }>
}
export const StoreContext = createContext<Store>(null!)
export const useStore = () => useContext(StoreContext)

const scheduler = fsrs(generatorParameters({ request_retention: 0.9, enable_fuzz: true }))

function toFsrs(s: ReviewState | undefined, now: Date): FCard {
  if (!s) return createEmptyCard(now)
  return { ...s, due: new Date(s.due), last_review: new Date(s.last_review) } as unknown as FCard
}
export function schedule(cardId: number, prev: ReviewState | undefined, rating: Grade, now = new Date()): ReviewState {
  const { card } = scheduler.next(toFsrs(prev, now), now, rating)
  return {
    card_id: cardId, due: card.due.toISOString(), stability: card.stability, difficulty: card.difficulty,
    elapsed_days: card.elapsed_days, scheduled_days: card.scheduled_days, learning_steps: card.learning_steps,
    reps: card.reps, lapses: card.lapses, state: card.state, last_review: now.toISOString(),
  }
}

export async function loadCards(userId: string | null): Promise<Card[]> {
  return fetchAll<Card>((from, to) => {
    let q = supabase.from('cards').select(CARD_COLUMNS)
    // admins can read unpublished rows; the learning screens only use published and own cards
    q = userId ? q.or(`owner_id.eq.${userId},status.eq.approved`) : q
    // ord = the study ladder (stage * 10000 + line in the source file); cards without it come last
    return q.order('ord').order('id').range(from, to)
  })
}
export async function loadStates(): Promise<ReviewState[]> {
  return fetchAll<ReviewState>((from, to) => supabase.from('review_states')
    .select('card_id,due,stability,difficulty,elapsed_days,scheduled_days,learning_steps,reps,lapses,state,last_review')
    .order('card_id').range(from, to))
}

// Offline outbox: reviews made without a connection are replayed in order later.
type Pending = { card: number; rating: number; state: ReviewState; at: string; user: string }
const OUTBOX = 'pp_outbox'
export const pendingCount = () => readJSON<Pending[]>(OUTBOX, []).length
export const queueReview = (p: Pending) => writeJSON(OUTBOX, [...readJSON<Pending[]>(OUTBOX, []), p])
export const sendReview = (p: Pending) => rpc<{ xp: number }>('submit_review', { p_card: p.card, p_rating: p.rating, p_state: p.state, p_at: p.at })

let flushing = false
export async function flushOutbox(userId: string) {
  if (flushing || !navigator.onLine) return
  flushing = true
  try {
    for (;;) {
      const all = readJSON<Pending[]>(OUTBOX, [])
      const next = all.find((p) => p.user === userId)
      if (!next) break
      try { await sendReview(next) } catch (e) {
        const code = (e as { code?: string }).code
        if (!code) break // network problem: try again later; database refusals are dropped
      }
      writeJSON(OUTBOX, readJSON<Pending[]>(OUTBOX, []).filter((p) => !(p.card === next.card && p.at === next.at)))
    }
  } finally { flushing = false }
}

export function shuffle<T>(list: T[]): T[] {
  const a = [...list]
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] }
  return a
}

export const UNIT_SIZE = 10
/** The study ladder, lowest first. The number matches `ord / 10000` in the material pack. */
export const STAGES: Record<number, [string, string]> = {
  1: ['Kata Benda 150', 'Nouns 150'],
  2: ['Kata Kerja 60', 'Verbs 60'],
  3: ['Kata Sifat 60', 'Adjectives 60'],
  4: ['Kata Benda Tambahan', 'Extra nouns'],
  5: ['Kata Kerja Tambahan', 'Extra verbs'],
  6: ['Kata Sifat Tambahan', 'Extra adjectives'],
  7: ['Kanji N5', 'N5 kanji'],
  8: ['Kata Sifat JLPT N5', 'JLPT N5 adjectives'],
  9: ['Perubahan Kata Kerja', 'Verb conjugation'],
  10: ['Kanji N4', 'N4 kanji'],
  11: ['Kanji Larangan', 'Safety signs'],
}
export const OTHER_STAGE = 99 // official cards an admin added later
export const stageOf = (c: Card) => (c.ord ? Math.floor(c.ord / 10000) : OTHER_STAGE)
/** Which level tab of the guided path a card belongs to. */
export function pathLevel(c: Card) {
  if (c.category === 'safety') return 'safety'
  const stage = stageOf(c)
  return stage <= 9 ? 'N5' : stage === 10 ? 'N4' : c.level
}
export type Unit = { index: number; stage: number; number: number; cards: Card[] }
/** Guided path: official cards of a tab, stage by stage, in fixed units of ten. */
export function unitsFor(cards: Card[], level: string): Unit[] {
  const list = cards.filter((c) => !c.owner_id && pathLevel(c) === level)
    .sort((a, b) => (a.ord ?? Infinity) - (b.ord ?? Infinity) || a.id - b.id)
  const units: Unit[] = []
  for (const card of list) {
    const stage = stageOf(card)
    let unit = units[units.length - 1]
    if (!unit || unit.stage !== stage || unit.cards.length >= UNIT_SIZE) {
      unit = { index: units.length, stage, number: unit?.stage === stage ? unit.number + 1 : 1, cards: [] }
      units.push(unit)
    }
    unit.cards.push(card)
  }
  return units
}
