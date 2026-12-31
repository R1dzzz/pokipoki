-- Numeric player IDs, user search and profiles, chat, inbox with gifts, kana starter pack, New Year event items.

alter table public.profiles add column can_gift boolean not null default false;
alter table public.profiles add column muted_until timestamptz;

-- player ID: 9 digits (stored in friend_code so older clients keep working)
create function public.gen_uid() returns text language plpgsql volatile security definer set search_path = public as $$
declare c text;
begin
  loop
    c := (100000000 + floor(random() * 900000000))::bigint::text;
    exit when not exists (select 1 from profiles where friend_code = c);
  end loop;
  return c;
end $$;
do $$ declare r record; begin
  for r in select id from public.profiles loop update public.profiles set friend_code = public.gen_uid() where id = r.id; end loop;
end $$;
create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
declare n text := left(trim(coalesce(new.raw_user_meta_data->>'display_name', split_part(new.email,'@',1), '')), 24);
begin
  if char_length(n) < 2 then n := 'Murid'; end if;
  insert into profiles(id, display_name, friend_code) values (new.id, n, gen_uid());
  return new;
end $$;

create table public.blocks (
  user_id uuid references public.profiles on delete cascade,
  blocked_id uuid references public.profiles on delete cascade,
  primary key (user_id, blocked_id), check (user_id <> blocked_id)
);
alter table public.blocks enable row level security;
create policy own_read on public.blocks for select to authenticated using (user_id = auth.uid());

create function public.blocked_between(a uuid, b uuid) returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from blocks where (user_id = a and blocked_id = b) or (user_id = b and blocked_id = a)) $$;

-- chat: recipient null = global room
create table public.messages (
  id bigint generated always as identity primary key,
  sender uuid not null references public.profiles on delete cascade,
  recipient uuid references public.profiles on delete cascade,
  body text not null check (char_length(body) between 1 and 500),
  deleted boolean not null default false,
  created_at timestamptz not null default now()
);
create index on public.messages (recipient, sender, id desc);
create index on public.messages (sender, created_at desc);
alter table public.messages enable row level security;
create policy read_mine on public.messages for select to authenticated using (
  (recipient is null or auth.uid() in (sender, recipient))
  and not exists (select 1 from public.blocks b where b.user_id = auth.uid() and b.blocked_id = sender));
revoke all on public.messages from anon, authenticated;
grant select on public.messages to authenticated;
alter publication supabase_realtime add table public.messages;

create table public.chat_reads (
  user_id uuid references public.profiles on delete cascade,
  peer_id uuid references public.profiles on delete cascade,
  last_id bigint not null default 0,
  primary key (user_id, peer_id)
);
alter table public.chat_reads enable row level security;

create table public.reports (
  id bigint generated always as identity primary key,
  reporter uuid not null references public.profiles on delete cascade,
  message_id bigint not null references public.messages on delete cascade,
  resolved boolean not null default false,
  created_at timestamptz not null default now(),
  unique (reporter, message_id)
);
alter table public.reports enable row level security;

create function public.send_message(p_to uuid, p_body text) returns bigint language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); b text := btrim(coalesce(p_body, ''), E' \t\r\n'); me profiles%rowtype; new_id bigint;
begin
  if uid is null then raise exception 'login required'; end if;
  if char_length(b) not between 1 and 500 then raise exception 'bad_message'; end if;
  select * into me from profiles where id = uid for update;  -- serialises bursts
  if me.muted_until > now() then raise exception 'muted'; end if;
  if p_to is not null and (p_to = uid or not exists (select 1 from profiles where id = p_to) or blocked_between(uid, p_to)) then
    raise exception 'blocked';
  end if;
  if exists (select 1 from messages where sender = uid and created_at > clock_timestamp() - interval '1 second')
     or (select count(*) from messages where sender = uid and created_at > now() - interval '1 minute') >= 20 then
    raise exception 'too_fast';
  end if;
  insert into messages(sender, recipient, body) values (uid, p_to, b) returning id into new_id;
  return new_id;
end $$;

create function public.chat_fetch(p_peer uuid default null) returns table(id bigint, sender uuid, display_name text, avatar text, frame text, accessory text, photo text, verified boolean, body text, deleted boolean, created_at timestamptz, mine boolean)
language sql stable security definer set search_path = public as $$
  select * from (
    select m.id, m.sender, p.display_name, p.avatar, p.frame, p.accessory, p.photo, p.verified and p.role = 'admin',
      case when m.deleted then '' else m.body end, m.deleted, m.created_at, m.sender = auth.uid()
    from messages m join profiles p on p.id = m.sender
    where auth.uid() is not null
      and case when p_peer is null then m.recipient is null
               else (m.sender = auth.uid() and m.recipient = p_peer) or (m.sender = p_peer and m.recipient = auth.uid()) end
      and not exists (select 1 from blocks b where b.user_id = auth.uid() and b.blocked_id = m.sender)
    order by m.id desc limit 60) x order by 1
