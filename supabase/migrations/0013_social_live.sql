-- Read receipts, online status between friends, and sharing collection items or studied cards in chat.
-- Only adds things, so app versions already installed keep working.

create table public.presence (
  user_id uuid primary key references public.profiles on delete cascade,
  last_seen timestamptz not null default now(),
  away boolean not null default false,
  hidden boolean not null default false
);
alter table public.presence enable row level security;
revoke all on public.presence from anon, authenticated;

-- called once a minute while the app is on screen, and with p_here = false when it is put away
create function public.ping(p_here boolean default true) returns void language sql security definer set search_path = public as $$
  insert into presence(user_id, away) select auth.uid(), not p_here where auth.uid() is not null
  on conflict (user_id) do update set last_seen = now(), away = not p_here
$$;

create function public.set_presence_hidden(p_on boolean) returns void language sql security definer set search_path = public as $$
  insert into presence(user_id, hidden) select auth.uid(), p_on where auth.uid() is not null
  on conflict (user_id) do update set hidden = excluded.hidden
$$;

create function public.my_presence_hidden() returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select hidden from presence where user_id = auth.uid()), false)
$$;

-- accepted friends only; blocked and hidden people are left out
create function public.friends_presence() returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_object_agg(x.user_id, jsonb_build_object('online', not x.away and x.last_seen > now() - interval '150 seconds', 'seen', x.last_seen)), '{}')
  from friendships f join presence x on x.user_id = case when f.requester = auth.uid() then f.addressee else f.requester end
  where f.status = 'accepted' and auth.uid() in (f.requester, f.addressee) and not x.hidden and not blocked_between(auth.uid(), x.user_id)
$$;

-- the newest message of mine that the other person has opened
create function public.chat_read_upto(p_peer uuid) returns bigint language sql stable security definer set search_path = public as $$
  select coalesce((select last_id from chat_reads where user_id = p_peer and peer_id = auth.uid() and not blocked_between(auth.uid(), p_peer)), 0)
$$;

-- for the message list: is the last message of each conversation mine, and has it been read
create function public.chat_receipts() returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_object_agg(l.peer, jsonb_build_object('mine', l.sender = auth.uid(), 'read', l.id <= coalesce(r.last_id, 0))), '{}')
  from (
    select distinct on (peer) peer, id, sender
    from (select id, sender, case when sender = auth.uid() then recipient else sender end as peer
          from messages where recipient is not null and auth.uid() in (sender, recipient)) m
    order by peer, id desc) l
  left join chat_reads r on r.user_id = l.peer and r.peer_id = auth.uid()
$$;

alter table public.messages add column share jsonb;

create function public.clear_share() returns trigger language plpgsql set search_path = public as $$
begin
  if new.deleted then new.share := null; end if;
  return new;
end $$;
create trigger messages_clear_share before update on public.messages for each row execute function public.clear_share();

-- What is shown is built here from the database, so nobody can show off something they do not have.
-- The plain-text body keeps old app versions, notifications and moderation readable.
create function public.share_to_chat(p_to uuid, p_kind text, p_ref text, p_note text default '') returns bigint
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); note text := btrim(coalesce(p_note, ''), E' \t\r\n'); s jsonb; summary text; c cards%rowtype; new_id bigint;
begin
  if uid is null then raise exception 'login required'; end if;
  if char_length(note) > 200 then raise exception 'bad_message'; end if;
  if p_kind = 'item' then
    if not exists (select 1 from cosmetics where id = p_ref) or not owns(uid, p_ref) then raise exception 'not_yours'; end if;
    s := jsonb_build_object('kind', 'item', 'id', p_ref);
    summary := 'Pamer koleksi PokiPoki ✨';
  elsif p_kind = 'card' and p_ref ~ '^[0-9]{1,18}$' then
    select k.* into c from cards k join review_states r on r.card_id = k.id and r.user_id = uid
      where k.id = p_ref::bigint and (k.owner_id = uid or (k.owner_id is null and k.status = 'approved'));
    if not found then raise exception 'not_studied'; end if;
    s := jsonb_build_object('kind', 'card', 'written', c.written, 'reading', c.reading, 'meaning', c.meaning, 'level', c.level, 'category', c.category);
    summary := 'Kartu yang kupelajari: ' || c.written || ' — ' || left(c.meaning, 150);
  else
    raise exception 'bad_share';
  end if;
  new_id := send_message(p_to, left(case when note = '' then summary else note || E'\n' || summary end, 500));
  update messages set share = s || jsonb_build_object('note', note) where id = new_id;
  return new_id;
end $$;

-- chat_fetch plus what was shared
create function public.chat_room(p_peer uuid default null) returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(to_jsonb(f) || jsonb_build_object('share', m.share) order by f.id), '[]')
  from chat_fetch(p_peer) f join messages m on m.id = f.id
$$;

revoke execute on function public.ping(boolean), public.set_presence_hidden(boolean), public.my_presence_hidden(), public.friends_presence(),
  public.chat_read_upto(uuid), public.chat_receipts(), public.clear_share(), public.share_to_chat(uuid,text,text,text), public.chat_room(uuid) from public, anon, authenticated;
grant execute on function public.ping(boolean), public.set_presence_hidden(boolean), public.my_presence_hidden(), public.friends_presence(),
  public.chat_read_upto(uuid), public.chat_receipts(), public.share_to_chat(uuid,text,text,text), public.chat_room(uuid) to authenticated;
