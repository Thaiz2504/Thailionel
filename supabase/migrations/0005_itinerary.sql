create table if not exists trip_activities (
  trip_id uuid not null references trips(id) on delete cascade,
  id uuid not null default gen_random_uuid(),
  day date not null,
  starts_at varchar(5) not null check (starts_at ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  title varchar(100) not null,
  place varchar(180) not null,
  version integer not null default 1,
  primary key (trip_id, id)
);
alter table trip_activities enable row level security;
revoke all on trip_activities from public;

