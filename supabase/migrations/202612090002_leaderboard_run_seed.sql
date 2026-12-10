-- Store the server-validated run seed alongside public leaderboard entries.
alter table public.leaderboard_entries
  add column if not exists seed bigint;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'leaderboard_entries_seed_range_check'
      and conrelid = 'public.leaderboard_entries'::regclass
  ) then
    alter table public.leaderboard_entries
      add constraint leaderboard_entries_seed_range_check
      check (seed is null or (seed >= 1 and seed <= 2147483647));
  end if;
end $$;
