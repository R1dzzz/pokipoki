-- Diamonds + shop, profile photos, verified badge.
-- xp stays as "diamonds earned all time" (levels, leaderboard); diamonds is the spendable balance.
alter table public.profiles add column diamonds int not null default 0 check (diamonds >= 0);
alter table public.profiles add column verified boolean not null default false;
alter table public.profiles add column photo text;
update public.profiles set diamonds = xp;

create or replace function public.add_xp(p_user uuid, p_amount int, p_reason text, p_day date default null) returns void
language plpgsql security definer set search_path = public as $$
declare d date := coalesce(p_day, local_day());
begin
  update profiles set xp = xp + p_amount, diamonds = diamonds + greatest(p_amount, 0),
    streak = case when last_active is null or d > last_active + 1 then 1 when d = last_active + 1 then streak + 1 else streak end,
    last_active = greatest(coalesce(last_active, d), d)
  where id = p_user;
  update profiles set best_streak = greatest(best_streak, streak) where id = p_user;
  if p_amount > 0 then insert into xp_events(user_id, amount, reason) values (p_user, p_amount, p_reason); end if;
end $$;

-- battles pay more than studying
create or replace function public.finish_battle(p_id uuid, p_forfeit uuid default null) returns void language plpgsql security definer set search_path = public as $$
declare b battles%rowtype; w uuid; hr int; gr int; e numeric; s numeric; dh int := 0; dg int := 0; u uuid;
begin
  select * into b from battles where id = p_id for update;
  if b.status <> 'active' then return; end if;
  w := case when p_forfeit = b.host then b.guest when p_forfeit = b.guest then b.host
            when b.host_score > b.guest_score then b.host when b.guest_score > b.host_score then b.guest end;
  if b.mode = 'ranked' and (select count(*) from battles where mode = 'ranked' and status = 'finished'
        and least(host,guest) = least(b.host,b.guest) and greatest(host,guest) = greatest(b.host,b.guest)
        and finished_at >= day_start(local_day())) < 3 then
    select rating into hr from profiles where id = b.host;
    select rating into gr from profiles where id = b.guest;
    e := 1 / (1 + power(10, (gr - hr) / 400.0));
    s := case when w = b.host then 1 when w = b.guest then 0 else 0.5 end;
    dh := round(32 * (s - e)); dg := -dh;
    update profiles set rating = greatest(100, rating + dh) where id = b.host;
    update profiles set rating = greatest(100, rating + dg) where id = b.guest;
  end if;
  update battles set status = 'finished', winner = w, host_delta = dh, guest_delta = dg, finished_at = now() where id = p_id;
  foreach u in array array[b.host, b.guest] loop
    if u is distinct from p_forfeit and exists (select 1 from battle_answers where battle_id = p_id and user_id = u)
       and xp_today(u,'battle') < 900 then
      perform add_xp(u, case when w = u then 120 when w is null then 80 else 50 end, 'battle');
    end if;
  end loop;
end $$;

