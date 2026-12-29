-- Real-time battles: the server picks questions, keeps answers secret, times rounds and scores
create table public.battle_questions (
  battle_id uuid references public.battles on delete cascade, idx int,
  prompt text not null, reading text not null, choices text[] not null, answer int not null,
  primary key (battle_id, idx)
);
create table public.battle_answers (
  battle_id uuid references public.battles on delete cascade, idx int,
  user_id uuid references public.profiles on delete cascade,
  choice int not null, correct boolean not null, points int not null,
  primary key (battle_id, idx, user_id)
);
alter table public.battle_questions enable row level security; -- no policies: server only
alter table public.battle_answers enable row level security;   -- no policies: server only
create policy participant_read on public.battles for select to authenticated using (auth.uid() in (host, guest, invited));
alter publication supabase_realtime add table public.battles;

create function public.make_questions(p_battle uuid, p_level text) returns void language plpgsql security definer set search_path = public as $$
declare c record; d text[]; pos int; i int := 0;
begin
  for c in select * from (
      select distinct on (lower(meaning)) written, reading, meaning from cards
      where owner_id is null and status = 'approved' and flag is null and (p_level is null or level = p_level)
      order by lower(meaning), random()) u order by random() limit 10
  loop
    select array_agg(m) into d from (
      select meaning m from cards
      where owner_id is null and status = 'approved' and flag is null and (p_level is null or level = p_level)
        and lower(meaning) <> lower(c.meaning) and written <> c.written
      group by meaning order by random() limit 3) x;
    if coalesce(array_length(d,1),0) < 3 then raise exception 'not_enough_cards'; end if;
    pos := floor(random()*4)::int;
    insert into battle_questions values (p_battle, i, c.written, c.reading, d[1:pos] || c.meaning || d[pos+1:3], pos);
    i := i + 1;
  end loop;
  if i < 4 then raise exception 'not_enough_cards'; end if;
  update battles set total = i where id = p_battle;
end $$;

create function public.finish_battle(p_id uuid, p_forfeit uuid default null) returns void language plpgsql security definer set search_path = public as $$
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
       and xp_today(u,'battle') < 300 then
      perform add_xp(u, case when w = u then 40 when w is null then 25 else 15 end, 'battle');
    end if;
  end loop;
end $$;

create function public.advance_battle(p_id uuid) returns void language plpgsql security definer set search_path = public as $$
declare b battles%rowtype;
begin
  select * into b from battles where id = p_id for update;
  if b.status <> 'active' then return; end if;
  if b.round + 1 >= b.total then perform finish_battle(p_id);
  else update battles set round = round + 1, round_started_at = now() + interval '2 seconds',
         host_answered = false, guest_answered = false where id = p_id;
  end if;
end $$;

create function public.start_battle(p_id uuid, p_guest uuid) returns void language sql security definer set search_path = public as
$$ update battles set guest = p_guest, status = 'active', round = 0, round_started_at = now() + interval '3 seconds' where id = p_id $$;

create function public.find_match(p_mode text, p_level text default null) returns uuid language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); v uuid; my int;
begin
  if uid is null then raise exception 'login required'; end if;
  if p_mode not in ('casual','ranked') then raise exception 'bad mode'; end if;
  perform pg_advisory_xact_lock(hashtext('pokipoki_match'));
  select id into v from battles where status = 'active' and uid in (host,guest) and round_started_at > now() - interval '40 seconds' limit 1;
  if v is not null then return v; end if;
  update battles set status = 'cancelled' where status = 'waiting' and host = uid;
  select rating into my from profiles where id = uid;
  select b.id into v from battles b join profiles p on p.id = b.host
    where b.status = 'waiting' and b.mode = p_mode and b.invited is null and b.host <> uid
      and b.level is not distinct from p_level and b.host_seen_at > now() - interval '12 seconds'
    order by abs(p.rating - my) limit 1;
  if v is not null then perform start_battle(v, uid); return v; end if;
  insert into battles(mode, host, level) values (p_mode, uid, p_level) returning id into v;
  perform make_questions(v, p_level);
  return v;
end $$;

create function public.invite_friend(p_friend uuid, p_level text default null) returns uuid language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); v uuid;
begin
  if not exists (select 1 from friendships where status = 'accepted' and uid in (requester,addressee) and p_friend in (requester,addressee) and p_friend <> uid) then
    raise exception 'not friends';
  end if;
  update battles set status = 'cancelled' where status = 'waiting' and host = uid;
  insert into battles(mode, host, invited, level) values ('casual', uid, p_friend, p_level) returning id into v;
  perform make_questions(v, p_level);
  return v;
