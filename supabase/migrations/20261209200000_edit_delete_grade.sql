-- Edit and delete grades. Clients still can't write grades/feed/profiles directly; these functions do it
-- and keep points, rank and the friends' feed in sync.

-- Link each feed row to its grade so editing/deleting a grade updates/removes its feed row.
alter table public.feed add column grade_id uuid references public.grades(id) on delete cascade;

-- add_grade() writes the grade and feed row in one transaction, so both share the same now().
update public.feed f set grade_id = g.id
  from public.grades g
  where f.grade_id is null and g.user_id = f.user_id and g.created_at = f.created_at and g.grade = f.grade;

create index feed_grade_id_idx on public.feed (grade_id);

-- Same as before, plus the feed row's grade_id.
create or replace function public.add_grade(p_subject text, p_grade int, p_note text default null)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_subject_name text := trim(p_subject);
  v_subject_id uuid;
  v_grade_id uuid;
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

  select id into v_subject_id
    from subjects where user_id = v_user and lower(name) = lower(v_subject_name);
  if v_subject_id is null then
    insert into subjects (user_id, name) values (v_user, v_subject_name) returning id into v_subject_id;
  end if;

  insert into grades (user_id, subject_id, grade, points_earned, note)
    values (v_user, v_subject_id, p_grade, v_points, nullif(trim(p_note), ''))
    returning id into v_grade_id;

  insert into feed (user_id, subject, grade, points, grade_id)
    values (v_user, (select name from subjects where id = v_subject_id), p_grade, v_points, v_grade_id);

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

-- Recompute a user's points and rank from their grades (rank can go down after an edit/delete).
create function public.recompute_points(p_user uuid)
returns void
language sql
security definer
set search_path = public
as $$
  update profiles p
    set total_points = t.total, rank = rank_for_points(t.total)
    from (select coalesce(sum(points_earned), 0)::int as total from grades where user_id = p_user) t
    where p.id = p_user;
$$;

revoke all on function public.recompute_points(uuid) from public, anon, authenticated;

create function public.update_grade(p_grade_id uuid, p_grade int, p_note text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_points int;
begin
  if v_user is null then
    raise exception 'Not signed in';
  end if;
  if p_grade not between 1 and 5 then
    raise exception 'Grade must be between 1 and 5';
  end if;

  v_points := (array[1, 3, 6, 10, 15])[p_grade];

  update grades set grade = p_grade, points_earned = v_points, note = nullif(trim(p_note), '')
    where id = p_grade_id and user_id = v_user;
  if not found then
    raise exception 'Grade not found';
  end if;

  update feed set grade = p_grade, points = v_points where grade_id = p_grade_id;
  perform recompute_points(v_user);
end;
$$;

-- Deletes the grade (its feed row goes with it) and the subject too if that was its last grade.
create function public.delete_grade(p_grade_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_subject_id uuid;
begin
  if v_user is null then
    raise exception 'Not signed in';
  end if;

  delete from grades where id = p_grade_id and user_id = v_user returning subject_id into v_subject_id;
  if v_subject_id is null then
    raise exception 'Grade not found';
  end if;

  delete from subjects s where s.id = v_subject_id and not exists (select 1 from grades g where g.subject_id = s.id);
  perform recompute_points(v_user);
end;
$$;

revoke all on function public.update_grade(uuid, int, text), public.delete_grade(uuid) from public, anon;
grant execute on function public.update_grade(uuid, int, text), public.delete_grade(uuid) to authenticated;
