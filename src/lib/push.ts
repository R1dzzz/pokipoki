import { rpc } from './supabase'

export type PushState = 'unsupported' | 'denied' | 'on' | 'off'
const supported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window

async function current() {
  const reg = await navigator.serviceWorker.getRegistration()
  return reg ? { reg, sub: await reg.pushManager.getSubscription() } : null
}

export async function pushState(): Promise<PushState> {
  if (!supported()) return 'unsupported'
  if (Notification.permission === 'denied') return 'denied'
  return (await current())?.sub && Notification.permission === 'granted' ? 'on' : 'off'
}

const bytes = (b64: string) => Uint8Array.from(atob(b64.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))

async function save(sub: PushSubscription) {
  const j = sub.toJSON()
  await rpc('save_push', { p_endpoint: j.endpoint, p_p256dh: j.keys!.p256dh, p_auth: j.keys!.auth })
}

/** Must be called from a tap: the browser only asks for permission then. */
export async function enablePush(): Promise<PushState> {
  if (!supported()) return 'unsupported'
  if ((await Notification.requestPermission()) !== 'granted') return pushState()
  const key = await rpc<string | null>('push_public_key')
  const reg = await navigator.serviceWorker.ready
  if (!key) throw new Error('push_not_ready')
  await save((await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(key) })))
  return 'on'
}

export async function disablePush(): Promise<PushState> {
  const c = await current()
  if (c?.sub) { await rpc('remove_push', { p_endpoint: c.sub.endpoint }).catch(() => {}); await c.sub.unsubscribe() }
  return pushState()
}

/** After sign-in, make sure this phone's subscription belongs to the signed-in account. */
export async function syncPush() {
  if (!supported() || Notification.permission !== 'granted') return
  const c = await current()
  if (c?.sub) await save(c.sub).catch(() => {})
}
