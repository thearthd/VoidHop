# VoidHop Leaderboard Admin & Run Review

This update adds a private leaderboard moderation panel, owner-managed admin assignment, and opt-in gameplay telemetry review.

## Security model

- Admin rights are stored in `public.voidhop_admin_roles`, not in browser save data or JavaScript.
- The game hides the Admin button for ordinary players, but this is only a UI convenience.
- Every private read and every moderation/role-change operation calls the `leaderboard-admin` Edge Function. That function authenticates the player's existing `x-voidhop-session` and checks the role in the database on every request.
- `voidhop_admin_roles`, `voidhop_admin_audit_log`, validated run facts, tickets and private evidence are not readable by `anon` or `authenticated` through the public REST API. The Edge Functions use the service-role key server-side; it is never included in the website.
- There is one `owner`. Only the owner can grant or revoke `admin`. Admins can review runs but cannot manage other admins. The owner role cannot be changed in the panel.
- An administrator cannot approve or reject their own run.
- Approve/reject actions apply to all pending leaderboard categories for one run and are recorded in `voidhop_admin_audit_log`.

## Deployment order

1. Back up the Supabase database.
2. Apply `migrations/202611230003_leaderboard_admin_review.sql` in the Supabase SQL Editor. Earlier security and leaderboard migrations must already be applied.
3. Open `ADMIN_OWNER_BOOTSTRAP.sql`, replace `YOUR_USERNAME` with the exact username of the account that should own VoidHop, and run the statement once. The account must already exist in `public.player_data`.
4. Deploy the updated Edge Functions from the project root:

   ```sh
   supabase link --project-ref praxwttlprarirfqgegu
   supabase functions deploy leaderboard-admin
   supabase functions deploy leaderboard-submit
   supabase functions deploy save-rewards
   ```

   `config.toml` includes `verify_jwt = false` for `leaderboard-admin`, matching the existing custom-session architecture. Do not enable gateway JWT verification unless the game is migrated from its current custom sessions to Supabase Auth JWTs. The function itself authenticates the opaque session using `authenticate()`.

5. Publish the updated website files, including `js/leaderboards.js`, `js/voidhopDB.js`, `js/game.js`, `js/gameLoop.js`, `js/coinManager.js`, `js/powerupManager.js`, `js/infoPanel.js`, `css/voidUI.css`, and `sw.js`.
6. The service-worker cache version is `voidhop-offline-v28`. The new shell will replace the old cached client after the browser completes the service-worker update.

If the app's hosting origin is not already configured in the Supabase `APP_ORIGINS` secret, add the exact HTTPS origin. This project uses custom sessions and the same CORS policy as the other functions.

## Bootstrap and role management

The first owner is established with SQL because no browser account is trusted to create the initial privileged role. Once the owner signs in and opens Leaderboards, an Admin button appears after the server confirms the owner role.

In the Admin panel:

- **Review Queue**: inspect pending score submissions. The queue response contains only review scores and evidence counts; the full private telemetry is fetched from the server only after an authorized administrator selects **Inspect Run**.
- **Manage Admins** (owner only): enter an existing player's username to grant admin; use Revoke to remove an admin.
- Admin assignment and removal are audited with actor, target, action and server timestamp.
- Granting an admin does not require them to sign out; their role is checked on every admin request. They may need to close and reopen the Leaderboards panel for the button to appear.

To verify roles in SQL:

```sql
SELECT username, role, created_by, created_at
FROM public.voidhop_admin_roles
ORDER BY created_at;

SELECT audit_id, actor_username, action, target_username, run_id, details, created_at
FROM public.voidhop_admin_audit_log
ORDER BY created_at DESC
LIMIT 100;
```

Do not grant the Supabase service-role key to any player or put it in client code.

## What is recorded

### Stored for a successful ticketed cloud-reward run

The reward system stores a server-issued run ticket and a validated run/reward record. The validated summary includes:

