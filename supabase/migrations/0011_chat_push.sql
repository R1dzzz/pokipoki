-- A private message wakes the push function right away. A failed call must never block the message.
create function public.push_chat() returns trigger language plpgsql security definer set search_path = public as $$
begin
  begin
    perform net.http_post(
      url := 'https://ejyqlhzsrchtffgpywkc.supabase.co/functions/v1/push',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-key', (select v from app_secrets where k = 'cron_key')),
      body := jsonb_build_object('message_id', new.id));
  exception when others then null;
  end;
  return new;
end $$;
revoke execute on function public.push_chat() from public, anon, authenticated;
create trigger messages_push after insert on public.messages for each row when (new.recipient is not null) execute function public.push_chat();
