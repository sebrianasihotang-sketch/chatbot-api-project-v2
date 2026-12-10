create table if not exists public.ruangapi_users (
  id uuid primary key default gen_random_uuid(),
  username text not null unique check (username = lower(username)),
  display_name text not null,
  role text not null check (role in ('mahasiswa', 'guest')),
  password_salt text not null,
  password_hash text not null,
  created_at timestamptz not null default now()
);

alter table public.ruangapi_users enable row level security;
revoke all on table public.ruangapi_users from anon, authenticated;
grant all on table public.ruangapi_users to service_role;
