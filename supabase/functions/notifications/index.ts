import {
  authenticate, enforceIpLimit, enforceUserLimit, errorResponse,
  jsonResponse, preflight, readJson, supabase, enforceClientBuild,
} from "../_shared/security.ts";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

// Older already-open builds do not contain the live countdown chip. Their
// existing 30-second menu notification poll receives a small number of
// threshold reminders from this endpoint, without interrupting a live run.
async function maybeCreateVersionReminder(username: string, req: Request): Promise<void> {
  const rawBuild = req.headers.get("x-voidhop-client-build") || "0";
  const clientBuild = /^\d{1,8}$/.test(rawBuild) ? Number(rawBuild) : 0;
  const { data: policy, error } = await supabase.from("voidhop_app_version_policy")
    .select("current_build,required_build,enforcement_at,release_label")
    .eq("policy_id", 1).maybeSingle();
  if (error || !policy) return; // notifications must remain available during a policy-table outage
  const requiredBuild = Math.max(1, Math.floor(Number(policy.required_build) || 1));
  if (clientBuild >= requiredBuild) return;
  const enforcementAt = Date.parse(String(policy.enforcement_at || ""));
  if (!Number.isFinite(enforcementAt)) return;
  const secondsRemaining = Math.ceil((enforcementAt - Date.now()) / 1000);
  let stage = "";
  let title = "";
  let message = "";
  if (secondsRemaining <= 1800 && secondsRemaining > 600) {
    stage = "30m"; title = "VoidHop update · 30 minutes remaining";
    message = "Please reload VoidHop to the latest build soon. Cloud saves, run submissions, purchases, and rewards will pause for older versions when the update window ends.";
  } else if (secondsRemaining <= 600 && secondsRemaining > 120) {
    stage = "10m"; title = "VoidHop update · 10 minutes remaining";
    message = "The update window is nearly over. Reload VoidHop now to keep saving progress, submitting runs, purchasing items, and claiming rewards.";
  } else if (secondsRemaining <= 120 && secondsRemaining > 0) {
    stage = "2m"; title = "VoidHop update · 2 minutes remaining";
    message = "Final reminder: reload VoidHop now. Older builds will soon be blocked from saving, run submissions, purchases, and rewards.";
  }
  if (!stage) return;
  const { error: insertError } = await supabase.from("player_notifications").upsert({
    username,
    event_key: `client-update-build-${requiredBuild}-${stage}:${username}`,
    notification_type: "client_update",
    title, message,
    details: { requiredBuild, currentBuild: Math.max(requiredBuild, Number(policy.current_build) || requiredBuild), enforcementAt: new Date(enforcementAt).toISOString(), secondsRemaining },
  }, { onConflict: "event_key", ignoreDuplicates: true });
  if (insertError) console.warn("[notifications] Could not queue version reminder:", insertError.code);
}

Deno.serve(async (req) => {
  const options = preflight(req);
  if (options) return options;
  if (!(await enforceIpLimit(req, "player-notifications-ip", 90, 60))) {
    return errorResponse(req, "Too many notification requests. Slow down.", 429);
  }
  const auth = await authenticate(req);
  if (auth.ok === false) return errorResponse(req, auth.error, auth.status);
  if (!(await enforceUserLimit(req, auth.username, "player-notifications-user", 60, 90, 60))) {
    return errorResponse(req, "Too many notification requests. Slow down.", 429);
  }

  try {
    if (req.method === "GET") {
      await maybeCreateVersionReminder(auth.username, req);
      const [rowsResult, unreadResult] = await Promise.all([
        supabase.from("player_notifications")
          .select("notification_id,notification_type,title,message,details,created_at,read_at")
          .eq("username", auth.username)
          .order("created_at", { ascending: false })
          .limit(50),
        supabase.from("player_notifications")
          .select("notification_id", { count: "exact", head: true })
          .eq("username", auth.username)
          .is("read_at", null),
      ]);
      const data = rowsResult.data;
      const error = rowsResult.error || unreadResult.error;
      if (error) {
        console.error("[notifications] Read failed:", error.code, error.message);
        return errorResponse(req, "Could not load your notifications. Check the notification migration and function logs.", 500);
      }
      const notifications = (data || []).map((row: any) => ({
        notification_id: row.notification_id,
        notification_type: row.notification_type,
        title: String(row.title || "VoidHop notification").slice(0, 120),
        message: String(row.message || "").slice(0, 300),
        details: row.details && typeof row.details === "object" && !Array.isArray(row.details) ? row.details : {},
        created_at: row.created_at,
        read_at: row.read_at,
      }));
      return jsonResponse(req, {
        ok: true,
        notifications,
        unreadCount: unreadResult.count || 0,
      });
    }

    if (req.method === "POST") {
      const versionBlock = await enforceClientBuild(req);
      if (versionBlock) return versionBlock;
      const parsed = await readJson(req, 8 * 1024);
      if (parsed.error) return errorResponse(req, parsed.error, 400);
      const body = parsed.data;
      if (body.action !== "mark_read") return errorResponse(req, "Unknown notification action.", 400);
      const ids = Array.isArray(body.ids)
        ? [...new Set(body.ids.filter((id: unknown) => typeof id === "string" && UUID_RE.test(id)))].slice(0, 50)
        : [];
      if (!ids.length) return jsonResponse(req, { ok: true, updated: 0 });
      const { data, error } = await supabase.from("player_notifications")
        .update({ read_at: new Date().toISOString() })
        .eq("username", auth.username)
        .is("read_at", null)
        .in("notification_id", ids)
        .select("notification_id");
      if (error) {
        console.error("[notifications] Mark-read failed:", error.code, error.message);
        return errorResponse(req, "Could not update notification status.", 500);
      }
      return jsonResponse(req, { ok: true, updated: data?.length || 0 });
    }

    return errorResponse(req, "Method not allowed.", 405);
  } catch (error) {
    console.error("[notifications] Unhandled error:", error);
    return errorResponse(req, "The notification request failed. Check the notifications function logs.", 500);
  }
});
