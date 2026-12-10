-- VoidHop: enforce exactly one active server session per account.
-- Retain the newest existing session before installing the unique constraint.
with ranked_sessions as (
  select token_hash,
         row_number() over (
           partition by username
           order by created_at desc, token_hash desc
         ) as session_rank
  from public.player_sessions
)
delete from public.player_sessions as sessions
using ranked_sessions as ranked
where sessions.token_hash = ranked.token_hash
  and ranked.session_rank > 1;

create unique index if not exists player_sessions_one_per_username_uidx
  on public.player_sessions (username);
