-- Chat replies, and deleting entries from the sent-mail history.

alter table public.messages add column reply_to bigint references public.messages on delete set null;

-- same name with a default, so app versions without replies keep working
drop function public.send_message(uuid, text);
create function public.send_message(p_to uuid, p_body text, p_reply bigint default null) returns bigint language plpgsql security definer set search_path = public as $$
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
  -- a reply must point at a message in this same room
  if p_reply is not null and not exists (select 1 from messages r where r.id = p_reply and not r.deleted
      and case when p_to is null then r.recipient is null
               else (r.sender = uid and r.recipient = p_to) or (r.sender = p_to and r.recipient = uid) end) then
    raise exception 'bad_reply';
  end if;
  insert into messages(sender, recipient, body, reply_to) values (uid, p_to, b, p_reply) returning id into new_id;
  return new_id;
end $$;

drop function public.chat_fetch(uuid);
create function public.chat_fetch(p_peer uuid default null) returns table(id bigint, sender uuid, display_name text, avatar text, frame text, accessory text, photo text, verified boolean, body text, deleted boolean, created_at timestamptz, mine boolean, reply_to bigint, reply_name text, reply_body text)
language sql stable security definer set search_path = public as $$
  select * from (
    select m.id, m.sender, p.display_name, p.avatar, p.frame, p.accessory, p.photo, p.verified and p.role = 'admin',
      case when m.deleted then '' else m.body end, m.deleted, m.created_at, m.sender = auth.uid(),
      r.id, rp.display_name, case when r.deleted then '' else left(r.body, 120) end
    from messages m join profiles p on p.id = m.sender
    left join messages r on r.id = m.reply_to and not m.deleted
      and not exists (select 1 from blocks b where b.user_id = auth.uid() and b.blocked_id = r.sender)
    left join profiles rp on rp.id = r.sender
    where auth.uid() is not null
      and case when p_peer is null then m.recipient is null
               else (m.sender = auth.uid() and m.recipient = p_peer) or (m.sender = p_peer and m.recipient = auth.uid()) end
      and not exists (select 1 from blocks b where b.user_id = auth.uid() and b.blocked_id = m.sender)
    order by m.id desc limit 60) x order by 1
$$;

-- removes a sent message for everyone; gifts already claimed stay with their owners
create function public.delete_mail(p_id bigint) returns void language plpgsql security definer set search_path = public as $$
begin
  delete from mail where id = p_id and is_admin()
    and (created_by = auth.uid() or exists (select 1 from profiles o where o.id = auth.uid() and o.is_owner));
  if not found then raise exception 'forbidden'; end if;
end $$;

revoke execute on function public.send_message(uuid,text,bigint), public.chat_fetch(uuid), public.delete_mail(bigint) from public, anon, authenticated;
grant execute on function public.send_message(uuid,text,bigint), public.chat_fetch(uuid), public.delete_mail(bigint) to authenticated;
