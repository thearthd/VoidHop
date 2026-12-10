-- Run exactly once in the Supabase SQL Editor after applying
-- migrations/202611230003_leaderboard_admin_review.sql.
-- Replace YOUR_USERNAME with the exact username of your owner account.
-- The account must already exist in public.player_data.

INSERT INTO public.voidhop_admin_roles (username, role, created_by)
SELECT username, 'owner', username
FROM public.player_data
WHERE lower(username) = lower('YOUR_USERNAME')
ON CONFLICT (username) DO UPDATE
SET role = 'owner', created_by = EXCLUDED.created_by;

-- Verify the result. There can only be one owner.
SELECT username, role, created_by, created_at
FROM public.voidhop_admin_roles
ORDER BY created_at;
