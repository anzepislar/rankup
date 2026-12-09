-- Phase 7: data for the admin dashboard (app/admin.tsx).
--   app_sessions  who is active, for how long, on which platform (written by heartbeat())
--   app_errors    client crashes and failed actions (written by log_error())
--   admins        who may open the dashboard; every admin_* function checks is_admin() first
-- Grades, friend requests, signups and push opt-ins already live in their own tables, so there is no
-- separate events table. Days are UTC days.

-- ── Sessions ─────────────────────────────────────────────────────────────────
create table public.app_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  platform text not null check (platform in ('web', 'pwa', 'ios', 'android')),
  started_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);
create index app_sessions_user_last_seen_idx on public.app_sessions (user_id, last_seen_at desc);
create index app_sessions_started_at_idx on public.app_sessions (started_at);

-- The app calls this every minute while it is open and in the foreground. A gap of 30+ minutes
-- starts a new session. Session length = last_seen_at - started_at.
create function public.heartbeat(p_platform text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_session uuid;
begin
  if v_user is null or p_platform not in ('web', 'pwa', 'ios', 'android') then
    return;
  end if;

  update app_sessions set last_seen_at = now()
   where id = (
     select id from app_sessions
      where user_id = v_user and platform = p_platform and last_seen_at > now() - interval '30 minutes'
      order by last_seen_at desc
      limit 1
   )
  returning id into v_session;

  if v_session is null then
    insert into app_sessions (user_id, platform) values (v_user, p_platform);
  end if;
end;
$$;

-- ── Errors ───────────────────────────────────────────────────────────────────
create table public.app_errors (
  id bigint generated always as identity primary key,
  user_id uuid references auth.users (id) on delete set null,
  message text not null,
  stack text,
  platform text,
  url text,
  created_at timestamptz not null default now()
);
create index app_errors_created_at_idx on public.app_errors (created_at desc);

-- Callable before login too (crashes on the welcome/login screens). Sizes are capped, and at most
-- 500 errors an hour are stored, so a spammer can't fill the database.
create function public.log_error(p_message text, p_stack text default null, p_platform text default null, p_url text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if (select count(*) from app_errors where created_at > now() - interval '1 hour') >= 500 then
    return;
  end if;

  insert into app_errors (user_id, message, stack, platform, url)
  values (auth.uid(), left(coalesce(nullif(trim(p_message), ''), 'Unknown error'), 1000), left(p_stack, 4000),
          left(p_platform, 20), left(p_url, 500));
end;
$$;

-- Keep 90 days of errors.
select cron.schedule('prune-app-errors', '30 3 * * *', $$delete from public.app_errors where created_at < now() - interval '90 days'$$);

-- ── Admins ───────────────────────────────────────────────────────────────────
create table public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade
);
-- Admins are added by hand, outside git (the admin account is a dedicated login, not an app user):
--   insert into public.admins (user_id) select id from auth.users where email = '<admin email>';

create function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from admins where user_id = auth.uid());
$$;

-- No direct client access to any of the three tables (RLS on, no policies, no grants).
alter table public.app_sessions enable row level security;
alter table public.app_errors enable row level security;
alter table public.admins enable row level security;
revoke all on public.app_sessions, public.app_errors, public.admins from anon, authenticated;

-- ── Dashboard queries ────────────────────────────────────────────────────────
-- Everything on the Overview tab in one call. "Active" = opened the app or logged a grade that day
-- (grades give history from before session logging existed).
create function public.admin_stats(p_days int default 30)
returns json
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_days int := least(greatest(coalesce(p_days, 30), 1), 365);
  v_from date := current_date - (v_days - 1);
  v_result json;
