-- XP, streak, reviews, practice, quests, achievements, cosmetics, seasons, friends
create table public.quests (id text primary key, period text not null, metric text not null, target int not null, xp int not null);
create table public.quest_claims (user_id uuid references public.profiles on delete cascade, quest_id text references public.quests, period_start date, primary key (user_id, quest_id, period_start));
create table public.achievements (id text primary key, metric text not null, target int not null);
create table public.user_achievements (user_id uuid references public.profiles on delete cascade, achievement_id text references public.achievements, unlocked_at timestamptz default now(), primary key (user_id, achievement_id));
create table public.cosmetics (id text primary key, kind text not null check (kind in ('avatar','frame','background','accessory','title')), unlock_type text not null, unlock_value text);
create table public.user_rewards (user_id uuid references public.profiles on delete cascade, cosmetic_id text references public.cosmetics, primary key (user_id, cosmetic_id));
create table public.seasons (id text primary key, starts_at timestamptz not null, ends_at timestamptz not null);
create table public.season_claims (user_id uuid references public.profiles on delete cascade, season_id text references public.seasons, primary key (user_id, season_id));
create table public.friendships (
  id bigint generated always as identity primary key,
  requester uuid not null references public.profiles on delete cascade,
  addressee uuid not null references public.profiles on delete cascade,
  status text not null default 'pending' check (status in ('pending','accepted')),
  created_at timestamptz not null default now(), check (requester <> addressee)
);
create unique index friend_pair on public.friendships (least(requester,addressee), greatest(requester,addressee));

do $$ declare t text; begin
  foreach t in array array['quests','quest_claims','achievements','user_achievements','cosmetics','user_rewards','seasons','season_claims','friendships'] loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;
create policy read_all on public.quests for select to authenticated using (true);
create policy read_all on public.achievements for select to authenticated using (true);
create policy read_all on public.cosmetics for select to authenticated using (true);
create policy read_all on public.seasons for select to authenticated using (true);
create policy own_read on public.quest_claims for select to authenticated using (user_id = auth.uid());
create policy own_read on public.user_achievements for select to authenticated using (user_id = auth.uid());
create policy own_read on public.user_rewards for select to authenticated using (user_id = auth.uid());
create policy own_read on public.season_claims for select to authenticated using (user_id = auth.uid());
create policy own_read on public.friendships for select to authenticated using (auth.uid() in (requester, addressee));

create function public.local_day(t timestamptz default now()) returns date language sql immutable set search_path = public as
$$ select (t at time zone 'Asia/Jakarta')::date $$;
create function public.day_start(d date) returns timestamptz language sql immutable set search_path = public as
$$ select d::timestamp at time zone 'Asia/Jakarta' $$;

create function public.add_xp(p_user uuid, p_amount int, p_reason text, p_day date default null) returns void
language plpgsql security definer set search_path = public as $$
declare d date := coalesce(p_day, local_day());
begin
  update profiles set xp = xp + p_amount,
    streak = case when last_active is null or d > last_active + 1 then 1 when d = last_active + 1 then streak + 1 else streak end,
    last_active = greatest(coalesce(last_active, d), d)
  where id = p_user;
  update profiles set best_streak = greatest(best_streak, streak) where id = p_user;
  if p_amount > 0 then insert into xp_events(user_id, amount, reason) values (p_user, p_amount, p_reason); end if;
end $$;

create function public.xp_today(p_user uuid, p_reason text) returns int language sql stable security definer set search_path = public as
$$ select coalesce(sum(amount),0)::int from xp_events where user_id = p_user and reason = p_reason and created_at >= day_start(local_day()) $$;

