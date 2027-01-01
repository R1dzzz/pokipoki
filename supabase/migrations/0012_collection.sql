-- Rarity tiers, decorative nameplates, and a seven day daily check-in.

alter table public.cosmetics add column rarity text not null default 'common' check (rarity in ('common','rare','epic','legendary','mythic'));
alter table public.cosmetics drop constraint cosmetics_kind_check;
alter table public.cosmetics add constraint cosmetics_kind_check check (kind in ('avatar','frame','background','accessory','title','nameplate'));
alter table public.profiles add column nameplate text references public.cosmetics;

-- Existing items: new prices for a few frames, then a tier for each (by price, with exceptions).
update public.cosmetics set kind = 'frame', unlock_type = 'shop', unlock_value = null, price = 900 where id = 'fr_api';
update public.cosmetics set kind = 'frame', unlock_type = 'shop', unlock_value = null, price = 200 where id = 'fr_clover';
update public.cosmetics set kind = 'frame', unlock_type = 'shop', unlock_value = null, price = 800 where id = 'fr_hoshi';
update public.cosmetics set kind = 'frame', unlock_type = 'shop', unlock_value = null, price = 900 where id = 'fr_kilat';
update public.cosmetics set kind = 'frame', unlock_type = 'shop', unlock_value = null, price = 700 where id = 'fr_yuki';
update public.cosmetics set rarity = case when price is null or price <= 200 then 'common' when price <= 500 then 'rare' when price <= 1000 then 'epic' when price <= 2500 then 'legendary' else 'mythic' end;
update public.cosmetics set rarity = 'epic' where id in ('ac_crown','av_oni','bg_stars','ev_ac_kadomatsu','ev_hitsuji','ev_tl_2027','fr_wave','tl_scholar');
update public.cosmetics set rarity = 'rare' where id in ('ac_glasses','ic_daruma','tl_diligent','tl_duelist','tl_friend');
update public.cosmetics set rarity = 'legendary' where id in ('bg_season','ev_bg_2027','ev_fr_shogatsu','fr_champion','fr_gold','tl_champion','tl_iron','tl_master');
insert into public.cosmetics (id, kind, unlock_type, unlock_value, price, rarity) values
 ('bg_aurora','background','shop',null,1000,'epic'),
 ('bg_galaksi','background','shop',null,6000,'mythic'),
 ('bg_hutan','background','shop',null,500,'rare'),
 ('bg_kastel','background','shop',null,2500,'legendary'),
 ('bg_lentera','background','checkin',null,null,'epic'),
 ('bg_naga','background','shop',null,5000,'mythic'),
 ('bg_padang','background','shop',null,200,'common'),
 ('bg_sakura','background','shop',null,900,'epic'),
 ('bg_senja','background','shop',null,500,'rare'),
 ('fr_fajar','frame','checkin',null,null,'legendary'),
 ('fr_galaksi','frame','shop',null,6000,'mythic'),
 ('fr_malaikat','frame','shop',null,2200,'legendary'),
 ('fr_naga','frame','shop',null,5000,'mythic'),
 ('fr_phoenix','frame','shop',null,2500,'legendary'),
 ('fr_sumi','frame','shop',null,1000,'epic'),
 ('np_ametis','nameplate','shop',null,1000,'epic'),
 ('np_baja','nameplate','shop',null,200,'common'),
 ('np_bintang','nameplate','shop',null,6000,'mythic'),
 ('np_fajar','nameplate','checkin',null,null,'rare'),
 ('np_gading','nameplate','shop',null,2400,'legendary'),
 ('np_giok','nameplate','shop',null,150,'common'),
 ('np_ilmu','nameplate','achievement','streak_30',null,'epic'),
 ('np_langit','nameplate','shop',null,5000,'mythic'),
 ('np_rubi','nameplate','shop',null,800,'epic'),
 ('np_safir','nameplate','shop',null,500,'rare'),
 ('np_sakura','nameplate','shop',null,400,'rare'),
 ('np_surya','nameplate','shop',null,2000,'legendary'),
 ('np_teratai','nameplate','checkin',null,null,'legendary');

create or replace function public.equip(p_kind text, p_id text) returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'login required'; end if;
  if p_kind not in ('avatar','frame','background','accessory','title','nameplate') then raise exception 'bad kind'; end if;
  if p_id is null and p_kind = 'avatar' then raise exception 'avatar required'; end if;
  if p_id is not null and (not exists (select 1 from cosmetics where id = p_id and kind = p_kind) or not owns(uid, p_id)) then
    raise exception 'locked';
  end if;
  execute format('update profiles set %I = $1 where id = $2', p_kind) using p_id, uid;
  if p_kind = 'avatar' then update profiles set photo = null where id = uid; end if;
end $$;

drop function public.my_cosmetics();
create function public.my_cosmetics() returns table(id text, kind text, unlock_type text, unlock_value text, price int, owned boolean, rarity text)
language sql stable security definer set search_path = public as
$$ select c.id, c.kind, c.unlock_type, c.unlock_value, c.price, owns(auth.uid(), c.id), c.rarity from cosmetics c
   order by c.kind, array_position(array['common','rare','epic','legendary','mythic'], c.rarity), c.price nulls first, c.id $$;

drop function public.badges(uuid[]);
create function public.badges(p_ids uuid[]) returns table(id uuid, photo text, verified boolean, nameplate text)
language sql stable security definer set search_path = public as
$$ select p.id, p.photo, p.verified and p.role = 'admin', p.nameplate from profiles p where auth.uid() is not null and p.id = any(p_ids[1:100]) $$;