alter table public.cosmetics add column price int check (price > 0);
insert into public.cosmetics (id, kind, unlock_type, unlock_value, price) values
 ('av_kitsune','avatar','free',null,null),
 ('av_neko','avatar','free',null,null),
 ('av_hana','avatar','free',null,null),
 ('av_ren','avatar','free',null,null),
 ('ic_fuji','avatar','free',null,null),
 ('ic_onigiri','avatar','free',null,null),
 ('av_inu','avatar','free',null,null),
 ('av_panda','avatar','free',null,null),
 ('av_tanuki','avatar','shop',null,150),
 ('av_kuma','avatar','shop',null,150),
 ('av_kaeru','avatar','shop',null,150),
 ('av_yuki','avatar','shop',null,150),
 ('av_hiyoko','avatar','shop',null,150),
 ('av_saru','avatar','shop',null,150),
 ('av_koala','avatar','shop',null,150),
 ('ic_torii','avatar','shop',null,150),
 ('av_sora','avatar','shop',null,350),
 ('av_fukuro','avatar','shop',null,350),
 ('av_tora','avatar','shop',null,350),
 ('av_shishi','avatar','shop',null,350),
 ('av_rakko','avatar','shop',null,350),
 ('av_tako','avatar','shop',null,350),
 ('av_kame','avatar','shop',null,350),
 ('av_namake','avatar','shop',null,350),
 ('av_kujira','avatar','shop',null,350),
 ('av_ninja','avatar','shop',null,800),
 ('av_maho','avatar','shop',null,800),
 ('av_robot','avatar','shop',null,800),
 ('av_obake','avatar','shop',null,800),
 ('av_uchu','avatar','shop',null,800),
 ('av_tengu','avatar','shop',null,800),
 ('av_ryu','avatar','shop',null,1500),
 ('av_uni','avatar','shop',null,1500),
 ('ic_daruma','avatar','achievement','streak_7',null),
 ('av_oni','avatar','achievement','wins_25',null),
 ('fr_line','frame','free',null,null),
 ('fr_sakura','frame','shop',null,300),
 ('fr_momiji','frame','shop',null,300),
 ('fr_clover','frame','shop',null,300),
 ('fr_ichigo','frame','shop',null,350),
 ('fr_himawari','frame','shop',null,400),
 ('fr_hana','frame','shop',null,400),
 ('fr_love','frame','shop',null,400),
 ('fr_yuki','frame','shop',null,500),
 ('fr_hoshi','frame','shop',null,600),
 ('fr_api','frame','shop',null,800),
 ('fr_kilat','frame','shop',null,800),
 ('fr_gem','frame','shop',null,1500),
 ('fr_mahkota','frame','shop',null,2000),
 ('fr_wave','frame','achievement','reviews_500',null),
 ('fr_gold','frame','season',null,null),
 ('fr_champion','frame','season',null,null),
 ('ac_hachimaki','accessory','shop',null,150),
 ('ac_cap','accessory','shop',null,150),
 ('ac_sakura','accessory','shop',null,200),
 ('ac_star','accessory','shop',null,200),
 ('ac_helmet','accessory','shop',null,250),
 ('ac_straw','accessory','shop',null,300),
 ('ac_sun','accessory','shop',null,300),
 ('ac_goggles','accessory','shop',null,300),
 ('ac_butterfly','accessory','shop',null,350),
 ('ac_chick','accessory','shop',null,400),
 ('ac_hat','accessory','shop',null,500),
 ('ac_phones','accessory','shop',null,500),
 ('ac_grad','accessory','shop',null,700),
 ('ac_flower','accessory','shop',null,200),
 ('ac_glasses','accessory','achievement','practice_100',null),
 ('ac_crown','accessory','achievement','mature_100',null),
 ('tl_newbie','title','free',null,null),
 ('tl_sakura','title','shop',null,300),
 ('tl_petualang','title','shop',null,300),
 ('tl_kenshu','title','shop',null,400),
 ('tl_kanji','title','shop',null,500),
 ('tl_samurai','title','shop',null,600),
 ('tl_ninja','title','shop',null,600),
 ('tl_senpai','title','shop',null,800),
 ('tl_bintang','title','shop',null,900),
 ('tl_shokunin','title','shop',null,1000),
 ('tl_legenda','title','shop',null,2500),
 ('tl_diligent','title','achievement','streak_7',null),
 ('tl_scholar','title','achievement','reviews_500',null),
 ('tl_master','title','achievement','reviews_5000',null),
 ('tl_duelist','title','achievement','wins_1',null),
 ('tl_friend','title','achievement','friends_3',null),
 ('tl_iron','title','achievement','streak_100',null),
 ('tl_champion','title','season',null,null),
 ('bg_grid','background','free',null,null),
 ('bg_seigaiha','background','shop',null,200),
 ('bg_sunset','background','shop',null,300),
 ('bg_shinagawa','background','shop',null,300),
 ('bg_hakone','background','shop',null,500),
 ('bg_hara','background','shop',null,800),
 ('bg_oiso','background','shop',null,400),
 ('bg_shono','background','shop',null,600),
 ('bg_kameyama','background','shop',null,600),
 ('bg_yui','background','shop',null,400),
 ('bg_ejiri','background','shop',null,400),
 ('bg_arai','background','shop',null,400),
 ('bg_kuwana','background','shop',null,500),
 ('bg_yoshida','background','shop',null,300),
 ('bg_odawara','background','shop',null,300),
 ('bg_shimada','background','shop',null,400),
 ('bg_shirasuka','background','shop',null,300),
 ('bg_numazu','background','shop',null,700),
 ('bg_mariko','background','shop',null,500),
 ('bg_okabe','background','shop',null,500),
 ('bg_miya','background','shop',null,700),
 ('bg_kanagawa','background','shop',null,600),
 ('bg_stars','background','achievement','streak_30',null),
 ('bg_season','background','season',null,null)
on conflict (id) do update set kind = excluded.kind, unlock_type = excluded.unlock_type, unlock_value = excluded.unlock_value, price = excluded.price;

drop function public.my_cosmetics();
create function public.my_cosmetics() returns table(id text, kind text, unlock_type text, unlock_value text, price int, owned boolean)
language sql stable security definer set search_path = public as
$$ select c.id, c.kind, c.unlock_type, c.unlock_value, c.price, owns(auth.uid(), c.id) from cosmetics c order by c.kind, c.price nulls first, c.id $$;