create function public.submit_review(p_card bigint, p_rating int, p_state jsonb, p_at timestamptz default now()) returns jsonb
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); at_ts timestamptz; prev review_states%rowtype; gain int := 0; found_prev boolean;
begin
  if uid is null then raise exception 'login required'; end if;
  if p_rating not between 1 and 4 then raise exception 'bad rating'; end if;
  if not exists (select 1 from cards where id = p_card and (owner_id = uid or (owner_id is null and status = 'approved'))) then
    raise exception 'card not available';
  end if;
  at_ts := greatest(least(coalesce(p_at, now()), now()), now() - interval '30 days');
  perform 1 from profiles where id = uid for update;
  select * into prev from review_states where user_id = uid and card_id = p_card;
  found_prev := found;
  if found_prev and prev.last_review >= at_ts - interval '1 second' then
    return jsonb_build_object('xp', 0, 'stale', true);
  end if;
  if not found_prev then gain := 8;
  elsif prev.due <= at_ts + interval '1 hour' then gain := case when p_rating = 1 then 2 else 5 end;
  end if;
  if xp_today(uid, 'review') >= 1500 then gain := 0; end if;
  insert into review_states values (uid, p_card,
    greatest(at_ts, least((p_state->>'due')::timestamptz, at_ts + interval '36500 days')),
    (p_state->>'stability')::real, (p_state->>'difficulty')::real,
    coalesce((p_state->>'elapsed_days')::int,0), coalesce((p_state->>'scheduled_days')::int,0),
    coalesce((p_state->>'learning_steps')::int,0), coalesce((p_state->>'reps')::int,0),
    coalesce((p_state->>'lapses')::int,0), (p_state->>'state')::smallint, at_ts)
  on conflict (user_id, card_id) do update set due = excluded.due, stability = excluded.stability,
    difficulty = excluded.difficulty, elapsed_days = excluded.elapsed_days, scheduled_days = excluded.scheduled_days,
    learning_steps = excluded.learning_steps, reps = excluded.reps, lapses = excluded.lapses,
    state = excluded.state, last_review = excluded.last_review;
  insert into review_logs(user_id, card_id, rating, state_before, reviewed_at)
    values (uid, p_card, p_rating, case when found_prev then prev.state else 0 end, at_ts);
  perform add_xp(uid, gain, 'review', local_day(greatest(at_ts, now() - interval '48 hours')));
  return jsonb_build_object('xp', gain);
end $$;

create function public.kana_norm(t text) returns text language sql immutable set search_path = public as
$$ select lower(translate(regexp_replace(coalesce(t,''), '[\s～〜。、.]', '', 'g'),
 'ァアィイゥウェエォオカガキギクグケゲコゴサザシジスズセゼソゾタダチヂッツヅテデトドナニヌネノハバパヒビピフブプヘベペホボポマミムメモャヤュユョヨラリルレロワヲンヴ',
 'ぁあぃいぅうぇえぉおかがきぎくぐけげこごさざしじすずせぜそぞただちぢっつづてでとどなにぬねのはばぱひびぴふぶぷへべぺほぼぽまみむめもゃやゅゆょよらりるれろわをんゔ')) $$;

create function public.submit_practice(p_card bigint, p_mode text, p_answer text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); c cards%rowtype; ok boolean; gain int := 0;
begin
  if uid is null then raise exception 'login required'; end if;
  select * into c from cards where id = p_card and (owner_id = uid or (owner_id is null and status = 'approved'));
  if not found then raise exception 'card not available'; end if;
  ok := case
    when p_mode in ('mc_jp','listening') then lower(p_answer) = lower(c.meaning)
    when p_mode = 'mc_id' then p_answer = c.written
    when p_mode = 'kanji' then kana_norm(p_answer) = kana_norm(c.reading)
    when p_mode = 'typing' then kana_norm(p_answer) in (kana_norm(c.reading), kana_norm(c.written))
    when p_mode in ('conj_te','conj_dict','conj_nai','conj_ta') then kana_norm(p_answer) = kana_norm(c.extra->>substr(p_mode,6))
  end;
  if ok is null then ok := false; end if;
  perform 1 from profiles where id = uid for update;
  if ok and xp_today(uid,'practice') < 500 and not exists
     (select 1 from practice_log where user_id = uid and card_id = p_card and mode = p_mode and correct and at > now() - interval '1 hour')
  then gain := 3; end if;
  insert into practice_log(user_id, card_id, mode, correct) values (uid, p_card, p_mode, ok);
  perform add_xp(uid, gain, 'practice');
  return jsonb_build_object('correct', ok, 'xp', gain);
end $$;

create function public.owns(p_user uuid, p_cos text) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from cosmetics c, profiles p where c.id = p_cos and p.id = p_user and (
    c.unlock_type = 'free'
    or (c.unlock_type = 'level' and floor(sqrt(p.xp / 50.0)) + 1 >= c.unlock_value::int)
    or (c.unlock_type = 'achievement' and exists (select 1 from user_achievements a where a.user_id = p_user and a.achievement_id = c.unlock_value))
    or exists (select 1 from user_rewards r where r.user_id = p_user and r.cosmetic_id = c.id)))
$$;

