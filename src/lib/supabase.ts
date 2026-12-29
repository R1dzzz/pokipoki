import { createClient } from '@supabase/supabase-js'

// The publishable key is meant to be public; all access rules live in the database (RLS).
const url = import.meta.env.VITE_SUPABASE_URL || 'https://ejyqlhzsrchtffgpywkc.supabase.co'
const key = import.meta.env.VITE_SUPABASE_ANON_KEY || 'sb_publishable_RIISGjdkvEZe5SFl66Y-Gg_9E-yeFqs'

export const supabase = createClient(url, key)

/** Call a database function and throw on error. */
export async function rpc<T = unknown>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args)
  if (error) throw error
  return data as T
}

/** Read every row of a query, past the 1000-row API page limit. */
export async function fetchAll<T>(make: (from: number, to: number) => PromiseLike<{ data: unknown; error: unknown }>): Promise<T[]> {
  const out: T[] = []
  for (let from = 0; ; from += 1000) {
    const { data, error } = await make(from, from + 999)
    if (error) throw error
    out.push(...(data as T[]))
    if ((data as T[]).length < 1000) return out
  }
}
