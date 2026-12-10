-- VoidHop private leaderboard moderation and richer run-review facts.
-- Apply after 202611230001_voidhop_leaderboards.sql and the existing security migrations.

begin;

alter table public.player_validated_runs
  add column if not exists validation_facts jsonb not null default '{}'::jsonb;

alter table public.leaderboard_entries
  add column if not exists reviewer_username text references public.player_data(username) on update cascade on delete set null;

create table if not exists public.voidhop_admin_roles (
  username text primary key references public.player_data(username) on update cascade on delete cascade,
  role text not null check (role in ('owner', 'admin')),
  created_by text references public.player_data(username) on update cascade on delete set null,
  created_at timestamptz not null default now()
);

-- There can only be one owner. Normal admins can never promote themselves or others.
create unique index if not exists voidhop_single_owner_uidx
  on public.voidhop_admin_roles(role) where role = 'owner';
create index if not exists voidhop_admin_roles_role_idx
  on public.voidhop_admin_roles(role, created_at);

create table if not exists public.voidhop_admin_audit_log (
  audit_id bigint generated always as identity primary key,
  actor_username text not null,
  action text not null check (action in ('grant_admin', 'revoke_admin', 'approve_run', 'reject_run')),
  target_username text,
  run_id uuid,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists voidhop_admin_audit_actor_idx
  on public.voidhop_admin_audit_log(actor_username, created_at desc);
create index if not exists voidhop_admin_audit_target_idx
  on public.voidhop_admin_audit_log(target_username, created_at desc);

alter table public.voidhop_admin_roles enable row level security;
alter table public.voidhop_admin_audit_log enable row level security;

revoke all on table public.voidhop_admin_roles from public, anon, authenticated;
revoke all on table public.voidhop_admin_audit_log from public, anon, authenticated;
grant all on table public.voidhop_admin_roles to service_role;
grant all on table public.voidhop_admin_audit_log to service_role;
grant all on table public.player_validated_runs to service_role;
grant all on table public.leaderboard_entries to service_role;

comment on table public.voidhop_admin_roles is
  'Private VoidHop moderation roles. Only service-role Edge Functions may read or mutate this table.';
comment on table public.voidhop_admin_audit_log is
  'Append-only application audit trail for privileged leaderboard and role-management actions.';
comment on column public.player_validated_runs.validation_facts is
  'Server-derived, allowlisted run calculations and checks captured during reward validation.';

commit;

-- After this migration, bootstrap the one owner in SQL Editor. Replace the username:
-- insert into public.voidhop_admin_roles(username, role, created_by)
-- select username, 'owner', username
-- from public.player_data
-- where lower(username) = lower('YOUR_USERNAME')
-- on conflict (username) do update set role = 'owner';
