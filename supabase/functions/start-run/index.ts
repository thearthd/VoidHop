import {
  authenticate, errorResponse, enforceIpLimit, enforceUserLimit, jsonResponse,
  preflight, readJson, supabase, enforceClientBuild,
} from "../_shared/security.ts";


Deno.serve(async (req) => {
  const options = preflight(req);
  if (options) return options;
  if (req.method !== "POST") return errorResponse(req, "Method not allowed.", 405);
  const versionBlock = await enforceClientBuild(req);
  if (versionBlock) return versionBlock;
  if (!(await enforceIpLimit(req, "start-run-edge-ip", 120, 60))) {
    return errorResponse(req, "Too many requests from this network. Please slow down.", 429);
  }

  const auth = await authenticate(req);
  if (auth.ok === false) return errorResponse(req, auth.error, auth.status);
  if (!(await enforceUserLimit(req, auth.username, "start-run", 35, 100, 3600)) ||
      !(await enforceUserLimit(req, auth.username, "start-run-burst", 6, 20, 60))) {
    return errorResponse(req, "Too many runs started. Try again later.", 429);
  }

  const parsed = await readJson(req);
  if (parsed.error) return errorResponse(req, parsed.error, 400);
  const difficulty = parsed.data.difficulty;
  if (!["easy", "medium", "hard"].includes(difficulty)) {
    return errorResponse(req, "Invalid difficulty.", 400);
  }

  const runId = crypto.randomUUID();
  const startedAt = new Date();
  const expiresAt = new Date(startedAt.getTime() + 30 * 86400_000);
  const { error } = await supabase.from("player_run_tickets").insert({
    run_id: runId,
    username: auth.username,
    difficulty,
    speed_milestone_tiles: 20,
    started_at: startedAt.toISOString(),
    expires_at: expiresAt.toISOString(),
  });
  if (error) {
    console.error("[start-run] Could not create run ticket:", error.message || "Database error");
    return jsonResponse(req, {
      ok: false,
      error: "Could not initialize a secure run. Try again.",
    }, 500);
  }

  return jsonResponse(req, { ok: true, runId, startedAt: startedAt.toISOString() }, 201);
});
