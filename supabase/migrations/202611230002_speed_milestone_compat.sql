-- Keep already-issued, unconsumed run tickets compatible with the old client,
-- which increased speed every 10 tiles. New tickets use the intended 20-tile rule.
-- Apply this migration before publishing the updated browser files.

begin;

alter table public.player_run_tickets
  add column if not exists speed_milestone_tiles integer not null default 20
  check (speed_milestone_tiles in (10, 20));

-- The default applies to tickets issued after this migration. Tickets that were
-- already outstanding at migration time keep the old client's progression rule
-- so queued rewards are not discarded or allowed to block future run syncs.
update public.player_run_tickets
   set speed_milestone_tiles = 10
 where consumed_at is null
   and speed_milestone_tiles = 20;

commit;
