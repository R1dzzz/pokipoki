-- Phone notifications (Web Push) for inbox mail, and the one-time tutorial flag.

alter table public.profiles add column tutorial_done boolean not null default false;
create function public.finish_tutorial() returns void language sql security definer set search_path = public as
$$ update profiles set tutorial_done = true where id = auth.uid() $$;

create table public.push_subscriptions (
  endpoint text primary key,
  user_id uuid not null references public.profiles on delete cascade,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);
alter table public.push_subscriptions enable row level security;
revoke all on public.push_subscriptions from anon, authenticated;

-- server-only values: the push function writes its own VAPID keys here
create table public.app_secrets (k text primary key, v text not null);
alter table public.app_secrets enable row level security;
revoke all on public.app_secrets from anon, authenticated;
insert into public.app_secrets values ('cron_key', replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''));

create function public.push_public_key() returns text language sql stable security definer set search_path = public as
$$ select v from app_secrets where k = 'vapid_public' $$;

create function public.save_push(p_endpoint text, p_p256dh text, p_auth text) returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'login required'; end if;
  -- only real browser push services, so the server cannot be pointed at other hosts
  if p_endpoint !~ '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*notify\.windows\.com)/'
     or char_length(p_endpoint) > 1000 or char_length(p_p256dh) not between 20 and 200 or char_length(p_auth) not between 8 and 100 then
    raise exception 'bad_subscription';
  end if;
  insert into push_subscriptions(endpoint, user_id, p256dh, auth) values (p_endpoint, uid, p_p256dh, p_auth)
    on conflict (endpoint) do update set user_id = uid, p256dh = p_p256dh, auth = p_auth, created_at = now();
  delete from push_subscriptions where user_id = uid and endpoint not in
    (select endpoint from push_subscriptions where user_id = uid order by created_at desc limit 5);
end $$;

create function public.remove_push(p_endpoint text) returns void language sql security definer set search_path = public as
$$ delete from push_subscriptions where endpoint = p_endpoint and user_id = auth.uid() $$;

alter table public.mail add column pushed_at timestamptz;
update public.mail set pushed_at = now() where starts_at <= now();

revoke execute on function public.finish_tutorial(), public.push_public_key(), public.save_push(text,text,text), public.remove_push(text) from public, anon, authenticated;
grant execute on function public.finish_tutorial(), public.push_public_key(), public.save_push(text,text,text), public.remove_push(text) to authenticated;
