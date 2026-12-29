-- PokiPoki: tables and Row Level Security
create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  display_name text not null check (char_length(display_name) between 2 and 24),
  friend_code text not null unique,
  role text not null default 'user' check (role in ('user','admin')),
  xp int not null default 0, rating int not null default 1000,
  streak int not null default 0, best_streak int not null default 0, last_active date,
  avatar text not null default 'av_kitsune', frame text, background text, accessory text, title text,
  created_at timestamptz not null default now()
);

create function public.handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
declare n text := left(trim(coalesce(new.raw_user_meta_data->>'display_name', split_part(new.email,'@',1), '')), 24);
begin
  if char_length(n) < 2 then n := 'Murid'; end if;
  insert into profiles(id, display_name, friend_code)
  values (new.id, n, upper(substr(replace(gen_random_uuid()::text,'-',''),1,8)));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

create function public.is_admin() returns boolean language sql stable security definer set search_path = public as
$$ select exists(select 1 from profiles where id = auth.uid() and role = 'admin') $$;

create table public.cards (
  id bigint generated always as identity primary key,
  owner_id uuid references public.profiles on delete cascade,
  written text not null check (char_length(written) between 1 and 200),
  reading text not null default '' check (char_length(reading) <= 200),
  meaning text not null check (char_length(meaning) between 1 and 500),
  alt text[] not null default '{}',
  category text not null default 'kosakata' check (category in ('kosakata','verb','adj_i','adj_na','kanji','safety','expression')),
  tags text[] not null default '{}',
  level text check (level in ('N5','N4','N3','N2','N1')),
  level_source text not null default 'suggested' check (level_source in ('file','suggested','admin')),
  origin text not null default 'source' check (origin in ('source','ai_suggestion','user')),
  flag text, fix jsonb, dup text,
  sources text[] not null default '{}',
  extra jsonb, example_jp text, example_id text,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  is_guest boolean not null default false,
  seed_key text unique,
  created_at timestamptz not null default now(),
  reviewed_by uuid, reviewed_at timestamptz
);
create index on public.cards (owner_id, status, level, category);

create function public.guard_card() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and (new.owner_id is not null or not is_admin()) then
    if new.owner_id is distinct from auth.uid() then raise exception 'forbidden'; end if;
    new.status := 'approved'; new.is_guest := false; new.origin := 'user'; new.flag := null; new.fix := null; new.seed_key := null;
    if tg_op = 'INSERT' and (select count(*) from cards where owner_id = auth.uid()) >= 5000 then
      raise exception 'Batas 5000 kartu pribadi tercapai';
    end if;
  end if;
  if new.is_guest and (new.owner_id is not null or (select count(*) from cards where is_guest and id <> new.id) >= 10) then
    raise exception 'Kartu tamu maksimal 10';
  end if;
  if new.owner_id is null and new.status <> 'pending' and (tg_op = 'INSERT' or new.status is distinct from old.status) then
    new.reviewed_by := auth.uid(); new.reviewed_at := now();
  end if;
  return new;
end $$;
create trigger guard_card before insert or update on public.cards for each row execute function public.guard_card();

create table public.decks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  created_at timestamptz not null default now()
);
create table public.deck_items (
  deck_id uuid references public.decks on delete cascade,
  card_id bigint references public.cards on delete cascade,
  primary key (deck_id, card_id)
);
create table public.review_states (
  user_id uuid references public.profiles on delete cascade,
  card_id bigint references public.cards on delete cascade,
  due timestamptz not null, stability real not null, difficulty real not null,
  elapsed_days int not null default 0, scheduled_days int not null default 0,
  learning_steps int not null default 0, reps int not null default 0, lapses int not null default 0,
  state smallint not null, last_review timestamptz not null,
  primary key (user_id, card_id)
);
create table public.review_logs (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles on delete cascade,
  card_id bigint not null references public.cards on delete cascade,
  rating smallint not null, state_before smallint not null,
  reviewed_at timestamptz not null
);
create index on public.review_logs (user_id, reviewed_at);
create table public.practice_log (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles on delete cascade,
  card_id bigint not null references public.cards on delete cascade,
  mode text not null, correct boolean not null, at timestamptz not null default now()
);
create index on public.practice_log (user_id, at);
create table public.xp_events (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles on delete cascade,
  amount int not null, reason text not null, created_at timestamptz not null default now()
);
create index on public.xp_events (user_id, created_at);
create index on public.xp_events (created_at);

alter table public.profiles enable row level security;
alter table public.cards enable row level security;
alter table public.decks enable row level security;
alter table public.deck_items enable row level security;
alter table public.review_states enable row level security;
alter table public.review_logs enable row level security;
alter table public.practice_log enable row level security;
alter table public.xp_events enable row level security;

-- profiles: read own row; only display_name is directly editable
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (display_name) on public.profiles to authenticated;
create policy own_select on public.profiles for select to authenticated using (id = auth.uid());
create policy own_update on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- cards: guests get only the approved sample (max 10, enforced by guard_card)
create policy guest_read on public.cards for select to anon using (owner_id is null and status = 'approved' and is_guest);
create policy user_read on public.cards for select to authenticated
  using (owner_id = auth.uid() or (owner_id is null and (status = 'approved' or public.is_admin())));
create policy card_insert on public.cards for insert to authenticated
  with check (owner_id = auth.uid() or (owner_id is null and public.is_admin()));
create policy card_update on public.cards for update to authenticated
  using (owner_id = auth.uid() or (owner_id is null and public.is_admin()))
  with check (owner_id = auth.uid() or (owner_id is null and public.is_admin()));
create policy card_delete on public.cards for delete to authenticated
  using (owner_id = auth.uid() or (owner_id is null and public.is_admin()));

create policy own_decks on public.decks for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy own_items on public.deck_items for all to authenticated
  using (exists (select 1 from public.decks d where d.id = deck_id and d.user_id = auth.uid()))
  with check (exists (select 1 from public.decks d where d.id = deck_id and d.user_id = auth.uid())
              and exists (select 1 from public.cards c where c.id = card_id));

-- progress tables are written only by server functions
create policy own_read on public.review_states for select to authenticated using (user_id = auth.uid());
create policy own_read on public.review_logs for select to authenticated using (user_id = auth.uid());
create policy own_read on public.practice_log for select to authenticated using (user_id = auth.uid());
create policy own_read on public.xp_events for select to authenticated using (user_id = auth.uid());

-- private bucket for original source files (admin only)
insert into storage.buckets (id, name, public, file_size_limit) values ('sources','sources',false,10485760) on conflict do nothing;
create policy admin_sources on storage.objects for all to authenticated
  using (bucket_id = 'sources' and public.is_admin()) with check (bucket_id = 'sources' and public.is_admin());
