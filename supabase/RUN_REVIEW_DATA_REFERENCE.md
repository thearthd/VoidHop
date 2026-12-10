# Run review data reference

This is a compact reference for the Leaderboard Admin review screen.

## Server-side records

| Record | Table | Meaning |
|---|---|---|
| Server-issued run ticket | `player_run_tickets` | Run ID, account, difficulty, server start/expiry/consumption times, speed cadence |
| Validated reward facts | `player_validated_runs` | Server-checked score, elapsed time, coins, landings, boosts, jumps, power-ups and formula snapshot |
| Processed run ledger | `player_processed_runs` | Confirms the reward transaction committed and when |
| Leaderboard submission | `leaderboard_entries` | Pending/approved/rejected status, category, score, reviewer and note |
| Opt-in detailed evidence | `leaderboard_evidence` | Private keyboard events, time samples, action timeline, skips, power-ups and consent/retention timestamps |
| Admin roles | `voidhop_admin_roles` | One owner and owner-assigned admins; inaccessible to normal clients |
| Admin audit trail | `voidhop_admin_audit_log` | Who granted/revoked an admin or approved/rejected a run, and when |

## Event names in opt-in evidence

- `jump`, `boost`, `tile_land`
- `lane_change`
- `coin_pickup` (`source` is `tile` or `frenzy`)
- `free_coin`, `skip`, `hyperdrive_coin`
- `powerup_collect`, `powerup_activate`, `powerup_consume`, `powerup_end`

Action events include elapsed/device timestamps and, when available, current player lane, position, score, coins, tile landings and speed. Pickup/action-specific fields are stored with the event. Time samples are approximately once per second and include held keys.

## Trust boundaries

The run ticket, reward ledger, validated totals, and server timestamps are server-side records. Detailed keyboard/action/position telemetry is provided by the player's browser after optional consent. It is useful for cross-checking inconsistencies but is not cryptographic proof and must not be treated as server-observed gameplay.