begin
  if not is_admin() then
    raise exception 'Not authorized' using errcode = '42501';
  end if;

  with
  members as (select id, created_at from auth.users where id not in (select user_id from admins)), -- admins aren't users
  days as (select generate_series(v_from, current_date, interval '1 day')::date as day),
  activity as (
    select user_id, started_at::date as day from app_sessions
    union all
    select user_id, last_seen_at::date from app_sessions
    union all
    select user_id, created_at::date from grades
  ),
  signups as (select created_at::date as day, count(*) as n from members group by 1),
  range_sessions as (
    select platform, user_id, extract(epoch from last_seen_at - started_at) / 60 as minutes
      from app_sessions where started_at >= v_from
  )
  select json_build_object(
    'days', v_days,
    'total_users', (select count(*) from members),
    'new_users', (select count(*) from members where created_at >= v_from),
    'active_today', (select count(distinct user_id) from activity where day = current_date),
    'wau', (select count(distinct user_id) from activity where day > current_date - 7),
    'mau', (select count(distinct user_id) from activity where day > current_date - 30),
    'growth', (
      select json_agg(json_build_object(
               'day', d.day,
               'new', coalesce(s.n, 0),
               'total', (select count(*) from members u where u.created_at::date <= d.day)
             ) order by d.day)
        from days d left join signups s on s.day = d.day
    ),
    'active', (
      select json_agg(json_build_object('day', d.day, 'users',
               (select count(distinct a.user_id) from activity a where a.day = d.day)) order by d.day)
        from days d
    ),
    'grades_per_day', (
      select json_agg(json_build_object('day', d.day, 'grades',
               (select count(*) from grades g where g.created_at::date = d.day)) order by d.day)
        from days d
    ),
    'sessions', (
      select json_build_object(
        'count', count(*),
        'avg_minutes', round(coalesce(avg(minutes), 0)::numeric, 1),
        'median_minutes', round(coalesce(percentile_cont(0.5) within group (order by minutes), 0)::numeric, 1),
        'per_user_per_day', round(coalesce(count(*)::numeric / nullif(count(distinct user_id), 0) / v_days, 0), 2)
      ) from range_sessions
    ),
    'platforms', (
      select coalesce(json_agg(json_build_object('platform', platform, 'users', users) order by users desc), '[]')
        from (select platform, count(distinct user_id) as users from range_sessions group by platform) p
    ),
    'grades', (
      select json_build_object('count', count(*), 'average', round(coalesce(avg(grade), 0)::numeric, 2))
        from grades where created_at >= v_from
    ),
    'ranks', (
      select json_agg(json_build_object('rank', r.rank, 'users', coalesce(p.n, 0)) order by r.ord)
        from (values ('Sleeper', 1), ('Grinder', 2), ('Scholar', 3), ('Brainiac', 4), ('Nerd', 5), ('Genius', 6), ('Legend', 7))
               as r(rank, ord)
        left join (select rank, count(*) as n from profiles group by rank) p on p.rank = r.rank
    ),
    'push_opt_in', (select count(distinct user_id) from push_subscriptions),
    'friends', (
      select json_build_object(
        'requests', count(*),
        'accepted', count(*) filter (where status = 'accepted'),
        'avg_per_user', round(coalesce(
          (select count(*) * 2 from friends where status = 'accepted')::numeric
            / nullif((select count(*) from profiles), 0), 0), 2)
      ) from friends where created_at >= v_from
    ),
    'top_subjects', (
      select coalesce(json_agg(t order by t.grades desc), '[]')
        from (select min(s.name) as subject, count(*) as grades
                from grades g join subjects s on s.id = g.subject_id
               where g.created_at >= v_from
               group by lower(s.name)
               order by count(*) desc
               limit 8) t
    ),
    -- Share of users who signed up at least N days ago and were active N or more days after signup.
    'retention', (
      select json_agg(json_build_object(
               'day', n,
               'eligible', (select count(*) from members where created_at <= now() - make_interval(days => n)),
               'retained', (select count(*) from members u
                             where u.created_at <= now() - make_interval(days => n)
                               and exists (select 1 from activity a
                                            where a.user_id = u.id and a.day >= (u.created_at + make_interval(days => n))::date))
             ) order by n)
        from unnest(array[1, 7, 30]) as n
    ),
    'errors_24h', (select count(*) from app_errors where created_at > now() - interval '24 hours')
  ) into v_result;

  return v_result;
end;
$$;

-- Users tab: newest first, searchable by email or username.
create function public.admin_users(p_search text default null, p_limit int default 50, p_offset int default 0)
returns table (
  id uuid, email text, username text, created_at timestamptz, last_active timestamptz,
  total_points int, rank text, grades bigint, friends bigint, platforms text[], push boolean
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not is_admin() then
    raise exception 'Not authorized' using errcode = '42501';
  end if;

  return query
  select u.id, u.email::text, p.username, u.created_at,
         greatest((select max(last_seen_at) from app_sessions s where s.user_id = u.id),
                  (select max(g.created_at) from grades g where g.user_id = u.id),
                  u.last_sign_in_at),
         coalesce(p.total_points, 0), coalesce(p.rank, 'Sleeper'),
         (select count(*) from grades g where g.user_id = u.id),
         (select count(*) from friends f where f.status = 'accepted' and u.id in (f.requester_id, f.addressee_id)),
         (select array_agg(distinct s.platform) from app_sessions s where s.user_id = u.id),
         exists (select 1 from push_subscriptions ps where ps.user_id = u.id)
    from auth.users u
    left join profiles p on p.id = u.id
   where u.id not in (select user_id from admins)
     and (p_search is null or p_search = ''
          or u.email ilike '%' || p_search || '%'
          or p.username ilike '%' || p_search || '%')
   order by u.created_at desc
   limit least(greatest(p_limit, 1), 200) offset greatest(p_offset, 0);
end;
$$;

-- Errors tab: the same message grouped (how often, how many users, when last), plus the latest raw reports.
create function public.admin_errors(p_days int default 7)
returns json
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_since timestamptz := now() - make_interval(days => least(greatest(coalesce(p_days, 7), 1), 90));
  v_result json;
begin
  if not is_admin() then
    raise exception 'Not authorized' using errcode = '42501';
  end if;

  select json_build_object(
    'groups', (
      select coalesce(json_agg(g order by g.last_seen desc), '[]') from (
        select e.message, count(*) as count, count(distinct e.user_id) as users,
               max(e.created_at) as last_seen, min(e.created_at) as first_seen,
               array_agg(distinct e.platform) filter (where e.platform is not null) as platforms,
               (array_agg(e.stack order by e.created_at desc) filter (where e.stack is not null))[1] as stack,
               (array_agg(e.url order by e.created_at desc) filter (where e.url is not null))[1] as url
          from app_errors e
         where e.created_at >= v_since
         group by e.message
      ) g
    ),
    'recent', (
      select coalesce(json_agg(r order by r.created_at desc), '[]') from (
        select e.id, e.message, e.platform, e.url, e.created_at, p.username
          from app_errors e left join profiles p on p.id = e.user_id
         where e.created_at >= v_since
         order by e.created_at desc
         limit 50
      ) r
    )
  ) into v_result;

  return v_result;
end;
$$;

-- ── Who may call what ────────────────────────────────────────────────────────
revoke all on function public.heartbeat(text), public.log_error(text, text, text, text), public.is_admin(),
  public.admin_stats(int), public.admin_users(text, int, int), public.admin_errors(int)
  from public, anon, authenticated;
grant execute on function public.heartbeat(text), public.is_admin(), public.admin_stats(int),
  public.admin_users(text, int, int), public.admin_errors(int) to authenticated;
grant execute on function public.log_error(text, text, text, text) to anon, authenticated;
