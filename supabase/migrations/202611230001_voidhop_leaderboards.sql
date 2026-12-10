-- VoidHop leaderboard and private manual-review evidence.
-- Requires the existing 202611220001_voidhop_security.sql migration.

create table if not exists public.player_validated_runs (
  run_id uuid primary key references public.player_run_tickets(run_id) on delete cascade,
  username text not null references public.player_data(username) on update cascade on delete cascade,
  difficulty text not null check (difficulty in ('easy','medium','hard')),
  score integer not null check (score >= 0 and score <= 500000),
  elapsed numeric not null check (elapsed >= 0 and elapsed <= 21600),
  coins_collected numeric not null check (coins_collected >= 0 and coins_collected <= 10000),
  tiles_landed integer not null check (tiles_landed >= 0),
  boosts_used integer not null check (boosts_used >= 0),
  jumps_used integer not null check (jumps_used >= 0),
  powerups_collected integer not null check (powerups_collected >= 0),
  validated_at timestamptz not null default now()
);
create index if not exists player_validated_runs_user_idx on public.player_validated_runs(username, validated_at desc);

create table if not exists public.leaderboard_entries (
  entry_id uuid primary key default gen_random_uuid(),
  run_id uuid not null references public.player_run_tickets(run_id) on delete cascade,
  username text not null references public.player_data(username) on update cascade on delete cascade,
  category text not null check (category in ('easy','medium','hard','coinless_easy')),
  difficulty text not null check (difficulty in ('easy','medium','hard')),
  score integer not null check (score > 0 and score <= 500000),
  submitted_at timestamptz not null default now(),
  review_status text not null default 'pending' check (review_status in ('pending','approved','rejected')),
  reviewed_at timestamptz,
  reviewer_note text,
  unique(run_id, category)
);
create index if not exists leaderboard_public_order_idx on public.leaderboard_entries(category, review_status, score desc, submitted_at asc);
create index if not exists leaderboard_pending_idx on public.leaderboard_entries(review_status, submitted_at desc);

create table if not exists public.leaderboard_evidence (
  run_id uuid primary key references public.player_run_tickets(run_id) on delete cascade,
  username text not null references public.player_data(username) on update cascade on delete cascade,
  evidence jsonb not null,
  consent_version text not null,
  consented_at timestamptz not null,
  submitted_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '90 days')
);
create index if not exists leaderboard_evidence_expiry_idx on public.leaderboard_evidence(expires_at);

alter table public.player_validated_runs enable row level security;
alter table public.leaderboard_entries enable row level security;
alter table public.leaderboard_evidence enable row level security;
revoke all on table public.player_validated_runs from public, anon, authenticated;
revoke all on table public.leaderboard_entries from public, anon, authenticated;
revoke all on table public.leaderboard_evidence from public, anon, authenticated;
grant all on table public.player_validated_runs to service_role;
grant all on table public.leaderboard_entries to service_role;
grant all on table public.leaderboard_evidence to service_role;

create or replace function public.voidhop_purge_expired_leaderboard_evidence()
returns bigint
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare v_deleted bigint;
begin
  delete from public.leaderboard_evidence where expires_at < now();
  get diagnostics v_deleted = row_count;
  return v_deleted;
end;
$$;
revoke all on function public.voidhop_purge_expired_leaderboard_evidence() from public, anon, authenticated;
grant execute on function public.voidhop_purge_expired_leaderboard_evidence() to service_role;
