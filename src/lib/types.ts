export type Card = {
  id: number
  owner_id: string | null
  written: string
  reading: string
  meaning: string
  alt: string[]
  category: string
  tags: string[]
  level: string | null
  level_source: string
  origin: string
  extra: { group?: number; te?: string; dict?: string; nai?: string; ta?: string } | null
  example_jp: string | null
  example_id: string | null
  ord: number | null
}
export const CARD_COLUMNS = 'id,owner_id,written,reading,meaning,alt,category,tags,level,level_source,origin,extra,example_jp,example_id,ord'

export type Profile = {
  id: string; display_name: string; friend_code: string; role: 'user' | 'admin'; is_owner?: boolean; can_gift?: boolean; tutorial_done?: boolean
  xp: number; diamonds: number; verified: boolean; photo: string | null; rating: number; streak: number; best_streak: number; last_active: string | null
  avatar: string; frame: string | null; background: string | null; accessory: string | null; title: string | null; nameplate: string | null
}

export type ReviewState = {
  card_id: number; due: string; stability: number; difficulty: number; elapsed_days: number
  scheduled_days: number; learning_steps: number; reps: number; lapses: number; state: number; last_review: string
}

export const LEVELS = ['N5', 'N4', 'N3', 'N2', 'N1'] as const
export const levelOf = (xp: number) => Math.floor(Math.sqrt(xp / 50)) + 1
export const xpForLevel = (level: number) => 50 * (level - 1) ** 2
export const league = (rating: number) =>
  rating >= 1600 ? { name: 'Sakura', art: '1f338' } : rating >= 1400 ? { name: 'Platinum', art: '1f48e' } :
  rating >= 1250 ? { name: 'Gold', art: '1f947' } : rating >= 1100 ? { name: 'Silver', art: '1f948' } : { name: 'Bronze', art: '1f949' }
