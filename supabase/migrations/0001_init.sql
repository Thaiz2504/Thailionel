-- Chốt Kèo: lược đồ ban đầu (tab 5, "Lược đồ dữ liệu"). Chỉ thêm migration mới, không sửa file này sau khi đã chạy.
create extension if not exists pgcrypto;

create table trips (
  id uuid primary key default gen_random_uuid(),
  organizer_user_id uuid,
  name text not null check (char_length(name) between 1 and 80),
  window_start date not null,
  window_end date not null,
  status text not null default 'COLLECTING'
    check (status in ('COLLECTING','VOTING','FINALIZED','CLOSED','CANCELLED')),
  version int not null default 1,
  invite_version int not null default 1,
  invite_token_hash text not null unique,
  invite_enabled boolean not null default true,
  vote_deadline timestamptz,
  final_option_id uuid,
  confirm_deadline timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (window_end >= window_start and window_end - window_start + 1 <= 90)
);

create table members (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references trips(id) on delete cascade,
  user_id uuid,
  is_organizer boolean not null default false,
  display_name text not null check (char_length(display_name) between 1 and 40),
  name_key text not null,
  budget_vnd bigint check (budget_vnd is null or budget_vnd between 1 and 1000000000),
  availability_updated_at timestamptz,
  participation text not null default 'PENDING' check (participation in ('PENDING','JOINED','WITHDRAWN')),
  consent_at timestamptz,
  recovery_notice_at timestamptz,
  removed_at timestamptz,
  anonymized_at timestamptz,
  anon_no int,
  created_at timestamptz not null default now(),
  unique (id, trip_id)
);
-- BR-02: tên không trùng giữa các thành viên còn hiệu lực
create unique index members_name_live on members (trip_id, name_key) where removed_at is null and anonymized_at is null;
create unique index members_user_live on members (trip_id, user_id) where user_id is not null and removed_at is null and anonymized_at is null;
-- BR-01: mỗi kèo đúng một người tổ chức
create unique index members_one_organizer on members (trip_id) where is_organizer;
create index members_trip on members (trip_id);

create table availability (
  member_id uuid not null references members(id) on delete cascade,
  day date not null,
  primary key (member_id, day)
);

create table member_sessions (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references members(id) on delete cascade,
  token_hash text not null unique,
  expires_at timestamptz not null,
  last_used_at timestamptz not null default now(),
  revoked_at timestamptz
);
create index member_sessions_member on member_sessions (member_id);

create table recovery_links (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references members(id) on delete cascade,
  token_hash text not null unique,
  created_by_member_id uuid not null references members(id),
  expires_at timestamptz not null,
  used_at timestamptz,
  revoked_at timestamptz
);
-- BR-07: một link còn sống mỗi thành viên
create unique index recovery_links_one_live on recovery_links (member_id) where used_at is null and revoked_at is null;

create table poll_options (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references trips(id) on delete cascade,
  position int not null check (position between 1 and 3),
  title text not null check (char_length(title) between 1 and 80),
  destination text not null check (char_length(destination) between 1 and 120),
  start_date date not null,
  end_date date not null,
  est_cost_vnd bigint not null check (est_cost_vnd between 0 and 1000000000),
  note text check (note is null or char_length(note) <= 500),
  unique (trip_id, position),
  check (start_date <= end_date)
);
alter table trips add constraint trips_final_option_fk foreign key (final_option_id) references poll_options(id);
alter table trips add constraint trips_final_option_required
  check (status not in ('FINALIZED','CLOSED') or final_option_id is not null);

create table ballots (
  member_id uuid primary key references members(id) on delete cascade,
  none_of_them boolean not null default false,
  updated_at timestamptz not null default now()
);
create table ballot_choices (
  member_id uuid not null references ballots(member_id) on delete cascade,
  option_id uuid not null references poll_options(id) on delete cascade,
  primary key (member_id, option_id)
);

create table expenses (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references trips(id) on delete cascade,
  payer_member_id uuid not null,
  amount_vnd bigint not null check (amount_vnd between 1 and 1000000000),
  description text not null check (char_length(description) between 1 and 120),
  spent_on date not null,
  created_by_member_id uuid not null,
  version int not null default 1,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, trip_id),
  foreign key (payer_member_id, trip_id) references members(id, trip_id),
  foreign key (created_by_member_id, trip_id) references members(id, trip_id)
);
create table expense_shares (
  expense_id uuid not null references expenses(id) on delete cascade,
  member_id uuid not null references members(id),
  share_vnd bigint not null check (share_vnd >= 0),
  primary key (expense_id, member_id)
);

create table settlements (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references trips(id) on delete cascade,
  from_member_id uuid not null,
  to_member_id uuid not null,
  amount_vnd bigint not null check (amount_vnd > 0),
  status text not null default 'PENDING' check (status in ('PENDING','CONFIRMED','REJECTED','CANCELLED')),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  check (from_member_id <> to_member_id),
  foreign key (from_member_id, trip_id) references members(id, trip_id),
  foreign key (to_member_id, trip_id) references members(id, trip_id)
);

create table audit_logs (
  id bigserial primary key,
  trip_id uuid,
  actor_member_id uuid,
  action text not null,
  entity_type text not null,
  entity_id text,
  request_id text,
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
-- D6 chỉ thêm. Riêng BR-26 được làm sạch cột meta; mọi cột khác bất biến, không xóa.
create function audit_logs_guard() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then raise exception 'audit_logs là chỉ thêm' using errcode = 'P0001'; end if;
  if (new.id, new.trip_id, new.actor_member_id, new.action, new.entity_type, new.entity_id, new.request_id, new.created_at)
     is distinct from
     (old.id, old.trip_id, old.actor_member_id, old.action, old.entity_type, old.entity_id, old.request_id, old.created_at)
  then raise exception 'audit_logs chỉ được sửa cột meta' using errcode = 'P0001'; end if;
  return new;
end $$;
create trigger audit_logs_guard before update or delete on audit_logs for each row execute function audit_logs_guard();

create table idempotency_keys (
  scope text not null,
  key text not null,
  request_hash text not null,
  member_id uuid references members(id) on delete cascade,
  resource_id text,
  status_code int,
  response_body jsonb,
  expires_at timestamptz not null,
  primary key (scope, key)
);

-- BR-26: tài khoản đã yêu cầu xóa thì không tạo kèo mới được
create table account_deletions (
  user_id uuid primary key,
  requested_at timestamptz not null default now()
);

-- NFR-02: RLS bật cho mọi bảng, không tạo policy nào. Server dùng kết nối riêng và tự kiểm tra quyền.
alter table trips enable row level security;
alter table members enable row level security;
alter table availability enable row level security;
alter table member_sessions enable row level security;
alter table recovery_links enable row level security;
alter table poll_options enable row level security;
alter table ballots enable row level security;
alter table ballot_choices enable row level security;
alter table expenses enable row level security;
alter table expense_shares enable row level security;
alter table settlements enable row level security;
alter table audit_logs enable row level security;
alter table idempotency_keys enable row level security;
alter table account_deletions enable row level security;
