-- One owner who can grant and revoke admin access from inside the app.
-- Clients can only update display_name on profiles, so neither column below is self-assignable.
alter table public.profiles add column is_owner boolean not null default false;

create function public.list_admins()
returns table (id uuid, email text, display_name text, is_owner boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  if not exists (select 1 from profiles p where p.id = auth.uid() and p.is_owner) then raise exception 'not_owner'; end if;
  return query select p.id, u.email::text, p.display_name, p.is_owner
    from profiles p join auth.users u on u.id = p.id
    where p.role = 'admin' order by p.is_owner desc, p.display_name;
end $$;

create function public.set_admin(p_email text, p_admin boolean)
returns void language plpgsql security definer set search_path = public as $$
declare target profiles%rowtype;
begin
  if not exists (select 1 from profiles p where p.id = auth.uid() and p.is_owner) then raise exception 'not_owner'; end if;
  select p.* into target from profiles p join auth.users u on u.id = p.id
    where lower(u.email) = lower(trim(p_email));
  if not found then raise exception 'user_not_found'; end if;
  if target.is_owner then raise exception 'owner_locked'; end if;
  update profiles set role = case when p_admin then 'admin' else 'user' end where profiles.id = target.id;
end $$;

revoke execute on function public.list_admins(), public.set_admin(text, boolean) from public, anon, authenticated;
grant execute on function public.list_admins(), public.set_admin(text, boolean) to authenticated;
