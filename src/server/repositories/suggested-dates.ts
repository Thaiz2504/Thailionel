// Each member has one record per date. Subtracting its ordinal groups consecutive
// dates, so an absence in the middle cannot count as a full trip.
export const suggestedDatesSql = `
  with streaks as (
    select a.member_id, a.day,
           a.day - (row_number() over (partition by a.member_id order by a.day))::int as streak
      from availability a join members m on m.id = a.member_id
     where m.trip_id = $1 and m.removed_at is null and m.anonymized_at is null
       and a.day between greatest($2::date, ($4::timestamptz at time zone 'Asia/Ho_Chi_Minh')::date) and $3::date
  ), lengths as (
    select day, least(7, 1 + (max(day) over (partition by member_id, streak) - day)) as days
      from streaks
  ), ranked as (
    select day, duration, count(*)::int as count,
           row_number() over (partition by duration order by count(*) desc, day) as rank
      from lengths cross join lateral generate_series(1, days) as spans(duration)
     group by duration, day
  )
  select day::text as start, (day + (duration - 1))::text as "end", duration, count
    from ranked where rank <= 3 order by duration, rank
`;