create function public.my_cosmetics() returns table(id text, kind text, unlock_type text, unlock_value text, owned boolean)
language sql stable security definer set search_path = public as
$$ select c.id, c.kind, c.unlock_type, c.unlock_value, owns(auth.uid(), c.id) from cosmetics c order by c.kind, c.unlock_type, c.id $$;

create function public.equip(p_kind text, p_id text) returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if p_kind not in ('avatar','frame','background','accessory','title') then raise exception 'bad kind'; end if;
  if p_id is null and p_kind = 'avatar' then raise exception 'avatar required'; end if;
  if p_id is not null and (not exists (select 1 from cosmetics where id = p_id and kind = p_kind) or not owns(uid, p_id)) then
    raise exception 'locked';
  end if;
  execute format('update profiles set %I = $1 where id = $2', p_kind) using p_id, uid;
end $$;

create table public.battles (
  id uuid primary key default gen_random_uuid(),
  mode text not null check (mode in ('casual','ranked')),
  status text not null default 'waiting' check (status in ('waiting','active','finished','cancelled')),
  host uuid not null references public.profiles on delete cascade,
  guest uuid references public.profiles on delete cascade,
  invited uuid references public.profiles on delete cascade,
  level text, total int not null default 10, round int not null default 0, round_started_at timestamptz,
  host_score int not null default 0, guest_score int not null default 0,
  host_answered boolean not null default false, guest_answered boolean not null default false,
  winner uuid, host_delta int not null default 0, guest_delta int not null default 0,
  created_at timestamptz not null default now(), host_seen_at timestamptz not null default now(), finished_at timestamptz
);
alter table public.battles enable row level security;

create function public.metric_value(p_user uuid, p_metric text, p_since timestamptz) returns int
language plpgsql stable security definer set search_path = public as $$
declare v int; pr profiles%rowtype;
begin
  select * into pr from profiles where id = p_user;
  v := case p_metric
    when 'reviews' then (select count(*) from review_logs where user_id = p_user and reviewed_at >= p_since)
    when 'practice_correct' then (select count(*) from practice_log where user_id = p_user and correct and at >= p_since)
    when 'battles' then (select count(*) from battles where status = 'finished' and p_user in (host, guest) and finished_at >= p_since)
    when 'battle_wins' then (select count(*) from battles where status = 'finished' and winner = p_user and finished_at >= p_since)
    when 'best_streak' then pr.best_streak
    when 'xp' then pr.xp
    when 'friends' then (select count(*) from friendships where status = 'accepted' and p_user in (requester, addressee))
    when 'mature' then (select count(*) from review_states where user_id = p_user and state = 2 and stability >= 21)
  end;
  return coalesce(v, 0);
end $$;

create function public.get_quests() returns table(id text, period text, metric text, target int, xp int, progress int, claimed boolean)
language sql stable security definer set search_path = public as $$
  select q.id, q.period, q.metric, q.target, q.xp,
    least(q.target, metric_value(auth.uid(), q.metric, day_start(s.d))),
    exists (select 1 from quest_claims c where c.user_id = auth.uid() and c.quest_id = q.id and c.period_start = s.d)
  from quests q cross join lateral (select case when q.period = 'daily' then local_day() else date_trunc('week', local_day()::timestamp)::date end as d) s
  order by q.period, q.id
$$;

create function public.claim_quest(p_id text) returns int language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); q quests%rowtype; d date;
begin
  select * into q from quests where quests.id = p_id;
  if uid is null or not found then raise exception 'unknown quest'; end if;
  d := case when q.period = 'daily' then local_day() else date_trunc('week', local_day()::timestamp)::date end;
  perform 1 from profiles where profiles.id = uid for update;
  if metric_value(uid, q.metric, day_start(d)) < q.target then raise exception 'not complete'; end if;
  insert into quest_claims values (uid, q.id, d);
  perform add_xp(uid, q.xp, 'quest');
  return q.xp;
end $$;

create function public.get_achievements() returns table(id text, metric text, target int, progress int, unlocked boolean)
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'login required'; end if;
  insert into user_achievements(user_id, achievement_id)
    select uid, a.id from achievements a where metric_value(uid, a.metric, '-infinity') >= a.target
    on conflict do nothing;
  return query select a.id, a.metric, a.target, least(a.target, metric_value(uid, a.metric, '-infinity')),
    exists (select 1 from user_achievements u where u.user_id = uid and u.achievement_id = a.id)
    from achievements a order by a.metric, a.target;
end $$;

