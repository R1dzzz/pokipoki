import { CATALOG } from './catalog'
import { supabase } from './supabase'

export const GEM = '1f48e'
export const itemUrl = (code: string) => `/art/item/${code}.webp`
// ?v=2: frames were redrawn under the same file names, and the app keeps art cached
export const frameUrl = (id: string) => `/art/frame/${id}.webp?v=2`
export const frameTopUrl = (id: string) => `/art/frame/${id}.top.webp?v=2`
export const plateUrl = (id: string) => `/art/plate/${id}.webp`
export const plateTopUrl = (id: string) => `/art/plate/${id}.top.webp`
export const bgUrl = (id: string, small = false) => `/art/bg/${id}${small ? '.s' : ''}.webp`
export const photoUrl = (path: string) => supabase.storage.from('avatars').getPublicUrl(path).data.publicUrl
export const RARITIES = ['common', 'rare', 'epic', 'legendary', 'mythic'] as const
export const rarityName = (r: string) => r.charAt(0).toUpperCase() + r.slice(1)
/** Items added in the last three weeks carry a "new" mark. */
export const isNew = (id: string) => { const added = CATALOG[id]?.added; return !!added && Date.now() - Date.parse(added) < 21 * 864e5 }
export const cosmeticName = (id: string, t: (a: string, b: string) => string) => (CATALOG[id] ? t(...CATALOG[id].n) : id)

/** Square-crop and shrink a picture on the phone before uploading it. */
export async function shrinkPhoto(file: File): Promise<Blob> {
  const image = await createImageBitmap(file)
  const side = Math.min(image.width, image.height), size = Math.min(384, side)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  canvas.getContext('2d')!.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, size, size)
  const make = (type: string) => new Promise<Blob | null>((done) => canvas.toBlob(done, type, 0.86))
  let blob = await make('image/webp')
  if (blob?.type !== 'image/webp') blob = await make('image/jpeg') // older browsers cannot write webp
  if (!blob) throw new Error('canvas')
  return blob
}

export async function uploadPhoto(userId: string, current: string | null | undefined, file: File) {
  const blob = await shrinkPhoto(file)
  const store = supabase.storage.from('avatars')
  const old = (await store.list(userId)).data?.map((f) => `${userId}/${f.name}`).filter((p) => p !== current) ?? []
  if (old.length) await store.remove(old)
  const path = `${userId}/${Date.now()}.${blob.type === 'image/webp' ? 'webp' : 'jpg'}`
  const up = await store.upload(path, blob, { contentType: blob.type, cacheControl: '31536000' })
  if (up.error) throw up.error
  const { error } = await supabase.rpc('set_photo', { p_path: path })
  if (error) throw error
  if (current) await store.remove([current])
}
export const eventUrl = '/art/event/ny2027.webp'
