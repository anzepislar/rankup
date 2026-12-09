-- Phase 2: make the database safe for a public web app (the anon key is in the page source).
--   * anonymous visitors get nothing
--   * friend requests can't be forged or rewritten
--   * points, rank, grades and feed rows are written only by add_grade()
--   * profiles are created by a trigger, not by the client

-- The app already reads/writes this column (settings toggle, send-push), but it never existed.
alter table public.profiles add column if not exists notifications_enabled boolean not null default true;

-- ── Anonymous visitors: no table access at all ───────────────────────────────
revoke all on public.profiles, public.subjects, public.grades, public.feed, public.friends, public.push_subscriptions
  from anon;

-- ── friends ──────────────────────────────────────────────────────────────────
-- Before: a requester could insert status='accepted' directly, and the addressee could rewrite
-- requester_id/addressee_id. Either way you could make yourself anyone's "friend" and read their grades.
drop policy "Users can send friend requests" on public.friends;
create policy "Users can send friend requests" on public.friends for insert to authenticated
  with check (auth.uid() = requester_id and requester_id <> addressee_id and status = 'pending');

drop policy "Users can respond to their own friend requests" on public.friends;
create policy "Users can respond to their own friend requests" on public.friends for update to authenticated
  using (auth.uid() = addressee_id)
  with check (auth.uid() = addressee_id and status in ('accepted', 'declined'));

revoke update on public.friends from authenticated;
grant update (status) on public.friends to authenticated;

-- ── profiles ─────────────────────────────────────────────────────────────────
-- Clients may only edit these columns; total_points and rank change only through add_grade().
revoke insert, update on public.profiles from authenticated;
grant update (username, full_name, avatar_url, is_public, notifications_enabled) on public.profiles to authenticated;
drop policy "Users can insert their own profile" on public.profiles;

-- Usernames are unique ignoring case; '' meant "not chosen yet", NULL says that without colliding.
alter table public.profiles alter column username drop not null;
update public.profiles set username = null where username = '';
alter table public.profiles drop constraint profiles_username_key;
create unique index profiles_username_lower_key on public.profiles (lower(username));

-- Create the empty profile row when someone signs up (email or Google).
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into profiles (id) values (new.id) on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

revoke all on function public.handle_new_user() from public, anon, authenticated;

-- ── Scoring on the server ────────────────────────────────────────────────────
-- Same tiers as constants/ranks.ts (RANKS). Keep the two in sync.
create function public.rank_for_points(p_points int)
returns text
language sql
immutable
as $$
  select case
    when p_points >= 3000 then 'Legend'
    when p_points >= 1200 then 'Genius'
    when p_points >= 600  then 'Nerd'
    when p_points >= 250  then 'Brainiac'
    when p_points >= 100  then 'Scholar'
    when p_points >= 30   then 'Grinder'
    else 'Sleeper'
  end;
$$;

-- Logs a grade for the signed-in user in one transaction: subject (found or created, case-insensitive),
-- grade, feed row, points and rank. Returns what the app needs for the result / rank-up screens.
create function public.add_grade(p_subject text, p_grade int, p_note text default null)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_subject_name text := trim(p_subject);
  v_subject_id uuid;
  v_points int;
  v_previous_total int;
  v_new_total int;
begin
  if v_user is null then
    raise exception 'Not signed in';
  end if;
  if v_subject_name = '' or length(v_subject_name) > 60 then
    raise exception 'Subject must be 1–60 characters';
  end if;
  if p_grade not between 1 and 5 then
    raise exception 'Grade must be between 1 and 5';
  end if;

  v_points := (array[1, 3, 6, 10, 15])[p_grade];

  select id, name into v_subject_id, v_subject_name
    from subjects where user_id = v_user and lower(name) = lower(v_subject_name);
  if v_subject_id is null then
    insert into subjects (user_id, name) values (v_user, v_subject_name) returning id into v_subject_id;
  end if;

  insert into grades (user_id, subject_id, grade, points_earned, note)
    values (v_user, v_subject_id, p_grade, v_points, nullif(trim(p_note), ''));

  insert into feed (user_id, subject, grade, points)
    values (v_user, v_subject_name, p_grade, v_points);

  select total_points into v_previous_total from profiles where id = v_user for update;
  v_new_total := coalesce(v_previous_total, 0) + v_points;
  update profiles set total_points = v_new_total, rank = rank_for_points(v_new_total) where id = v_user;

  return json_build_object(
    'previous_rank', rank_for_points(coalesce(v_previous_total, 0)),
    'new_rank', rank_for_points(v_new_total),
    'points_earned', v_points,
    'total_points', v_new_total,
    'average', (select avg(grade)::float from grades where user_id = v_user)
  );
end;
$$;

revoke all on function public.add_grade(text, int, text) from public, anon;
grant execute on function public.add_grade(text, int, text) to authenticated;

-- Grades, feed rows and subjects are written only through add_grade().
revoke insert, update, delete on public.grades, public.feed, public.subjects from authenticated;
drop policy "Users can insert their own grades" on public.grades;
drop policy "Users can insert their own feed entries" on public.feed;
drop policy "Users can insert their own subjects" on public.subjects;

-- Fix any drift from client-written scores: recompute from the grade values themselves.
update public.grades set points_earned = (array[1, 3, 6, 10, 15])[grade];
update public.feed set points = (array[1, 3, 6, 10, 15])[grade];
update public.profiles p
  set total_points = coalesce(g.total, 0), rank = public.rank_for_points(coalesce(g.total, 0))
  from (select pr.id, sum(gr.points_earned)::int as total
          from public.profiles pr left join public.grades gr on gr.user_id = pr.id
          group by pr.id) g
  where g.id = p.id;
