import { errorResponse, preflight } from "../_shared/security.ts";

// Battle Pass claims are now awarded atomically by save-rewards from
// server-owned XP/level state. This legacy endpoint is intentionally disabled.
Deno.serve((req) => {
  const options = preflight(req);
  if (options) return options;
  return errorResponse(req, "This endpoint is retired. Battle Pass rewards are committed with run rewards.", 410);
});