create function public.buy_cosmetic(p_id text) returns int language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); c cosmetics%rowtype; have int;
begin
  if uid is null then raise exception 'login required'; end if;
  select * into c from cosmetics where id = p_id and unlock_type = 'shop' and price is not null;
  if not found then raise exception 'not_for_sale'; end if;
  select diamonds into have from profiles where id = uid for update;  -- serialises double taps
  if owns(uid, p_id) then raise exception 'already_owned'; end if;
  if have < c.price then raise exception 'not_enough_diamonds'; end if;
  update profiles set diamonds = diamonds - c.price where id = uid;
  insert into user_rewards values (uid, p_id);
  return have - c.price;
end $$;

-- choosing a collection avatar replaces the uploaded photo
create or replace function public.equip(p_kind text, p_id text) returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if p_kind not in ('avatar','frame','background','accessory','title') then raise exception 'bad kind'; end if;
  if p_id is null and p_kind = 'avatar' then raise exception 'avatar required'; end if;
  if p_id is not null and (not exists (select 1 from cosmetics where id = p_id and kind = p_kind) or not owns(uid, p_id)) then
    raise exception 'locked';
  end if;
  execute format('update profiles set %I = $1 where id = $2', p_kind) using p_id, uid;
  if p_kind = 'avatar' then update profiles set photo = null where id = uid; end if;
end $$;

-- profile photos: public to view, each user writes only inside their own folder
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('avatars', 'avatars', true, 1048576, array['image/webp','image/jpeg','image/png']) on conflict (id) do nothing;
create function public.photo_slots_left() returns boolean language sql stable security definer set search_path = public, storage as
$$ select count(*) < 5 from storage.objects where bucket_id = 'avatars' and name like auth.uid()::text || '/%' $$;
create policy avatar_select on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));
create policy avatar_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text and public.photo_slots_left());
create policy avatar_delete on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));

create function public.set_photo(p_path text) returns void language plpgsql security definer set search_path = public, storage as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'login required'; end if;
  if p_path is not null and (p_path !~ ('^' || uid::text || '/[0-9]+\.(webp|jpg|png)$')
     or not exists (select 1 from storage.objects where bucket_id = 'avatars' and name = p_path)) then
    raise exception 'bad_photo';
  end if;
  update public.profiles set photo = p_path where id = uid;
end $$;

-- moderation: an admin can take down someone's photo
create function public.admin_clear_photo(p_email text) returns text language plpgsql security definer set search_path = public as $$
declare target uuid; old text;
begin
  if not is_admin() then raise exception 'not_admin'; end if;
  select id into target from auth.users where lower(email) = lower(trim(p_email));
  if target is null then raise exception 'user_not_found'; end if;
  select photo into old from profiles where id = target;
  update profiles set photo = null where id = target;
  return old;
end $$;

-- the blue check: admins switch their own, the owner switches any admin's
create function public.set_verified(p_user uuid, p_on boolean) returns void language plpgsql security definer set search_path = public as $$
declare me profiles%rowtype;
begin
  select * into me from profiles where id = auth.uid();
  if me.role is distinct from 'admin' or (p_user <> me.id and not me.is_owner) then raise exception 'forbidden'; end if;
  update profiles set verified = p_on where id = p_user and role = 'admin';
  if not found then raise exception 'not_an_admin'; end if;
end $$;

-- what other players may see next to a name
create function public.badges(p_ids uuid[]) returns table(id uuid, photo text, verified boolean)
language sql stable security definer set search_path = public as
$$ select p.id, p.photo, p.verified and p.role = 'admin' from profiles p where auth.uid() is not null and p.id = any(p_ids[1:100]) $$;

drop function public.list_admins();
create function public.list_admins() returns table (id uuid, email text, display_name text, is_owner boolean, verified boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  if not exists (select 1 from profiles p where p.id = auth.uid() and p.is_owner) then raise exception 'not_owner'; end if;
  return query select p.id, u.email::text, p.display_name, p.is_owner, p.verified
    from profiles p join auth.users u on u.id = p.id
    where p.role = 'admin' order by p.is_owner desc, p.display_name;
end $$;

revoke execute on function public.my_cosmetics(), public.buy_cosmetic(text), public.photo_slots_left(), public.set_photo(text),
  public.admin_clear_photo(text), public.set_verified(uuid,boolean), public.badges(uuid[]), public.list_admins() from public, anon, authenticated;
grant execute on function public.my_cosmetics(), public.buy_cosmetic(text), public.photo_slots_left(), public.set_photo(text),
  public.admin_clear_photo(text), public.set_verified(uuid,boolean), public.badges(uuid[]), public.list_admins() to authenticated;
