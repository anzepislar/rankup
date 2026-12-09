-- Fix: adding a grade for a new subject failed. SELECT INTO with no matching row set the subject
-- name variable to NULL, so the new subject insert hit the NOT NULL constraint.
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

  -- Only v_subject_id is selected into: SELECT INTO sets every target to NULL when no row matches.
  select id into v_subject_id
    from subjects where user_id = v_user and lower(name) = lower(v_subject_name);
  if v_subject_id is null then
    insert into subjects (user_id, name) values (v_user, v_subject_name) returning id into v_subject_id;
  end if;

  insert into grades (user_id, subject_id, grade, points_earned, note)
    values (v_user, v_subject_id, p_grade, v_points, nullif(trim(p_note), ''));

  insert into feed (user_id, subject, grade, points)
    values (v_user, (select name from subjects where id = v_subject_id), p_grade, v_points);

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
