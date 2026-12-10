import { enforceIpLimit, errorResponse, jsonResponse, preflight, supabase } from "../_shared/security.ts";

Deno.serve(async (req) => {
  const options = preflight(req);
  if (options) return options;
  if (req.method !== "GET") return errorResponse(req, "Method not allowed.", 405);
  if (!(await enforceIpLimit(req, "app-version-policy-ip", 90, 60))) {
    return errorResponse(req, "Version check is temporarily rate-limited.", 429);
  }

  const { data, error } = await supabase.from("voidhop_app_version_policy")
    .select("current_build,required_build,enforcement_at,release_label,updated_at")
    .eq("policy_id", 1).maybeSingle();
  if (error || !data) {
    console.error("[app-version] Policy read failed:", error?.code, error?.message);
    return errorResponse(req, "The current game version could not be checked.", 503);
  }
  const serverNow = Date.now();
  const enforcementAt = Date.parse(String(data.enforcement_at));
  if (!Number.isFinite(enforcementAt)) return errorResponse(req, "The game version policy is invalid.", 503);
  const clientRaw = req.headers.get("x-voidhop-client-build") || "0";
  const clientBuild = /^\d{1,8}$/.test(clientRaw) ? Number(clientRaw) : 0;
  const requiredBuild = Math.max(1, Math.floor(Number(data.required_build) || 1));
  const currentBuild = Math.max(requiredBuild, Math.floor(Number(data.current_build) || requiredBuild));
  const secondsRemaining = Math.max(0, Math.ceil((enforcementAt - serverNow) / 1000));
  return jsonResponse(req, {
    ok: true, currentBuild, requiredBuild, releaseLabel: String(data.release_label || "VoidHop update"),
    enforcementAt: new Date(enforcementAt).toISOString(), serverNow: new Date(serverNow).toISOString(),
    secondsRemaining, enforcementActive: secondsRemaining <= 0,
    updateRequired: clientBuild < requiredBuild, clientBuild,
  });
});