create or replace function public.get_user(p_ref text) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare me uuid := auth.uid(); p profiles%rowtype; f friendships%rowtype;
begin
  if me is null then raise exception 'login required'; end if;
  if p_ref ~ '^[0-9]{9}$' then select * into p from profiles where friend_code = p_ref;
  else select * into p from profiles where id::text = p_ref; end if;
  if p.id is null then raise exception 'user_not_found'; end if;
  select * into f from friendships where least(requester,addressee) = least(me,p.id) and greatest(requester,addressee) = greatest(me,p.id);
  return jsonb_build_object('id', p.id, 'uid', p.friend_code, 'display_name', p.display_name, 'avatar', p.avatar, 'frame', p.frame,
    'background', p.background, 'accessory', p.accessory, 'title', p.title, 'nameplate', p.nameplate, 'photo', p.photo, 'verified', p.verified and p.role = 'admin',
    'xp', p.xp, 'rating', p.rating, 'best_streak', p.best_streak, 'created_at', p.created_at, 'is_me', p.id = me,
    'friends', (select count(*) from friendships where status = 'accepted' and p.id in (requester, addressee)),
    'friendship', case when f.id is null then null else jsonb_build_object('id', f.id, 'status', f.status, 'incoming', f.addressee = me) end,
    'blocked', exists (select 1 from blocks where user_id = me and blocked_id = p.id));
end $$;

-- Daily check-in. One claim per Asia/Jakarta day; a missed day does not reset the seven day card.
create table public.checkins (
  user_id uuid not null references public.profiles on delete cascade,
  day date not null,
  cycle int not null,
  step int not null check (step between 1 and 7),
  diamonds int not null check (diamonds >= 0),
  item text references public.cosmetics,
  created_at timestamptz not null default now(),
  primary key (user_id, day)
);
alter table public.checkins enable row level security;
revoke all on public.checkins from anon, authenticated;

-- fallback = extra diamonds paid instead when the player already owns the item
create function public.checkin_plan(p_cycle int) returns table(step int, diamonds int, item text, fallback int)
language sql immutable set search_path = public as $$
  values (1, 30, null::text, 0), (2, 40, null, 0), (3, 20, 'np_fajar', 60), (4, 60, null, 0), (5, 0, 'bg_lentera', 150), (6, 100, null, 0),
         (7, 150, case p_cycle % 2 when 0 then 'fr_fajar' else 'np_teratai' end, 400)
$$;

create function public.checkin_state() returns jsonb language plpgsql stable security definer set search_path = public as $$
declare uid uuid := auth.uid(); today date := local_day(); l checkins%rowtype; c int := 0; n int := 1; claimed boolean := false; done int; list jsonb;
begin
  if uid is null then raise exception 'login required'; end if;
  select * into l from checkins where user_id = uid order by day desc limit 1;
  if l.user_id is not null then
    if l.day >= today then claimed := true; c := l.cycle; n := l.step;
    elsif l.step = 7 then c := l.cycle + 1; n := 1;
    else c := l.cycle; n := l.step + 1; end if;
  end if;
  done := case when claimed then n else n - 1 end;
  select jsonb_agg(jsonb_build_object('step', p.step, 'claimed', p.step <= done,
           'diamonds', case when p.step <= done then coalesce(k.diamonds, 0) when p.item is not null and owns(uid, p.item) then p.diamonds + p.fallback else p.diamonds end,
           'item', case when p.step <= done then k.item when p.item is not null and owns(uid, p.item) then null else p.item end) order by p.step)
    into list from checkin_plan(c) p left join checkins k on k.user_id = uid and k.cycle = c and k.step = p.step;
  return jsonb_build_object('day', today, 'claimed_today', claimed, 'step', n, 'rewards', list);
end $$;

create function public.claim_checkin() returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); today date := local_day(); l checkins%rowtype; c int := 0; n int := 1; r record; gems int; got text;
begin
  if uid is null then raise exception 'login required'; end if;
  perform 1 from profiles where id = uid for update;  -- serialises double taps
  select * into l from checkins where user_id = uid order by day desc limit 1;
  if l.user_id is not null then
    if l.day >= today then raise exception 'already_claimed'; end if;
    if l.step = 7 then c := l.cycle + 1; else c := l.cycle; n := l.step + 1; end if;
  end if;
  select * into r from checkin_plan(c) p where p.step = n;
  gems := r.diamonds; got := r.item;
  if got is not null and owns(uid, got) then gems := gems + r.fallback; got := null; end if;
  insert into checkins (user_id, day, cycle, step, diamonds, item) values (uid, today, c, n, gems, got);
  -- a gift, not study: it must not count towards XP, level or the leaderboard
  update profiles set diamonds = diamonds + gems where id = uid;
  if got is not null then insert into user_rewards values (uid, got) on conflict do nothing; end if;
  return jsonb_build_object('step', n, 'diamonds', gems, 'item', got);
end $$;

revoke execute on function public.checkin_plan(int) from public, anon, authenticated;
revoke execute on function public.equip(text,text), public.my_cosmetics(), public.badges(uuid[]), public.get_user(text), public.checkin_state(), public.claim_checkin() from public, anon;
grant execute on function public.equip(text,text), public.my_cosmetics(), public.badges(uuid[]), public.get_user(text), public.checkin_state(), public.claim_checkin() to authenticated;