create function public.get_seasons() returns table(id text, starts_at timestamptz, ends_at timestamptz, my_xp int, claimed boolean)
language sql stable security definer set search_path = public as $$
  select s.id, s.starts_at, s.ends_at,
    (select coalesce(sum(amount),0)::int from xp_events e where e.user_id = auth.uid() and e.created_at >= s.starts_at and e.created_at < s.ends_at),
    exists (select 1 from season_claims c where c.user_id = auth.uid() and c.season_id = s.id)
  from seasons s where s.starts_at <= now() order by s.starts_at desc limit 4
$$;

create function public.claim_season(p_id text) returns text[] language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); s seasons%rowtype; mine int; rnk int; r text[] := '{}';
begin
  select * into s from seasons where seasons.id = p_id and ends_at <= now();
  if uid is null or not found then raise exception 'season not finished'; end if;
  select coalesce(sum(amount),0) into mine from xp_events where user_id = uid and created_at >= s.starts_at and created_at < s.ends_at;
  if mine < 500 then raise exception 'need 500 XP'; end if;
  select 1 + count(*) into rnk from (select user_id from xp_events where created_at >= s.starts_at and created_at < s.ends_at group by user_id having sum(amount) > mine) x;
  insert into season_claims values (uid, p_id);
  r := array['bg_season'];
  if rnk <= 10 then r := r || 'fr_gold'::text; end if;
  if rnk = 1 then r := r || array['fr_champion','tl_champion']; end if;
  insert into user_rewards select uid, unnest(r) on conflict do nothing;
  return r;
end $$;

create function public.leaderboard(p_scope text) returns table(rank bigint, user_id uuid, display_name text, avatar text, frame text, accessory text, title text, score bigint, is_me boolean)
language sql stable security definer set search_path = public as $$
  with since as (select case p_scope
      when 'weekly' then day_start(date_trunc('week', local_day()::timestamp)::date)
      when 'season' then (select starts_at from seasons where now() >= starts_at and now() < ends_at limit 1) end as t),
  scores as (
    select p.id, case
      when p_scope in ('weekly','season') then (select coalesce(sum(amount),0) from xp_events e, since where e.user_id = p.id and e.created_at >= since.t)
      when p_scope = 'rating' then p.rating::bigint else p.xp::bigint end as score
    from profiles p
    where case
      when p_scope = 'friends' then p.id = auth.uid() or exists (select 1 from friendships f where f.status = 'accepted' and auth.uid() in (f.requester,f.addressee) and p.id in (f.requester,f.addressee))
      when p_scope = 'rating' then exists (select 1 from battles b where b.mode = 'ranked' and b.status = 'finished' and p.id in (b.host,b.guest))
      else true end
  )
  select rank() over (order by s.score desc), p.id, p.display_name, p.avatar, p.frame, p.accessory, p.title, s.score, p.id = auth.uid()
  from scores s join profiles p on p.id = s.id where auth.uid() is not null and (s.score > 0 or p_scope = 'friends')
  order by s.score desc limit 50
$$;

create function public.send_friend_request(p_code text) returns text language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); other uuid; f friendships%rowtype;
begin
  select id into other from profiles where friend_code = upper(trim(p_code));
  if uid is null or other is null then return 'not_found'; end if;
  if other = uid then return 'self'; end if;
  select * into f from friendships where least(requester,addressee) = least(uid,other) and greatest(requester,addressee) = greatest(uid,other);
  if found then
    if f.status = 'pending' and f.addressee = uid then update friendships set status = 'accepted' where id = f.id; return 'accepted'; end if;
    return 'exists';
  end if;
  insert into friendships(requester, addressee) values (uid, other);
  return 'sent';
end $$;

create function public.respond_friend(p_id bigint, p_accept boolean) returns void language plpgsql security definer set search_path = public as $$
begin
  if p_accept then update friendships set status = 'accepted' where id = p_id and addressee = auth.uid();
  else delete from friendships where id = p_id and auth.uid() in (requester, addressee); end if;
end $$;

create function public.list_friends() returns table(id bigint, user_id uuid, display_name text, avatar text, frame text, accessory text, title text, xp int, rating int, status text, incoming boolean)
language sql stable security definer set search_path = public as $$
  select f.id, p.id, p.display_name, p.avatar, p.frame, p.accessory, p.title, p.xp, p.rating, f.status, f.addressee = auth.uid()
  from friendships f join profiles p on p.id = case when f.requester = auth.uid() then f.addressee else f.requester end
  where auth.uid() in (f.requester, f.addressee) order by f.status desc, p.display_name
$$;
