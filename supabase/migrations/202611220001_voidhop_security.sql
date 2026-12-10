-- VoidHop security hardening migration.
-- Deploy the six new Edge Functions first, then apply this migration, then publish
-- the matching browser files. Keep the live game unavailable during the switch.
-- The old browser client will lose direct table access after this migration.
-- It assumes public.player_data exists and username is the account key.

begin;

alter table public.player_data
  add column if not exists password_salt text,
  add column if not exists recovery_question text,
  add column if not exists recovery_salt text,
  add column if not exists recovery_hash text,
  add column if not exists recovery_legacy_hash text,
  add column if not exists updated_at timestamptz default now(),
  add column if not exists last_reward_at timestamptz,
  add column if not exists last_run_id text;

-- Legacy backup hashes were previously stored inside save_data and therefore
-- returned to the browser. Move them to a private column before the new API is used.
update public.player_data
   set recovery_question = coalesce(recovery_question, nullif(save_data -> 'accountRecovery' ->> 'question', '')),
       recovery_legacy_hash = coalesce(recovery_legacy_hash, nullif(save_data -> 'accountRecovery' ->> 'answerHash', '')),
       save_data = case when jsonb_typeof(save_data) = 'object'
                        then save_data - 'accountRecovery' else save_data end
 where save_data ? 'accountRecovery';

-- Clamp legacy currency to the maximum supported by the shipped client. This
-- cannot distinguish legitimate historical balance from old client-forged
-- balance below the cap; the audit guide explains that limitation.
update public.player_data
   set save_data = coalesce(save_data, '{}'::jsonb) || jsonb_build_object(
     'coins', case when coalesce(save_data ->> 'coins', '') ~ '^[0-9]+(\.[0-9]+)?$'
                   then least((save_data ->> 'coins')::numeric, 9999999) else 0 end,
     'fragments', case when coalesce(save_data ->> 'fragments', '') ~ '^[0-9]+(\.[0-9]+)?$'
                       then least((save_data ->> 'fragments')::numeric, 9999999) else 0 end
   );

update public.player_data set updated_at = now() where updated_at is null;
alter table public.player_data alter column updated_at set default now();
alter table public.player_data alter column updated_at set not null;

-- Enforce case-insensitive username uniqueness. If this fails, find and resolve
-- duplicate usernames before rerunning the migration:
--   select lower(username), count(*) from public.player_data group by lower(username) having count(*) > 1;
create unique index if not exists player_data_username_exact_uidx
  on public.player_data (username);
create unique index if not exists player_data_username_lower_uidx
  on public.player_data (lower(username));

