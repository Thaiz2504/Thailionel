-- Additive: Better Auth tables for Neon. Never alters existing trips, members, money, or Supabase auth.
create table if not exists ck_auth_user (
  id text primary key,
  name text not null,
  email text not null unique,
  "emailVerified" boolean not null default false,
  image text,
  "legacyMetadata" jsonb,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now()
);
create table if not exists ck_auth_session (
  id text primary key,
  "expiresAt" timestamptz not null,
  token text not null unique,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now(),
  "ipAddress" text,
  "userAgent" text,
  "userId" text not null references ck_auth_user(id) on delete cascade
);
create index if not exists ck_auth_session_user on ck_auth_session("userId");
create table if not exists ck_auth_account (
  id text primary key,
  "accountId" text not null,
  "providerId" text not null,
  "userId" text not null references ck_auth_user(id) on delete cascade,
  "accessToken" text,
  "refreshToken" text,
  "idToken" text,
  "accessTokenExpiresAt" timestamptz,
  "refreshTokenExpiresAt" timestamptz,
  scope text,
  password text,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now(),
  unique ("providerId", "accountId")
);
create index if not exists ck_auth_account_user on ck_auth_account("userId");
create table if not exists ck_auth_verification (
  id text primary key,
  identifier text not null,
  value text not null,
  "expiresAt" timestamptz not null,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now()
);
create index if not exists ck_auth_verification_identifier on ck_auth_verification(identifier);

-- Only the server-side database owner accesses credentials. No anonymous Data API access.
alter table ck_auth_user enable row level security;
alter table ck_auth_session enable row level security;
alter table ck_auth_account enable row level security;
alter table ck_auth_verification enable row level security;
revoke all on ck_auth_user, ck_auth_session, ck_auth_account, ck_auth_verification from public;
