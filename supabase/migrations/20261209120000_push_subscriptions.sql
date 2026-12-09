-- Push tokens for every platform: Expo tokens (iOS/Android) and Web Push subscriptions (PWA).
-- Replaces profiles.push_token, which every logged-in user could read.

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('expo', 'web')),
  token text not null unique,     -- Expo push token, or the Web Push endpoint URL
  web_subscription jsonb,         -- full browser PushSubscription (endpoint + keys), kind = 'web' only
  created_at timestamptz not null default now()
);

create index push_subscriptions_user_id_idx on public.push_subscriptions (user_id);

-- RLS on with no policies: clients can't read or write the table directly.
-- They save tokens through register_push_token; the send-push Edge Function reads it with the service role.
alter table public.push_subscriptions enable row level security;

-- Saves this device's token for the signed-in user. If another account used this device before,
-- the token moves to the current user, so they don't receive each other's notifications.
create function public.register_push_token(
  p_kind text,
  p_token text,
  p_web_subscription jsonb default null
)
returns void
language sql
security definer
set search_path = public
as $$
  insert into push_subscriptions (user_id, kind, token, web_subscription)
  values (auth.uid(), p_kind, p_token, p_web_subscription)
  on conflict (token) do update
    set user_id = excluded.user_id,
        kind = excluded.kind,
        web_subscription = excluded.web_subscription;
$$;

revoke execute on function public.register_push_token(text, text, jsonb) from public, anon;
grant execute on function public.register_push_token(text, text, jsonb) to authenticated;
