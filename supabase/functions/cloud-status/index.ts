import { enforceIpLimit, errorResponse, jsonResponse, preflight } from "../_shared/security.ts";

// Public, minimal health endpoint. The shared limiter writes to Supabase, so a
// successful response confirms both the Edge Functions gateway and DB-backed
// rate-limit store are reachable. No account or player information is returned.
Deno.serve(async (req) => {
  const options = preflight(req);
  if (options) return options;
  if (req.method !== "GET") return errorResponse(req, "Method not allowed.", 405);
  if (!(await enforceIpLimit(req, "cloud-status-ip", 120, 60))) {
    return errorResponse(req, "Cloud status check is temporarily rate-limited.", 429);
  }
  return jsonResponse(req, { ok: true, serverTime: new Date().toISOString() });
});