end $$;

create function public.accept_invite(p_id uuid) returns void language plpgsql security definer set search_path = public as $$
declare b battles%rowtype;
begin
  select * into b from battles where id = p_id for update;
  if b.invited is distinct from auth.uid() or b.status <> 'waiting' or b.host_seen_at < now() - interval '15 seconds' then
    raise exception 'invite_expired';
  end if;
  perform start_battle(p_id, auth.uid());
end $$;

create function public.leave_battle(p_id uuid) returns void language plpgsql security definer set search_path = public as $$
declare b battles%rowtype; uid uuid := auth.uid();
begin
  select * into b from battles where id = p_id for update;
  if uid is null or not coalesce(uid = b.host or uid = b.guest or uid = b.invited, false) then return; end if;
  if b.status = 'waiting' then update battles set status = 'cancelled' where id = p_id;
  elsif b.status = 'active' and uid in (b.host, b.guest) then perform finish_battle(p_id, uid); end if;
end $$;

create function public.submit_answer(p_id uuid, p_round int, p_choice int) returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); b battles%rowtype; q battle_questions%rowtype; el numeric; ok boolean; pts int; n int;
begin
  select * into b from battles where id = p_id for update;
  if uid is null or not coalesce(uid = b.host or uid = b.guest, false) then raise exception 'not a player'; end if;
  if b.status <> 'active' or b.round <> p_round or p_choice not between 0 and 3 then return; end if;
  el := extract(epoch from clock_timestamp() - b.round_started_at);
  if el < -0.3 or el > 13 then return; end if;
  select * into q from battle_questions where battle_id = p_id and idx = p_round;
  ok := q.answer = p_choice;
  pts := case when ok then 100 + greatest(0, round(50 * (1 - greatest(el,0) / 12)))::int else 0 end;
  insert into battle_answers values (p_id, p_round, uid, p_choice, ok, pts) on conflict do nothing;
  get diagnostics n = row_count;
  if n = 0 then return; end if;
  update battles set
    host_score = host_score + case when uid = b.host then pts else 0 end,
    guest_score = guest_score + case when uid = b.guest then pts else 0 end,
    host_answered = host_answered or uid = b.host,
    guest_answered = guest_answered or uid = b.guest
  where id = p_id returning * into b;
  if b.host_answered and b.guest_answered then perform advance_battle(p_id); end if;
end $$;

create function public.battle_state(p_id uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); b battles%rowtype; prev int;
begin
  select * into b from battles where id = p_id for update;
  if uid is null or not coalesce(uid = b.host or uid = b.guest or uid = b.invited, false) then raise exception 'not a player'; end if;
  if b.status = 'waiting' and uid = b.host then update battles set host_seen_at = now() where id = p_id; end if;
  if b.status = 'active' and now() > b.round_started_at + interval '13 seconds' then
    perform advance_battle(p_id);
    select * into b from battles where id = p_id;
  end if;
  prev := case when b.status = 'finished' then b.round else b.round - 1 end;
  return jsonb_build_object(
    'id', b.id, 'mode', b.mode, 'status', b.status, 'round', b.round, 'total', b.total,
    'round_started_at', b.round_started_at, 'server_now', clock_timestamp(),
    'me', case when uid = b.host then 'host' else 'guest' end,
    'winner', b.winner, 'host_score', b.host_score, 'guest_score', b.guest_score,
    'delta', case when uid = b.host then b.host_delta else b.guest_delta end,
    'host', (select jsonb_build_object('id',id,'name',display_name,'avatar',avatar,'frame',frame,'accessory',accessory,'rating',rating) from profiles where id = b.host),
    'guest', (select jsonb_build_object('id',id,'name',display_name,'avatar',avatar,'frame',frame,'accessory',accessory,'rating',rating) from profiles where id = b.guest),
    'question', case when b.status = 'active' then
       (select jsonb_build_object('prompt',prompt,'reading',reading,'choices',choices) from battle_questions where battle_id = p_id and idx = b.round) end,
    'my_choice', (select choice from battle_answers where battle_id = p_id and idx = b.round and user_id = uid and b.status = 'active'),
    'last', (select jsonb_build_object('prompt',q.prompt,'answer',q.choices[q.answer+1],
        'mine', (select correct from battle_answers a where a.battle_id = p_id and a.idx = prev and a.user_id = uid),
        'theirs', (select correct from battle_answers a where a.battle_id = p_id and a.idx = prev and a.user_id <> uid))
      from battle_questions q where q.battle_id = p_id and q.idx = prev and prev >= 0)
  );