$$;

create function public.chat_threads() returns table(peer uuid, display_name text, avatar text, frame text, accessory text, photo text, verified boolean, body text, created_at timestamptz, unread int)
language sql stable security definer set search_path = public as $$
  with mine as (
    select case when sender = auth.uid() then recipient else sender end as peer, id, sender, body, deleted, created_at
    from messages where recipient is not null and auth.uid() in (sender, recipient)),
  last as (select distinct on (peer) * from mine order by peer, id desc)
  select p.id, p.display_name, p.avatar, p.frame, p.accessory, p.photo, p.verified and p.role = 'admin',
    case when l.deleted then '' else l.body end, l.created_at,
    (select count(*)::int from mine m where m.peer = l.peer and m.sender = l.peer
       and m.id > coalesce((select last_id from chat_reads r where r.user_id = auth.uid() and r.peer_id = l.peer), 0))
  from last l join profiles p on p.id = l.peer
  where not exists (select 1 from blocks b where b.user_id = auth.uid() and b.blocked_id = l.peer)
  order by l.id desc limit 50
$$;

create function public.mark_read(p_peer uuid) returns void language sql security definer set search_path = public as $$
  insert into chat_reads(user_id, peer_id, last_id)
    select auth.uid(), p_peer, coalesce(max(id), 0) from messages where sender = p_peer and recipient = auth.uid()
    having auth.uid() is not null
  on conflict (user_id, peer_id) do update set last_id = greatest(chat_reads.last_id, excluded.last_id)
$$;

create function public.delete_message(p_id bigint) returns void language plpgsql security definer set search_path = public as $$
begin
  -- admins moderate the global room and reported messages, not other people's private chats
  update messages m set deleted = true, body = '-' where m.id = p_id and (m.sender = auth.uid()
    or (is_admin() and (m.recipient is null or exists (select 1 from reports r where r.message_id = m.id))));
  if not found then raise exception 'forbidden'; end if;
end $$;

create function public.report_message(p_id bigint) returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if not exists (select 1 from messages where id = p_id and sender <> uid and (recipient is null or recipient = uid)) then
    raise exception 'forbidden';
  end if;
  insert into reports(reporter, message_id) values (uid, p_id) on conflict do nothing;
end $$;

create function public.list_reports() returns table(id bigint, message_id bigint, body text, sender_name text, sender_uid text, private boolean, reporter_name text, created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'not_admin'; end if;
  return query select r.id, m.id, m.body, s.display_name, s.friend_code, m.recipient is not null, q.display_name, r.created_at
    from reports r join messages m on m.id = r.message_id join profiles s on s.id = m.sender join profiles q on q.id = r.reporter
    where not r.resolved order by r.id desc limit 50;
end $$;

create function public.resolve_report(p_id bigint, p_action text) returns void language plpgsql security definer set search_path = public as $$
declare m messages%rowtype;
begin
  if not is_admin() then raise exception 'not_admin'; end if;
  if p_action not in ('dismiss','delete','mute') then raise exception 'bad action'; end if;
  select msg.* into m from messages msg join reports r on r.message_id = msg.id where r.id = p_id;
  if not found then return; end if;
  if p_action in ('delete','mute') then update messages set deleted = true, body = '-' where id = m.id; end if;
  if p_action = 'mute' then update profiles set muted_until = now() + interval '24 hours' where id = m.sender and role <> 'admin'; end if;
  update reports set resolved = true where message_id = m.id;
end $$;

create function public.block_user(p_id uuid, p_on boolean) returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null or p_id = uid then raise exception 'forbidden'; end if;
  if p_on then
    insert into blocks values (uid, p_id) on conflict do nothing;
    delete from friendships where least(requester,addressee) = least(uid,p_id) and greatest(requester,addressee) = greatest(uid,p_id);
  else delete from blocks where user_id = uid and blocked_id = p_id; end if;
end $$;

create or replace function public.send_friend_request(p_code text) returns text language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); other uuid; f friendships%rowtype;
begin
  select id into other from profiles where friend_code = trim(p_code);
  if uid is null or other is null then return 'not_found'; end if;
  if other = uid then return 'self'; end if;
  if blocked_between(uid, other) then return 'not_found'; end if;
  select * into f from friendships where least(requester,addressee) = least(uid,other) and greatest(requester,addressee) = greatest(uid,other);
  if found then
    if f.status = 'pending' and f.addressee = uid then update friendships set status = 'accepted' where id = f.id; return 'accepted'; end if;
    return 'exists';
  end if;
  insert into friendships(requester, addressee) values (uid, other);
  return 'sent';
