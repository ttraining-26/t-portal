-- Portal typing sessions use the portal's signed-in identity and are kept separate from trainee results.
-- Run after supabase-08-training-portal.sql.
begin;

create table if not exists public.portal_typing_sessions (
  session_id uuid primary key default gen_random_uuid(),
  portal_user_email text not null,
  portal_user_name text not null,
  portal_user_role text not null,
  portal_user_site text not null default '',
  scenario_id text not null,
  department text not null,
  duration_seconds integer not null check (duration_seconds in (60, 120, 180, 300)),
  started_at timestamptz not null,
  expires_at timestamptz not null,
  completed_turns integer not null default 0 check (completed_turns between 0 and 4),
  status text not null default 'active'
    check (status in ('created', 'active', 'completed', 'expired', 'anomalous', 'abandoned')),
  outcome text,
  anomalous_reason text,
  room_test_date date,
  test_language text,
  rules_snapshot jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists portal_typing_one_open_session_per_user_uidx
  on public.portal_typing_sessions (portal_user_email)
  where status in ('created', 'active');

create table if not exists public.portal_typing_turns (
  session_id uuid not null references public.portal_typing_sessions(session_id) on delete cascade,
  turn_index integer not null check (turn_index between 1 and 4),
  submitted_at timestamptz not null,
  typed_text text not null,
  accuracy numeric not null default 0,
  edit_distance integer not null default 0,
  char_count integer not null default 0,
  elapsed_ms integer not null default 0,
  client_signals jsonb,
  timed_out boolean not null default false,
  primary key (session_id, turn_index)
);

create table if not exists public.portal_typing_results (
  id uuid primary key default gen_random_uuid(),
  portal_user_email text not null,
  portal_user_name text not null,
  portal_user_role text not null,
  portal_user_site text not null default '',
  session_date date not null,
  created_at timestamptz not null default now(),
  department text not null,
  scenario_id text not null,
  accuracy numeric not null default 0,
  score numeric not null default 0,
  typing_errors integer not null default 0,
  duration_seconds integer not null default 0,
  timer_minutes integer not null default 0,
  scenario_session_id uuid not null unique
    references public.portal_typing_sessions(session_id) on delete cascade,
  completed_turns integer not null default 0,
  timed_out_turns integer not null default 0,
  test_language text,
  room_test_date date,
  rules_snapshot jsonb not null default '{}'::jsonb,
  verification_status text not null default 'unknown'
    check (verification_status in ('verified', 'flagged', 'expired', 'anomalous', 'abandoned', 'unknown')),
  anomalous_reason text
);

create index if not exists portal_typing_results_user_created_idx
  on public.portal_typing_results (portal_user_email, created_at desc);
create index if not exists portal_typing_results_site_created_idx
  on public.portal_typing_results (portal_user_site, created_at desc);

alter table public.portal_typing_sessions enable row level security;
alter table public.portal_typing_turns enable row level security;
alter table public.portal_typing_results enable row level security;

revoke all on public.portal_typing_sessions, public.portal_typing_turns, public.portal_typing_results
  from public, anon, authenticated;
grant select, insert, update, delete
  on public.portal_typing_sessions, public.portal_typing_turns, public.portal_typing_results
  to service_role;

commit;
