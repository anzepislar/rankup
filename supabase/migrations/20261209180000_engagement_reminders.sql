-- Phase 6: the "time to update your grades" reminder moves from a local phone notification to the server,
-- so installed web apps get it too. A daily pg_cron job asks the send-push Edge Function to send it.
--
-- The job authenticates with a shared secret kept in Vault (name 'reminder_cron_secret') and in the
-- function's CRON_SECRET. It is set outside git with `supabase db query --remote` / `secrets set`.

alter table public.profiles add column if not exists last_reminded_at timestamptz;

-- Picks users who are due a reminder and marks them reminded in the same statement, so running it
-- twice (or concurrently) can't remind anyone twice. Due = notifications on, at least one device,
-- account older than p_days, no grade in p_days, and not reminded in the last p_days.
create function public.claim_reminder_recipients(p_days int default 3)
returns setof uuid
language sql
security definer
set search_path = public
as $$
  update profiles p
     set last_reminded_at = now()
   where p.notifications_enabled
     and p.created_at < now() - make_interval(days => p_days)
     -- an hour of slack so the daily job doesn't skip a day when it runs a few seconds early
     and (p.last_reminded_at is null or p.last_reminded_at < now() - make_interval(days => p_days) + interval '1 hour')
     and exists (select 1 from push_subscriptions s where s.user_id = p.id)
     and not exists (
       select 1 from grades g where g.user_id = p.id and g.created_at > now() - make_interval(days => p_days)
     )
  returning p.id;
$$;

revoke all on function public.claim_reminder_recipients(int) from public, anon, authenticated;
grant execute on function public.claim_reminder_recipients(int) to service_role;

create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron;

-- Daily at 17:00 UTC (18:00 in Central Europe in winter, 19:00 in summer).
select cron.schedule(
  'engagement-reminders',
  '0 17 * * *',
  $job$
  select net.http_post(
    url := 'https://ilaygcrrvjlhqaugkwrf.supabase.co/functions/v1/send-push',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'reminder_cron_secret')
    ),
    body := '{"type":"reminders"}'::jsonb
  );
  $job$
);