end $$;

-- search by player ID or (part of) a name
create function public.search_users(p_q text) returns table(id uuid, uid text, display_name text, avatar text, frame text, accessory text, photo text, verified boolean, xp int, rating int)
language sql stable security definer set search_path = public as $$
  select p.id, p.friend_code, p.display_name, p.avatar, p.frame, p.accessory, p.photo, p.verified and p.role = 'admin', p.xp, p.rating
  from profiles p, (select btrim(coalesce(p_q, '')) as q) s
  where auth.uid() is not null and p.id <> auth.uid() and char_length(s.q) between 2 and 40
    and (p.friend_code = s.q or p.display_name ilike '%' || replace(replace(replace(s.q, '\', '\\'), '%', '\%'), '_', '\_') || '%')
  order by p.friend_code = s.q desc, lower(p.display_name) = lower(s.q) desc, p.display_name limit 20
$$;

-- p_ref is a player ID or an internal id
create function public.get_user(p_ref text) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare me uuid := auth.uid(); p profiles%rowtype; f friendships%rowtype;
begin
  if me is null then raise exception 'login required'; end if;
  if p_ref ~ '^[0-9]{9}$' then select * into p from profiles where friend_code = p_ref;
  else select * into p from profiles where id::text = p_ref; end if;
  if p.id is null then raise exception 'user_not_found'; end if;
  select * into f from friendships where least(requester,addressee) = least(me,p.id) and greatest(requester,addressee) = greatest(me,p.id);
  return jsonb_build_object('id', p.id, 'uid', p.friend_code, 'display_name', p.display_name, 'avatar', p.avatar, 'frame', p.frame,
    'background', p.background, 'accessory', p.accessory, 'title', p.title, 'photo', p.photo, 'verified', p.verified and p.role = 'admin',
    'xp', p.xp, 'rating', p.rating, 'best_streak', p.best_streak, 'created_at', p.created_at, 'is_me', p.id = me,
    'friends', (select count(*) from friendships where status = 'accepted' and p.id in (requester, addressee)),
    'friendship', case when f.id is null then null else jsonb_build_object('id', f.id, 'status', f.status, 'incoming', f.addressee = me) end,
    'blocked', exists (select 1 from blocks where user_id = me and blocked_id = p.id));
end $$;

-- hiragana & katakana starter pack: 10 diamonds the first time each row is finished
create table public.kana_progress (
  user_id uuid references public.profiles on delete cascade,
  script text not null check (script in ('h','k')),
  grp text not null,
  primary key (user_id, script, grp)
);
alter table public.kana_progress enable row level security;
create policy own_read on public.kana_progress for select to authenticated using (user_id = auth.uid());

create function public.complete_kana(p_script text, p_group text) returns int language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'login required'; end if;
  if p_script not in ('h','k') or p_group <> all (array['a','ka','sa','ta','na','ha','ma','ya','ra','wa','ga','za','da','ba','pa','kya','gya']) then
    raise exception 'bad group';
  end if;
  insert into kana_progress values (uid, p_script, p_group) on conflict do nothing;
  if not found then return 0; end if;
  perform add_xp(uid, 10, 'kana');
  return 10;
end $$;

-- inbox: announcements and gifts
create table public.mail (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('news','gift','event')),
  title text not null check (char_length(title) between 1 and 80),
  body text not null default '' check (char_length(body) <= 1000),
  diamonds int not null default 0 check (diamonds between 0 and 100000),
  items text[] not null default '{}',
  to_all boolean not null,
  starts_at timestamptz not null default now(),
  expires_at timestamptz,
  created_by uuid references public.profiles on delete set null,
  revoked boolean not null default false
);
create table public.mail_targets (
  mail_id bigint references public.mail on delete cascade,
  user_id uuid references public.profiles on delete cascade,
  primary key (mail_id, user_id)
);
create table public.mail_state (
  mail_id bigint references public.mail on delete cascade,
  user_id uuid references public.profiles on delete cascade,
  claimed_at timestamptz,
  primary key (mail_id, user_id)
);
alter table public.mail enable row level security;
alter table public.mail_targets enable row level security;
alter table public.mail_state enable row level security;

create function public.can_gift() returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from profiles where id = auth.uid() and (is_owner or (role = 'admin' and can_gift))) $$;

create function public.send_mail(p_title text, p_body text, p_diamonds int, p_items text[], p_to uuid[], p_starts timestamptz, p_expires timestamptz, p_event boolean default false)
returns bigint language plpgsql security definer set search_path = public as $$
declare items text[] := coalesce((select array_agg(distinct i) from unnest(p_items) i), '{}'); gems int := coalesce(p_diamonds, 0);
  starts timestamptz := coalesce(p_starts, now()); gift boolean; new_id bigint;
begin
  if not is_admin() then raise exception 'not_admin'; end if;
  gift := gems <> 0 or cardinality(items) > 0;
  if gift and not can_gift() then raise exception 'cannot_gift'; end if;
  if gems not between 0 and 100000 then raise exception 'bad_amount'; end if;
  if cardinality(items) > 20 or exists (select 1 from unnest(items) i where not exists (select 1 from cosmetics c where c.id = i)) then
    raise exception 'bad_items';
  end if;
  if p_to is not null and (cardinality(p_to) not between 1 and 100 or exists (select 1 from unnest(p_to) u where not exists (select 1 from profiles p where p.id = u))) then
    raise exception 'bad_recipients';
  end if;
  if p_expires is not null and p_expires <= greatest(starts, now()) then raise exception 'bad_dates'; end if;
  insert into mail(kind, title, body, diamonds, items, to_all, starts_at, expires_at, created_by)
    values (case when not gift then 'news' when p_event then 'event' else 'gift' end, btrim(p_title), coalesce(btrim(p_body), ''), gems, items, p_to is null, starts, p_expires, auth.uid())
    returning id into new_id;
  if p_to is not null then insert into mail_targets select new_id, u from (select distinct unnest(p_to) as u) x; end if;
  return new_id;
end $$;

create function public.mail_open(m public.mail, p_user uuid) returns boolean language sql stable security definer set search_path = public as
$$ select not m.revoked and m.starts_at <= now() and (m.expires_at is null or m.expires_at > now())
     and (m.to_all or exists (select 1 from mail_targets t where t.mail_id = m.id and t.user_id = p_user)) $$;

create function public.inbox() returns table(id bigint, kind text, title text, body text, diamonds int, items text[], sent_at timestamptz, expires_at timestamptz, seen boolean, claimed boolean)
language sql stable security definer set search_path = public as $$
  select m.id, m.kind, m.title, m.body, m.diamonds, m.items, m.starts_at, m.expires_at, s.mail_id is not null, s.claimed_at is not null
  from mail m left join mail_state s on s.mail_id = m.id and s.user_id = auth.uid()
  where auth.uid() is not null and (mail_open(m, auth.uid()) or (s.claimed_at is not null and not m.revoked))
  order by m.starts_at desc, m.id desc limit 50
$$;

create function public.read_mail(p_id bigint) returns void language sql security definer set search_path = public as $$
  insert into mail_state(mail_id, user_id) select m.id, auth.uid() from mail m where m.id = p_id and mail_open(m, auth.uid())
  on conflict do nothing
$$;

-- gifted diamonds are spendable but do not count towards level or leaderboard
create function public.claim_mail(p_id bigint) returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); m mail%rowtype;
begin
  if uid is null then raise exception 'login required'; end if;
  select * into m from mail where id = p_id;
  if m.id is null or not mail_open(m, uid) or (m.diamonds = 0 and cardinality(m.items) = 0) then raise exception 'not_available'; end if;
  insert into mail_state(mail_id, user_id, claimed_at) values (m.id, uid, now())
    on conflict (mail_id, user_id) do update set claimed_at = now() where mail_state.claimed_at is null;
  if not found then raise exception 'already_claimed'; end if;
  update profiles set diamonds = diamonds + m.diamonds where id = uid;
  insert into user_rewards select uid, unnest(m.items) on conflict do nothing;
  return jsonb_build_object('diamonds', m.diamonds, 'items', m.items);
end $$;

create function public.sent_mail() returns table(id bigint, kind text, title text, diamonds int, items text[], recipients text, claimed int, starts_at timestamptz, expires_at timestamptz, revoked boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'not_admin'; end if;
  return query select m.id, m.kind, m.title, m.diamonds, m.items,
      case when m.to_all then null else (select string_agg(p.display_name, ', ') from mail_targets t join profiles p on p.id = t.user_id where t.mail_id = m.id) end,
      (select count(*)::int from mail_state s where s.mail_id = m.id and s.claimed_at is not null), m.starts_at, m.expires_at, m.revoked
    from mail m where m.created_by = auth.uid() or exists (select 1 from profiles o where o.id = auth.uid() and o.is_owner)
    order by m.id desc limit 30;
end $$;

create function public.revoke_mail(p_id bigint) returns void language plpgsql security definer set search_path = public as $$
begin
  update mail set revoked = true where id = p_id and is_admin()
    and (created_by = auth.uid() or exists (select 1 from profiles o where o.id = auth.uid() and o.is_owner));
  if not found then raise exception 'forbidden'; end if;
end $$;

create function public.notif_counts() returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'chat', (select count(*) from messages m where m.recipient = auth.uid() and not m.deleted
       and m.id > coalesce((select last_id from chat_reads r where r.user_id = auth.uid() and r.peer_id = m.sender), 0)
       and not exists (select 1 from blocks b where b.user_id = auth.uid() and b.blocked_id = m.sender)),
    'mail', (select count(*) from mail m left join mail_state s on s.mail_id = m.id and s.user_id = auth.uid()
       where mail_open(m, auth.uid()) and (s.mail_id is null or (s.claimed_at is null and (m.diamonds > 0 or cardinality(m.items) > 0)))),
    'friends', (select count(*) from friendships where addressee = auth.uid() and status = 'pending'))
$$;

-- only the owner decides which admins may gift
create function public.set_can_gift(p_user uuid, p_on boolean) returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from profiles where id = auth.uid() and is_owner) then raise exception 'not_owner'; end if;
  update profiles set can_gift = p_on where id = p_user and role = 'admin';
  if not found then raise exception 'not_an_admin'; end if;