end $$;

create function public.my_invites() returns table(id uuid, from_name text, avatar text, level text)
language sql stable security definer set search_path = public as $$
  select b.id, p.display_name, p.avatar, b.level from battles b join profiles p on p.id = b.host
  where b.invited = auth.uid() and b.status = 'waiting' and b.host_seen_at > now() - interval '15 seconds'
$$;

create function public.battle_history() returns table(id uuid, mode text, finished_at timestamptz, my_score int, opp_score int, opp_name text, result text, delta int)
language sql stable security definer set search_path = public as $$
  select b.id, b.mode, b.finished_at,
    case when b.host = auth.uid() then b.host_score else b.guest_score end,
    case when b.host = auth.uid() then b.guest_score else b.host_score end,
    p.display_name,
    case when b.winner = auth.uid() then 'win' when b.winner is null then 'draw' else 'loss' end,
    case when b.host = auth.uid() then b.host_delta else b.guest_delta end
  from battles b join profiles p on p.id = case when b.host = auth.uid() then b.guest else b.host end
  where b.status = 'finished' and auth.uid() in (b.host, b.guest) order by b.finished_at desc limit 30
$$;

-- only the listed functions are callable by signed-in users; guests can call none
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.is_admin(), public.submit_review(bigint,int,jsonb,timestamptz), public.submit_practice(bigint,text,text),
  public.my_cosmetics(), public.equip(text,text), public.get_quests(), public.claim_quest(text), public.get_achievements(),
  public.get_seasons(), public.claim_season(text), public.leaderboard(text), public.send_friend_request(text),
  public.respond_friend(bigint,boolean), public.list_friends(), public.find_match(text,text), public.invite_friend(uuid,text),
  public.accept_invite(uuid), public.leave_battle(uuid), public.submit_answer(uuid,int,int), public.battle_state(uuid),
  public.my_invites(), public.battle_history() to authenticated;

insert into public.quests values
 ('d_review','daily','reviews',20,50), ('d_practice','daily','practice_correct',10,40), ('d_battle','daily','battles',1,40),
 ('w_review','weekly','reviews',150,250), ('w_practice','weekly','practice_correct',80,200), ('w_wins','weekly','battle_wins',5,300);
insert into public.achievements values
 ('first_review','reviews',1), ('reviews_500','reviews',500), ('reviews_5000','reviews',5000),
 ('streak_7','best_streak',7), ('streak_30','best_streak',30), ('streak_100','best_streak',100),
 ('practice_100','practice_correct',100), ('mature_100','mature',100), ('wins_1','battle_wins',1), ('wins_25','battle_wins',25), ('friends_3','friends',3);
insert into public.cosmetics values
 ('av_kitsune','avatar','free',null), ('av_neko','avatar','free',null), ('av_hana','avatar','free',null), ('av_ren','avatar','free',null),
 ('ic_fuji','avatar','free',null), ('ic_onigiri','avatar','free',null), ('av_tanuki','avatar','level','3'), ('ic_torii','avatar','level','5'),
 ('av_yuki','avatar','level','8'), ('av_sora','avatar','level','12'), ('ic_daruma','avatar','achievement','streak_7'), ('av_oni','avatar','achievement','wins_25'),
 ('fr_line','frame','free',null), ('fr_sakura','frame','level','6'), ('fr_wave','frame','achievement','reviews_500'), ('fr_gold','frame','season',null), ('fr_champion','frame','season',null),
 ('bg_grid','background','free',null), ('bg_seigaiha','background','level','4'), ('bg_sunset','background','level','10'), ('bg_stars','background','achievement','streak_30'), ('bg_season','background','season',null),
 ('ac_hachimaki','accessory','level','2'), ('ac_glasses','accessory','achievement','practice_100'), ('ac_flower','accessory','level','7'), ('ac_crown','accessory','achievement','mature_100'),
 ('tl_newbie','title','free',null), ('tl_diligent','title','achievement','streak_7'), ('tl_scholar','title','achievement','reviews_500'),
 ('tl_master','title','achievement','reviews_5000'), ('tl_duelist','title','achievement','wins_1'), ('tl_friend','title','achievement','friends_3'),
 ('tl_iron','title','achievement','streak_100'), ('tl_champion','title','season',null);
insert into public.seasons
  select to_char(d,'YYYY') || '-Q' || to_char(d,'Q'), d::timestamp at time zone 'Asia/Jakarta', (d + interval '3 months')::timestamp at time zone 'Asia/Jakarta'
  from generate_series(date '2026-10-01', date '2030-10-01', interval '3 months') d;
