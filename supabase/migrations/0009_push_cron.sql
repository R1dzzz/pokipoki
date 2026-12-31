-- Every minute, wake the push function when there is mail to announce (or no keys yet).
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.schedule('pokipoki-push', '* * * * *', $$
  select net.http_post(
    url := 'https://ejyqlhzsrchtffgpywkc.supabase.co/functions/v1/push',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-key', (select v from public.app_secrets where k = 'cron_key')),
    body := '{}'::jsonb)
  where not exists (select 1 from public.app_secrets where k = 'vapid_public')
     or exists (select 1 from public.mail where pushed_at is null and not revoked and starts_at <= now() and (expires_at is null or expires_at > now()))
$$);
