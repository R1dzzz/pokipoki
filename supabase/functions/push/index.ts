// Sends phone notifications for inbox mail that has just become visible. Called by pg_cron only.
import { createClient } from 'npm:@supabase/supabase-js@2'
import webpush from 'npm:web-push@3.6.7'

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)

async function secrets() {
  const { data, error } = await db.from('app_secrets').select('k,v')
  if (error) throw error
  return Object.fromEntries(data.map((r) => [r.k, r.v])) as Record<string, string>
}

type Sub = { endpoint: string; p256dh: string; auth: string }

/** Send one payload to many phones, forgetting subscriptions the push service says are gone. */
async function deliver(subs: Sub[], payload: string, urgent = false) {
  let sent = 0, failed = 0
  for (let i = 0; i < subs.length; i += 50) {
    await Promise.all(subs.slice(i, i + 50).map(async (x) => {
      try {
        await webpush.sendNotification({ endpoint: x.endpoint, keys: { p256dh: x.p256dh, auth: x.auth } }, payload, { TTL: 86400, urgency: urgent ? 'high' : 'normal' })
        sent++
      } catch (e) {
        failed++
        const code = (e as { statusCode?: number }).statusCode
        if (code === 404 || code === 410) await db.from('push_subscriptions').delete().eq('endpoint', x.endpoint)
      }
    }))
  }
  return { sent, failed }
}

/** A private chat message, shown like a messenger notification. */
async function chat(id: number) {
  const { data: m } = await db.from('messages').select('sender,recipient,body,deleted').eq('id', id).single()
  if (!m?.recipient || m.deleted) return Response.json({ sent: 0 })
  const [from, subs] = await Promise.all([
    db.from('profiles').select('display_name').eq('id', m.sender).single(),
    db.from('push_subscriptions').select('endpoint,p256dh,auth').eq('user_id', m.recipient),
  ])
  const payload = JSON.stringify({ title: from.data?.display_name ?? 'PokiPoki', body: m.body.slice(0, 180), url: `/#/chat/${m.sender}`, tag: `chat-${m.sender}`, chat: true })
  return Response.json(await deliver(subs.data ?? [], payload, true))
}

Deno.serve(async (req) => {
  let s = await secrets()
  if (!s.cron_key || req.headers.get('x-cron-key') !== s.cron_key) return new Response('forbidden', { status: 403 })
  if (!s.vapid_public) {
    const keys = webpush.generateVAPIDKeys()
    await db.from('app_secrets').upsert([{ k: 'vapid_public', v: keys.publicKey }, { k: 'vapid_private', v: keys.privateKey }], { ignoreDuplicates: true })
    s = await secrets()
  }
  webpush.setVapidDetails('https://pokipoki-learn.vercel.app', s.vapid_public, s.vapid_private)
  const input = await req.json().catch(() => ({}))
  if (input.message_id) return chat(Number(input.message_id))

  const now = new Date().toISOString()
  const due = await db.from('mail').update({ pushed_at: now }).is('pushed_at', null).eq('revoked', false).lte('starts_at', now)
    .or(`expires_at.is.null,expires_at.gt.${now}`).select('id,kind,title,body,to_all,diamonds,items')
  if (due.error) throw due.error

  let sent = 0, failed = 0
  for (const m of due.data) {
    let targets: string[] | null = null
    if (!m.to_all) targets = (await db.from('mail_targets').select('user_id').eq('mail_id', m.id)).data?.map((t) => t.user_id) ?? []
    let q = db.from('push_subscriptions').select('endpoint,p256dh,auth').limit(1000)
    if (targets) q = q.in('user_id', targets)
    const subs = (await q).data ?? []
    const gift = m.diamonds > 0 || m.items.length > 0
    const payload = JSON.stringify({ title: m.title, body: (m.body || (gift ? 'Ada hadiah buat kamu. Buka kotak masuk.' : '')).slice(0, 180), url: m.kind === 'event' ? `/#/event/${m.id}` : '/#/inbox', tag: `mail-${m.id}` })
    const r = await deliver(subs, payload)
    sent += r.sent; failed += r.failed
  }
  return Response.json({ mails: due.data.length, sent, failed })
})
