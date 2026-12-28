alter table trips add column if not exists spending_limit_vnd bigint
  check (spending_limit_vnd between 1 and 999999999999);

create table if not exists member_payouts (
  member_id uuid primary key,
  trip_id uuid not null,
  bank varchar(80) not null,
  account_number varchar(30) not null check (account_number ~ '^[0-9]{4,30}$'),
  holder varchar(100) not null,
  foreign key (member_id,trip_id) references members(id,trip_id) on delete cascade
);
create table if not exists expense_receipts (
  expense_id uuid primary key,
  trip_id uuid not null,
  uploaded_by uuid not null,
  jpeg bytea not null check (octet_length(jpeg) between 1 and 524288),
  foreign key (expense_id,trip_id) references expenses(id,trip_id) on delete cascade,
  foreign key (uploaded_by,trip_id) references members(id,trip_id) on delete cascade
);
create index if not exists receipt_trip on expense_receipts(trip_id);
alter table member_payouts enable row level security;
alter table expense_receipts enable row level security;
revoke all on member_payouts,expense_receipts from public;