- Run ID, account username, difficulty, ticket issue/expiry/consumption timestamps, and ticket speed-progression cadence.
- Score, elapsed time, tile landings, tiles passed, maximum speed, seed, jumps, boosts, and power-up count.
- Total coins and source buckets: tile coins, skip coins, milestone coins, Hyperdrive coins, and Frenzy coins.
- The ordered skip log (tile/count) and power-up collection log (tile/ID), as submitted and checked by the reward validator.
- Server validation and reward-processing timestamps.
- Server calculation facts: elapsed-time estimate at validation, landing/time bound, skip totals and score, score upper bound and slack, score-surge multiplier, derived skip and milestone coin values, coin-bucket sum, power-up/boost/jump/skip limits, speed milestone calculation and accepted tolerance, and run-XP component calculations.
- The server checks performed and an explicit note that gameplay telemetry is client-reported, not independently attested.

The validation facts are stored in `player_validated_runs.validation_facts` for runs synced after this update. Older validated runs still have their legacy summary, but may not have this detailed calculation snapshot.

### Additional evidence only when the player opts in to leaderboard review

The game buffers this evidence locally during the run. It is uploaded only when the player selects the optional consent checkbox and submits a qualifying leaderboard score.

- Configured gameplay keyboard controls: key-down/key-up transitions, elapsed offsets, device-clock timestamps, and the currently held configured keys in time samples.
- Approximately one movement/time sample per second: elapsed time, device timestamp, player X/Y/Z, score, coins, tile landings, speed, and held-key snapshot.
- Gameplay action events: jumps, boosts, tile landings, lane changes, tile/Frenzy coin pickups (amount, source, tile/lane/offset and available position), milestone/free coins, skips, Hyperdrive coin events, and power-up collection/activation/consumption/expiration.
- Each power-up collection log entry includes its tile, power-up ID and event times. Activation events include ID, tile, duration and collection time where available. Void Wings consumption includes charges before and after. Expiration events include duration and remaining active instances.
- Separate full skip and power-up logs, a run-end summary, event counts and a truncation indicator.

Evidence is bounded: up to 1,800 keyboard events, 360 time samples, 5,000 action events, 2,000 skip entries and 500 power-up entries. If a limit is reached, the evidence is marked `truncated`; reviewers are warned that some events may be missing. The upload is capped at 1 MiB.

The logger does not capture passwords, account-form typing, chat, free text, general keystrokes, browser shortcuts, input outside active gameplay, mouse/touch input, or gamepad input. Current gameplay review evidence records configured keyboard controls only.

The detailed evidence is stored in `public.leaderboard_evidence` with a 90-day `expires_at`. The existing database cleanup function is not automatically scheduled by this update. Schedule or periodically run the server-side cleanup function if automatic expiration is required:

```sql
SELECT public.voidhop_purge_expired_leaderboard_evidence();
```

### What the screening score means

The admin panel displays a **0–100 rule-based screening score**, not a probability. It begins at 100 and subtracts the penalties listed in the review flags. The score checks server validation/ticket/commit presence, summary equality, timestamp ordering, key transition consistency, monotonic sample counters, action counts, coin buckets, skip/power-up log consistency, and sample speed against the server's ticket rule.

- 85–100: Low concern
- 60–84: Needs review
- 0–59: High concern

This score is a triage aid, not proof that a run is legitimate or cheated. The server independently validates tickets and reward formulas, but the detailed inputs, positions and action timeline originate on the player's client. A modified client can fabricate telemetry. True server-authoritative replay would require moving deterministic gameplay/simulation state to a trusted server or streaming signed input/state checkpoints during a run; this implementation does not claim to do that.

## Smoke test

1. Sign in as the bootstrapped owner and open Leaderboards. Confirm the Admin button appears.
2. Open Manage Admins and grant an existing test account admin.
3. Sign in as the test account in a separate browser profile. Confirm Admin appears, but Manage Admins does not.
4. As the ordinary player, call `VoidHopDB.adminLeaderboard('queue')` from DevTools. It should return an authorization error; the private queue must not be returned.
5. As the test admin, inspect a submitted run, review the flags, server calculations, coin breakdown and expandable telemetry JSON. Approve/reject a run that is not owned by that admin.
6. Confirm the public leaderboard lists only approved entries.
7. As the owner, revoke the test admin and confirm their next admin request is denied.

For a useful full evidence test, submit a new run after this update and explicitly consent to review. Earlier runs cannot retroactively contain the new keyboard/action telemetry.