end $$;

create or replace function public.set_admin(p_email text, p_admin boolean)
returns void language plpgsql security definer set search_path = public as $$
declare target profiles%rowtype;
begin
  if not exists (select 1 from profiles p where p.id = auth.uid() and p.is_owner) then raise exception 'not_owner'; end if;
  select p.* into target from profiles p join auth.users u on u.id = p.id where lower(u.email) = lower(trim(p_email));
  if not found then raise exception 'user_not_found'; end if;
  if target.is_owner then raise exception 'owner_locked'; end if;
  update profiles set role = case when p_admin then 'admin' else 'user' end, can_gift = can_gift and p_admin where profiles.id = target.id;
end $$;

drop function public.list_admins();
create function public.list_admins() returns table (id uuid, email text, display_name text, is_owner boolean, verified boolean, can_gift boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  if not exists (select 1 from profiles p where p.id = auth.uid() and p.is_owner) then raise exception 'not_owner'; end if;
  return query select p.id, u.email::text, p.display_name, p.is_owner, p.verified, p.can_gift
    from profiles p join auth.users u on u.id = p.id
    where p.role = 'admin' order by p.is_owner desc, p.display_name;
end $$;

-- New Year 2027 set: only obtainable as a gift
insert into public.cosmetics (id, kind, unlock_type) values
  ('ev_hitsuji','avatar','event'), ('ev_fr_shogatsu','frame','event'), ('ev_ac_kadomatsu','accessory','event'),
  ('ev_tl_2027','title','event'), ('ev_bg_2027','background','event')
on conflict (id) do nothing;

revoke execute on function public.gen_uid(), public.blocked_between(uuid,uuid), public.mail_open(public.mail,uuid) from public, anon, authenticated;
revoke execute on function public.send_message(uuid,text), public.chat_fetch(uuid), public.chat_threads(), public.mark_read(uuid),
  public.delete_message(bigint), public.report_message(bigint), public.list_reports(), public.resolve_report(bigint,text), public.block_user(uuid,boolean),
  public.search_users(text), public.get_user(text), public.complete_kana(text,text), public.can_gift(),
  public.send_mail(text,text,int,text[],uuid[],timestamptz,timestamptz,boolean), public.inbox(), public.read_mail(bigint), public.claim_mail(bigint),
  public.sent_mail(), public.revoke_mail(bigint), public.notif_counts(), public.set_can_gift(uuid,boolean), public.list_admins()
  from public, anon, authenticated;
grant execute on function public.send_message(uuid,text), public.chat_fetch(uuid), public.chat_threads(), public.mark_read(uuid),
  public.delete_message(bigint), public.report_message(bigint), public.list_reports(), public.resolve_report(bigint,text), public.block_user(uuid,boolean),
  public.search_users(text), public.get_user(text), public.complete_kana(text,text), public.can_gift(),
  public.send_mail(text,text,int,text[],uuid[],timestamptz,timestamptz,boolean), public.inbox(), public.read_mail(bigint), public.claim_mail(bigint),
  public.sent_mail(), public.revoke_mail(bigint), public.notif_counts(), public.set_can_gift(uuid,boolean), public.list_admins()
  to authenticated;
