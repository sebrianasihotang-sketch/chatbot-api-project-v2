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

create table if not exists public.ruangapi_chat_messages (
  id uuid primary key default gen_random_uuid(),
  username text not null,
  bot_id text not null,
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_ruangapi_chat_messages_user_bot_created
  on public.ruangapi_chat_messages (username, bot_id, created_at desc);

alter table public.ruangapi_chat_messages enable row level security;
revoke all on table public.ruangapi_chat_messages from anon, authenticated;
grant all on table public.ruangapi_chat_messages to service_role;

create table if not exists public.ruangapi_progress (
  username text not null,
  module_id text not null check (module_id in ('M1', 'M2', 'M3', 'M4', 'M5', 'M6', 'M7', 'P09', 'P10', 'P11', 'P12', 'P13', 'P14', 'P15')),
  completed boolean not null default true,
  updated_at timestamptz not null default now(),
  primary key (username, module_id)
);

alter table public.ruangapi_progress enable row level security;
revoke all on table public.ruangapi_progress from anon, authenticated;
grant all on table public.ruangapi_progress to service_role;
