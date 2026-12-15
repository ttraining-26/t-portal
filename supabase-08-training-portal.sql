-- Training Portal data tables. Run after supabase-07-role-levels.sql.
-- The Edge Function is the only data API: RLS is enabled with no client policies,
-- and table privileges are limited to service_role.
begin;

create table if not exists public.users (
  id text primary key,
  email text not null,
  name text not null default '',
  role text not null default 'trainer',
  site text not null default '',
  scope text not null default '',
  manager_email text,
  status text not null default 'Active',
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.users
  add column if not exists email text,
  add column if not exists name text not null default '',
  add column if not exists role text not null default 'trainer',
  add column if not exists site text not null default '',
  add column if not exists scope text not null default '',
  add column if not exists manager_email text,
  add column if not exists status text not null default 'Active',
  add column if not exists data jsonb not null default '{}'::jsonb,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();

do $$
begin
  if exists (
    select lower(btrim(email))
    from public.users
    where email is not null and btrim(email) <> ''
    group by lower(btrim(email))
    having count(*) > 1
  ) then
    raise exception 'Portal users contain duplicate e-mail addresses (case-insensitive). Resolve duplicates before applying this migration.';
  end if;
end
$$;

update public.users
set email = lower(btrim(email))
where email is not null and email <> lower(btrim(email));

create unique index if not exists portal_users_email_lower_uidx
  on public.users (lower(email)) where email is not null;
create index if not exists portal_users_role_site_idx
  on public.users (role, site);
create index if not exists portal_users_manager_email_idx
  on public.users (manager_email);

create table if not exists public.roster (
  id text primary key,
  trainer_email text,
  trainer_name text not null default '',
  site text not null default '',
  lob text not null default '',
  manager_email text,
  status text not null default 'Active',
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.roster
  add column if not exists trainer_email text,
  add column if not exists trainer_name text not null default '',
  add column if not exists site text not null default '',
  add column if not exists lob text not null default '',
  add column if not exists manager_email text,
  add column if not exists status text not null default 'Active',
  add column if not exists data jsonb not null default '{}'::jsonb,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();

create index if not exists portal_roster_trainer_email_idx
  on public.roster (lower(trainer_email));
create index if not exists portal_roster_site_lob_idx
  on public.roster (site, lob);
create index if not exists portal_roster_manager_email_idx
  on public.roster (manager_email);

create table if not exists public.roster_requests (
  id text primary key,
  action text not null,
  status text not null default 'Pending',
  requested_by text not null,
  site text not null default '',
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.roster_requests
  add column if not exists action text,
  add column if not exists status text not null default 'Pending',
  add column if not exists requested_by text,
  add column if not exists site text not null default '',
  add column if not exists data jsonb not null default '{}'::jsonb,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();

create index if not exists portal_roster_requests_status_created_idx
  on public.roster_requests (status, created_at desc);
create index if not exists portal_roster_requests_site_created_idx
  on public.roster_requests (site, created_at desc);
create index if not exists portal_roster_requests_requested_by_idx
  on public.roster_requests (requested_by);

create table if not exists public.submissions (
  id text primary key,
  timestamp timestamptz not null default now(),
  assessor_email text,
  trainer_email text,
  trainer_name text not null default '',
  site text not null default '',
  lob text not null default '',
  scope text not null default '',
  assessment_type text not null default '',
  training_stage text not null default '',
  status text not null default 'Submitted',
  score numeric,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.submissions
  add column if not exists timestamp timestamptz not null default now(),
  add column if not exists assessor_email text,
  add column if not exists trainer_email text,
  add column if not exists trainer_name text not null default '',
  add column if not exists site text not null default '',
  add column if not exists lob text not null default '',
  add column if not exists scope text not null default '',
  add column if not exists assessment_type text not null default '',
  add column if not exists training_stage text not null default '',
  add column if not exists status text not null default 'Submitted',
  add column if not exists score numeric,
  add column if not exists data jsonb not null default '{}'::jsonb,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();

create index if not exists portal_submissions_timestamp_idx
  on public.submissions (timestamp desc);
create index if not exists portal_submissions_site_lob_idx
  on public.submissions (site, lob);
create index if not exists portal_submissions_assessor_email_idx
  on public.submissions (lower(assessor_email));
create index if not exists portal_submissions_trainer_email_idx
  on public.submissions (lower(trainer_email));
create index if not exists portal_submissions_type_status_idx
  on public.submissions (assessment_type, status);

create table if not exists public.hub_submissions (
  id text primary key,
  collection text not null,
  site text,
  lob text,
  status text not null default 'Submitted',
  created_by text,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.hub_submissions
  add column if not exists collection text,
  add column if not exists site text,
  add column if not exists lob text,
  add column if not exists status text not null default 'Submitted',
  add column if not exists created_by text,
  add column if not exists data jsonb not null default '{}'::jsonb,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();

create index if not exists portal_hub_collection_created_idx
  on public.hub_submissions (collection, created_at desc);
create index if not exists portal_hub_site_lob_idx
  on public.hub_submissions (site, lob);
create index if not exists portal_hub_created_by_idx
  on public.hub_submissions (created_by);

create table if not exists public.app_config (
  id text primary key,
  data jsonb not null default '{}'::jsonb,
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.app_config
  add column if not exists data jsonb not null default '{}'::jsonb,
  add column if not exists version integer not null default 1,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();

create index if not exists portal_app_config_updated_idx
  on public.app_config (updated_at desc);

do $$
declare
  table_name text;
begin
  foreach table_name in array array[
    'users', 'roster', 'roster_requests', 'submissions', 'hub_submissions', 'app_config'
  ] loop
    execute format('alter table public.%I enable row level security', table_name);
    execute format('revoke all on table public.%I from public, anon, authenticated', table_name);
    execute format('grant select, insert, update, delete on table public.%I to service_role', table_name);
  end loop;
end
$$;

commit;
