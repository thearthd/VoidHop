import { enforceIpLimit, errorResponse, jsonResponse, preflight, supabase } from "../_shared/security.ts";
const ALLOWED = new Set(["easy", "medium", "hard", "coinless_easy"]);
Deno.serve(async (req) => {
  const options = preflight(req); if (options) return options;
  if (req.method !== "GET") return errorResponse(req, "Method not allowed.", 405);
  if (!(await enforceIpLimit(req, "leaderboard-list-ip", 30, 60))) return errorResponse(req, "Leaderboard refresh limit reached. Please wait before trying again.", 429);
  const url = new URL(req.url); const category = url.searchParams.get("category") || "easy";
  if (!ALLOWED.has(category)) return errorResponse(req, "Invalid leaderboard.", 400);
  const { data, error } = await supabase.from("leaderboard_entries")
    .select("username,score,category,seed,submitted_at")
    .eq("category", category).eq("review_status", "approved")
    .order("score", { ascending: false }).order("submitted_at", { ascending: true }).limit(1000);
  if (error) {
    console.error("Leaderboard query failed:", error.code, error.message);
    // PostgREST reports an absent table as PGRST205 (schema cache) or the
    // PostgreSQL relation-not-found code 42P01. Return an actionable service
    // status instead of making an unfinished first-time installation opaque.
    if (error.code === "PGRST205" || error.code === "42P01") {
      return errorResponse(req, "Leaderboard database setup is not installed yet. Apply the VoidHop leaderboard migration, then deploy the leaderboard functions.", 503);
    }
    return errorResponse(req, "Leaderboard is currently unavailable. Check the leaderboard-list function logs for the database error.", 500);
  }
  // A player occupies at most one place per category. Since the query is sorted
  // highest score first, the first approved row for each username is their PB.
  const bestByPlayer = new Map<string, any>();
  for (const row of data || []) {
    if (!bestByPlayer.has(row.username)) bestByPlayer.set(row.username, row);
    if (bestByPlayer.size >= 100) break;
  }
  return jsonResponse(req, { ok: true, category, entries: [...bestByPlayer.values()] });
});
