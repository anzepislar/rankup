-- Feed rows written by the app before add_grade() existed have a created_at a fraction of a second off
-- their grade's, so the exact-time backfill in 20261209200000 skipped them. Link each to the nearest
-- unlinked grade (same user and grade value, within 1 second), each grade at most once.
with candidates as (
  select f.id as feed_id, g.id as grade_id,
         abs(extract(epoch from g.created_at - f.created_at)) as gap
    from public.feed f
    join public.grades g on g.user_id = f.user_id and g.grade = f.grade
   where f.grade_id is null
     and abs(extract(epoch from g.created_at - f.created_at)) < 1
     and not exists (select 1 from public.feed f2 where f2.grade_id = g.id)
),
best_per_feed as (
  select distinct on (feed_id) feed_id, grade_id, gap from candidates order by feed_id, gap
),
best_per_grade as (
  select distinct on (grade_id) feed_id, grade_id from best_per_feed order by grade_id, gap
)
update public.feed f set grade_id = b.grade_id from best_per_grade b where f.id = b.feed_id;