create table if not exists public.player_sessions (
  token_hash text primary key,
  username text not null references public.player_data(username) on update cascade on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index if not exists player_sessions_username_idx on public.player_sessions(username);
create index if not exists player_sessions_expiry_idx on public.player_sessions(expires_at);

create table if not exists public.security_rate_limits (
  key_hash text primary key,
  window_started_at timestamptz not null,
  hit_count integer not null check (hit_count >= 0)
);

create table if not exists public.player_run_tickets (
  run_id uuid primary key,
  username text not null references public.player_data(username) on update cascade on delete cascade,
  difficulty text not null check (difficulty in ('easy', 'medium', 'hard')),
  started_at timestamptz not null default now(),
  expires_at timestamptz not null,
  consumed_at timestamptz
);
create index if not exists player_run_tickets_user_idx on public.player_run_tickets(username, started_at desc);
create index if not exists player_run_tickets_expiry_idx on public.player_run_tickets(expires_at);

create table if not exists public.player_processed_runs (
  username text not null references public.player_data(username) on update cascade on delete cascade,
  run_id uuid not null,
  processed_at timestamptz not null default now(),
  primary key (username, run_id)
);
create index if not exists player_processed_runs_date_idx on public.player_processed_runs(processed_at);

-- Do not expose player profiles, password hashes, saves, sessions, run tickets,
-- rate-limit keys, or processed-run ledgers through the public REST API.
alter table public.player_data enable row level security;
alter table public.player_sessions enable row level security;
alter table public.security_rate_limits enable row level security;
alter table public.player_run_tickets enable row level security;
alter table public.player_processed_runs enable row level security;

do $$
declare p record;
begin
  for p in
    select schemaname, tablename, policyname
    from pg_policies
    where schemaname = 'public'
      and tablename in ('player_data', 'player_sessions', 'security_rate_limits', 'player_run_tickets', 'player_processed_runs')
  loop
    execute format('drop policy if exists %I on %I.%I', p.policyname, p.schemaname, p.tablename);
  end loop;
end $$;

revoke all on table public.player_data from public, anon, authenticated;
revoke all on table public.player_sessions from public, anon, authenticated;
revoke all on table public.security_rate_limits from public, anon, authenticated;
revoke all on table public.player_run_tickets from public, anon, authenticated;
revoke all on table public.player_processed_runs from public, anon, authenticated;
grant all on table public.player_data to service_role;
grant all on table public.player_sessions to service_role;
grant all on table public.security_rate_limits to service_role;
grant all on table public.player_run_tickets to service_role;
grant all on table public.player_processed_runs to service_role;

create or replace function public.voidhop_consume_rate_limit(
  p_key_hash text,
  p_limit integer,
  p_window_seconds integer
) returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_hits integer;
begin
  if p_key_hash is null or length(p_key_hash) <> 64 or p_limit < 1 or p_window_seconds < 1 then
    return false;
  end if;

  insert into public.security_rate_limits as r (key_hash, window_started_at, hit_count)
  values (p_key_hash, now(), 1)
  on conflict (key_hash) do update
  set
    window_started_at = case
      when r.window_started_at <= now() - make_interval(secs => p_window_seconds) then now()
      else r.window_started_at
    end,
    hit_count = case
      when r.window_started_at <= now() - make_interval(secs => p_window_seconds) then 1
      else r.hit_count + 1
    end
  returning hit_count into v_hits;

  -- Periodically purge stale hashed keys to keep the limiter table bounded.
  if random() < 0.001 then
    delete from public.security_rate_limits
     where window_started_at < now() - interval '2 days';
  end if;

  return v_hits <= p_limit;
end;
$$;

create or replace function public.voidhop_patch_settings(
  p_username text,
  p_patch jsonb
) returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_patch jsonb;
  v_save jsonb;
  v_allowed text[] := array[
    'controls', 'graphics', 'hudLayout', 'camAngle', 'cameraFov', 'cameraHeight',
    'camYFollow', 'lowDetail', 'sfxVolume', 'musicVolume', 'difficulty',
    'equipped', 'equippedSkin', 'hasSeenTutorial', 'saveVersion'
  ];
begin
  if jsonb_typeof(p_patch) is distinct from 'object' then
    raise exception 'settings patch must be a JSON object';
  end if;

  select coalesce(jsonb_object_agg(k, v), '{}'::jsonb)
    into v_patch
  from jsonb_each(p_patch) as e(k, v)
  where k = any(v_allowed);

  update public.player_data
     set save_data = coalesce(save_data, '{}'::jsonb) || coalesce(v_patch, '{}'::jsonb),
         updated_at = now()
   where username = p_username
   returning save_data into v_save;

  if not found then raise exception 'account not found'; end if;
  return v_save;
end;
$$;

create or replace function public.voidhop_purchase_item(
  p_username text,
  p_item_id text,
  p_owned_key text,
  p_currency text,
  p_price numeric
) returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_save jsonb;
  v_owned jsonb;
  v_balance numeric;
  v_new_balance numeric;
  v_coins numeric;
  v_fragments numeric;
begin
  if p_owned_key not in ('ownedBalls', 'ownedTileBundles', 'ownedSongs')
     or p_currency not in ('coins', 'fragments')
     or p_item_id is null or length(p_item_id) < 1 or length(p_item_id) > 80
     or p_price is null or p_price < 0 or p_price > 1000000 then
    return jsonb_build_object('ok', false, 'reason', 'invalid_purchase');
  end if;

  select coalesce(save_data, '{}'::jsonb)
    into v_save
    from public.player_data
   where username = p_username
   for update;
  if not found then return jsonb_build_object('ok', false, 'reason', 'not_found'); end if;

  v_owned := case when jsonb_typeof(v_save -> p_owned_key) = 'array'
                  then v_save -> p_owned_key else '[]'::jsonb end;
  if exists (select 1 from jsonb_array_elements_text(v_owned) as x(value) where x.value = p_item_id) then
    return jsonb_build_object('ok', false, 'reason', 'already_owned');
  end if;

  v_coins := case when coalesce(v_save ->> 'coins', '') ~ '^([0-9]+)(\.[0-9]+)?$'
                  then least((v_save ->> 'coins')::numeric, 9999999) else 0 end;
  v_fragments := case when coalesce(v_save ->> 'fragments', '') ~ '^([0-9]+)(\.[0-9]+)?$'
                      then least((v_save ->> 'fragments')::numeric, 9999999) else 0 end;
  v_save := jsonb_set(v_save, array['coins'], to_jsonb(v_coins), true);
  v_save := jsonb_set(v_save, array['fragments'], to_jsonb(v_fragments), true);
  v_balance := case p_currency when 'coins' then v_coins else v_fragments end;
  if v_balance < p_price then
    return jsonb_build_object('ok', false, 'reason', 'insufficient_funds');
  end if;

  v_new_balance := v_balance - p_price;
  v_save := jsonb_set(v_save, array[p_currency], to_jsonb(v_new_balance), true);
  v_save := jsonb_set(v_save, array[p_owned_key], v_owned || jsonb_build_array(p_item_id), true);

  update public.player_data
     set save_data = v_save,
         updated_at = now()
   where username = p_username;

  return jsonb_build_object(
    'ok', true,
    'itemId', p_item_id,
    'type', case p_owned_key when 'ownedBalls' then 'ball_skin' when 'ownedTileBundles' then 'tile_bundle' else 'menu_song' end,
    'coins', v_save -> 'coins',
    'fragments', v_save -> 'fragments',
    'owned', v_save -> p_owned_key
  );
end;
$$;

create or replace function public.voidhop_commit_rewards(
  p_username text,
  p_expected_updated_at timestamptz,
  p_new_save_data jsonb,
  p_run_ids uuid[]
) returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_updated_at timestamptz;
  v_ticket_count integer;
  v_run_id uuid;
begin
  if p_run_ids is null or cardinality(p_run_ids) < 1 or cardinality(p_run_ids) > 20
     or jsonb_typeof(p_new_save_data) is distinct from 'object' then
    return jsonb_build_object('ok', false, 'reason', 'invalid_request');
  end if;

  -- Locking the account row serializes reward commits, purchases, and settings
  -- merges for a given player. The timestamp check makes stale computations retry.
  select updated_at into v_updated_at
    from public.player_data
   where username = p_username
   for update;
  if not found then return jsonb_build_object('ok', false, 'reason', 'not_found'); end if;
  if v_updated_at is distinct from p_expected_updated_at then
    return jsonb_build_object('ok', false, 'reason', 'conflict');
  end if;

  if exists (
    select 1 from public.player_processed_runs
    where username = p_username and run_id = any(p_run_ids)
  ) then
    return jsonb_build_object('ok', false, 'reason', 'already_processed');
  end if;

  select count(*) into v_ticket_count
    from public.player_run_tickets
   where username = p_username
     and run_id = any(p_run_ids)
     and consumed_at is null
     and expires_at > now();
  if v_ticket_count <> cardinality(p_run_ids) then
    return jsonb_build_object('ok', false, 'reason', 'invalid_ticket');
  end if;

  update public.player_run_tickets
     set consumed_at = now()
   where username = p_username
     and run_id = any(p_run_ids)
     and consumed_at is null
     and expires_at > now();
  get diagnostics v_ticket_count = row_count;
  if v_ticket_count <> cardinality(p_run_ids) then
    raise exception 'run ticket commit race';
  end if;

  update public.player_data
     set save_data = p_new_save_data,
         updated_at = now(),
         last_reward_at = now(),
         last_run_id = p_run_ids[array_length(p_run_ids, 1)]::text
   where username = p_username;

  foreach v_run_id in array p_run_ids loop
    insert into public.player_processed_runs(username, run_id) values (p_username, v_run_id);
  end loop;

  delete from public.player_processed_runs
   where username = p_username and processed_at < now() - interval '180 days';
  delete from public.player_run_tickets
   where username = p_username and expires_at < now() - interval '7 days';

  return jsonb_build_object('ok', true);
end;
$$;

-- SECURITY DEFINER functions are not public RPCs. Only service_role may call them.
revoke all on function public.voidhop_consume_rate_limit(text, integer, integer) from public, anon, authenticated;
revoke all on function public.voidhop_patch_settings(text, jsonb) from public, anon, authenticated;
revoke all on function public.voidhop_purchase_item(text, text, text, text, numeric) from public, anon, authenticated;
revoke all on function public.voidhop_commit_rewards(text, timestamptz, jsonb, uuid[]) from public, anon, authenticated;
grant execute on function public.voidhop_consume_rate_limit(text, integer, integer) to service_role;
grant execute on function public.voidhop_patch_settings(text, jsonb) to service_role;
grant execute on function public.voidhop_purchase_item(text, text, text, text, numeric) to service_role;
grant execute on function public.voidhop_commit_rewards(text, timestamptz, jsonb, uuid[]) to service_role;

commit;

-- Optional cleanup task (run periodically, e.g. daily with Supabase Cron):
-- delete from public.security_rate_limits where window_started_at < now() - interval '2 days';
-- delete from public.player_sessions where expires_at < now();
