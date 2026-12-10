import {
  authenticate, enforceIpLimit, enforceUserLimit, errorResponse,
  jsonResponse, preflight, readJson, supabase, enforceClientBuild,
} from "../_shared/security.ts";

const RUN_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const USERNAME_RE = /^[a-zA-Z0-9_]{1,17}$/;
const MAX_QUEUE = 20;

function boundedNumber(value: unknown, fallback = 0): number {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function evaluateRunReview(item: any) {
  const evidence = item?.evidence?.evidence || null;
  const validated = item?.validated || null;
  const facts = validated?.validation_facts && typeof validated.validation_facts === "object"
    ? validated.validation_facts : {};
  const summary = evidence?.run_summary || {};
  const events = Array.isArray(evidence?.events) ? evidence.events : [];
  const samples = Array.isArray(evidence?.samples) ? evidence.samples : [];
  const actions = Array.isArray(evidence?.actions) ? evidence.actions : [];
  const powerups = Array.isArray(evidence?.powerups) ? evidence.powerups : [];
  const skips = Array.isArray(evidence?.skips) ? evidence.skips : [];
  let score = 100;
  const flags: Array<{ code: string; severity: "info" | "warning" | "high"; message: string; penalty: number }> = [];
  const checks: Array<{ name: string; status: "pass" | "warning" | "missing"; detail: string }> = [];
  const flag = (code: string, severity: "info" | "warning" | "high", message: string, penalty: number) => {
    flags.push({ code, severity, message, penalty });
    score -= penalty;
  };
  const check = (name: string, status: "pass" | "warning" | "missing", detail: string) => checks.push({ name, status, detail });

  if (validated) check("server_reward_validation", "pass", "A server-validated run summary exists.");
  else { check("server_reward_validation", "missing", "No server-validated run row was found."); flag("missing_validation", "high", "No server validation record was found.", 45); }
  if (validated && validated.username !== item?.username) {
    flag("validated_run_owner_mismatch", "high", "The validated-run record belongs to a different username than the leaderboard entry.", 35);
  }
  if (item?.evidence && item.evidence.username !== item?.username) {
    flag("evidence_owner_mismatch", "high", "The private evidence record belongs to a different username than the leaderboard entry.", 35);
  }
  if (validated && Number(facts?.schemaVersion) < 1) {
    check("server_validation_facts", "missing", "This run predates detailed server calculation capture; legacy validation totals are available, but the full calculation snapshot is not.");
  } else if (validated) {
    check("server_validation_facts", "pass", `Server calculation snapshot schema ${facts.schemaVersion} is available.`);
  }
  const powerupCapture = facts?.serverDerived?.powerupCapture;
  if (powerupCapture?.counterMatchesLog === false) {
    check("powerup_capture_consistency", "warning",
      `Power-up callback counter reported ${boundedNumber(powerupCapture.callbackCounter)} but the detailed event log contains ${boundedNumber(powerupCapture.eventLogCount)}.`);
    flag("powerup_counter_log_mismatch", "high",
      "The independent power-up counter does not match the detailed collection log; power-up evidence may be incomplete.", 12);
  } else if (powerupCapture?.counterMatchesLog === true) {
    check("powerup_capture_consistency", "pass",
      `The callback counter and detailed event log both record ${boundedNumber(powerupCapture.eventLogCount)} power-up collections.`);
  } else if (validated && !Number(facts?.submitted?.powerupCaptureVersion)) {
    check("powerup_capture_consistency", "missing",
      "This run predates the v31 power-up capture marker. A zero event count cannot establish that no power-ups were collected.");
  }
  if (item?.processed?.processed_at) check("reward_commit", "pass", "The reward service committed this run.");
  else { check("reward_commit", "missing", "No processed-run ledger timestamp was found."); flag("missing_reward_commit", "high", "The reward commit could not be confirmed.", 30); }
  if (item?.ticket?.consumed_at) check("server_ticket", "pass", "The server-issued ticket was consumed.");
  else { check("server_ticket", "warning", "The run ticket is missing or not marked consumed."); flag("ticket_not_consumed", "high", "The run ticket is not confirmed as consumed.", 25); }
  if (validated && item?.ticket?.difficulty && item.ticket.difficulty !== validated.difficulty) {
    flag("ticket_difficulty_mismatch", "high", "The ticket difficulty differs from the validated run difficulty.", 20);
  }

  if (!evidence) {
    check("manual_review_evidence", "missing", "No opt-in gameplay evidence is stored for this run.");
    flag("missing_evidence", "high", "The player did not submit gameplay evidence for review.", 40);
  } else {
    check("manual_review_evidence", "pass", `Evidence version ${evidence.version ?? "unknown"} was submitted with consent ${item?.evidence?.consent_version || "unknown"}.`);
    if (evidence.truncated === true) flag("evidence_truncated", "warning", "The client hit one or more evidence collection limits; some events may be missing.", 15);
    if (events.length === 0) flag("no_input_events", "warning", "No keyboard input events were captured.", 6);
    if (samples.length === 0) flag("no_time_samples", "warning", "No position/time-series samples were captured.", 8);
  }

  const compare = (code: string, label: string, client: unknown, server: unknown, tolerance: number, penalty: number) => {
    if (client === undefined || client === null || server === undefined || server === null) {
      check(label, "missing", "One side of the comparison was not recorded.");
      return;
    }
    const a = boundedNumber(client, NaN), b = boundedNumber(server, NaN);
    if (!Number.isFinite(a) || !Number.isFinite(b)) {
      check(label, "missing", "A value could not be compared.");
      return;
    }
    if (Math.abs(a - b) > tolerance) {
      check(label, "warning", `Client reported ${a}; server validated ${b}.`);
      flag(code, "high", `${label} does not match the server-validated value.`, penalty);
    } else check(label, "pass", `Client ${a}; server ${b}.`);
  };

  if (validated && evidence) {
    compare("score_mismatch", "score_match", summary.score, validated.score, 0, 25);
    compare("elapsed_mismatch", "elapsed_match", summary.elapsed, validated.elapsed, 1.1, 10);
    compare("coins_mismatch", "coins_match", summary.totalCoins, validated.coins_collected, 0.11, 20);
    compare("tiles_mismatch", "tiles_match", summary.tilesLanded, validated.tiles_landed, 0, 15);
    compare("powerups_mismatch", "powerups_match", summary.powerupsCollected, validated.powerups_collected, 0, 12);
    if (summary.difficulty && summary.difficulty !== validated.difficulty) flag("difficulty_mismatch", "high", "Difficulty does not match the server-validated run.", 25);
  }

  if (evidence) {
    const inputState = new Set<string>();
    let duplicateDowns = 0;
    let unmatchedUps = 0;
    let previousInputT = -1;
    for (const e of events) {
      if (!Array.isArray(e) || e.length < 4) continue;
      const [t, , code, action] = e;
      if (!Number.isFinite(Number(t)) || Number(t) < previousInputT) {
        flag("input_order", "high", "Input events are not in chronological order.", 12);
        break;
      }
      previousInputT = Number(t);
      if (action === 1) {
        if (inputState.has(String(code))) duplicateDowns++;
        inputState.add(String(code));
      } else if (action === 0) {
        if (!inputState.has(String(code))) unmatchedUps++;
        inputState.delete(String(code));
      }
    }
    if (duplicateDowns > 0) flag("duplicate_key_down", "warning", `${duplicateDowns} repeated key-down transitions were recorded without an intervening key-up.`, 5);
    if (unmatchedUps > 2) flag("unmatched_key_up", "info", `${unmatchedUps} key-up transitions had no matching key-down in the captured window; focus changes can cause this.`, 2);

    let sampleRegressions = 0;
    let previous = null as any;
    for (const s of samples) {
      if (!Array.isArray(s) || s.length < 9) continue;
      if (previous && (Number(s[5]) < Number(previous[5]) || Number(s[6]) < Number(previous[6]) || Number(s[7]) < Number(previous[7]))) sampleRegressions++;
      previous = s;
    }
    if (sampleRegressions) flag("sample_counter_regression", "high", "A recorded score, coin, or landing counter moved backwards in the time-series samples.", 15);
    else if (samples.length) check("sample_progression", "pass", `${samples.length} time-series samples contain no counter regressions.`);

    if (validated && !evidence.truncated) {
      const hasStoredValidationFacts = Number(facts?.schemaVersion) >= 1;
      const coinBuckets = facts?.coinBreakdown || {};
      const sumActionAmount = (type: string, predicate: (item: any) => boolean = () => true) =>
        actions.filter((a: any) => a?.type === type && predicate(a)).reduce((n: number, a: any) => n + boundedNumber(a.amount), 0);
      const tileCoinActions = sumActionAmount("coin_pickup", a => a.source === "tile");
      const frenzyCoinActions = sumActionAmount("coin_pickup", a => a.source === "frenzy");
      const coinHeavenCoinActions = sumActionAmount("coin_pickup", a => a.source === "coin_heaven");
      const hyperdriveCoinActions = sumActionAmount("hyperdrive_coin");
      const milestoneCoinActions = sumActionAmount("free_coin");
      const coinComparisons = [
        ["coinsFromTiles", tileCoinActions, "tile_coin_action_mismatch", "Tile coin events"],
        ["coinsFromFrenzy", frenzyCoinActions, "frenzy_coin_action_mismatch", "Frenzy coin events"],
        ["coinsFromCoinHeaven", coinHeavenCoinActions, "coin_heaven_action_mismatch", "Stardust Ascent coin events"],
        ["coinsFromHyperdrive", hyperdriveCoinActions, "hyperdrive_coin_action_mismatch", "Hyperdrive coin events"],
        ["coinsFromMilestones", milestoneCoinActions, "milestone_coin_action_mismatch", "Milestone coin events"],
      ] as const;
      for (const [bucket, total, code, label] of coinComparisons) {
        if (!hasStoredValidationFacts || coinBuckets[bucket] === undefined) continue;
        const expected = boundedNumber(coinBuckets[bucket]);
        if (expected > 0 || total > 0) {
          if (Math.abs(total - expected) > 0.11) {
            flag(code, "warning", `${label} total ${total} does not match the stored ${bucket} bucket ${expected}.`, 7);
          }
        }
      }

      const sameLog = (a: any[], b: any[], keys: string[]) => Array.isArray(a) && Array.isArray(b) &&
        a.length === b.length && a.every((item, index) => keys.every(key => item?.[key] === b[index]?.[key]));
      const storedSkips = Array.isArray(facts?.skips) ? facts.skips : [];
      const storedPowerups = Array.isArray(facts?.powerups) ? facts.powerups : [];
      const storedScoreEvents = Array.isArray(facts?.scoreEvents) ? facts.scoreEvents : [];
      const scoreCaptureWasRecorded = Number(facts?.submitted?.scoreEventCaptureVersion) >= 1 || facts?.submitted?.scoreEventCaptureTruncated === true;
      if (scoreCaptureWasRecorded && (
          Number(summary.scoreEventCaptureVersion || 0) !== Number(facts?.submitted?.scoreEventCaptureVersion || 0) ||
          Boolean(summary.scoreEventCaptureTruncated) !== Boolean(facts?.submitted?.scoreEventCaptureTruncated) ||
          !sameLog(Array.isArray(summary.scoreEvents) ? summary.scoreEvents : [], storedScoreEvents, ["type", "tile", "count", "coinHeaven", "basePoints", "multiplier", "points", "t"]))) {
        flag("score_event_log_changed_after_validation", "high", "The submitted score-event ledger differs from the ledger stored when rewards were validated.", 18);
      }
      const scoreEventAudit = facts?.serverDerived?.scoreEventValidation;
      if (scoreEventAudit?.captured && scoreEventAudit?.valid === false) {
        flag("score_event_ledger_invalid", "high", "The stored score-event ledger did not reconcile with the validated run total.", 25);
      }
      if (hasStoredValidationFacts && coinBuckets.coinsFromSkips !== undefined && facts?.serverDerived?.derivedSkipCoins !== undefined &&
          Math.abs(boundedNumber(coinBuckets.coinsFromSkips) - boundedNumber(facts.serverDerived.derivedSkipCoins)) > 0.11) {
        flag("server_skip_coin_derivation_mismatch", "high", "The stored skip-coin bucket does not equal the server's independent calculation from the skip sequence.", 12);
      }
      const summarySkips = Array.isArray(summary.skips) ? summary.skips : [];
      const summaryPowerups = Array.isArray(summary.powerups) ? summary.powerups : [];
      if (hasStoredValidationFacts && (!sameLog(skips, storedSkips, ["tile", "count"]) ||
          !sameLog(summarySkips, storedSkips, ["tile", "count"]))) {
        flag("skip_log_changed_after_reward_validation", "high", "The submitted skip sequence differs from the sequence stored when rewards were validated.", 18);
      }
      if (hasStoredValidationFacts && (!sameLog(powerups, storedPowerups, ["tile", "id"]) ||
          !sameLog(summaryPowerups, storedPowerups, ["tile", "id"]))) {
        flag("powerup_log_changed_after_reward_validation", "high", "The submitted power-up sequence differs from the sequence stored when rewards were validated.", 18);
      }

      const collectActions = actions.filter((a: any) => a?.type === "powerup_collect");
      if (Number(evidence?.version) >= 2 && !sameLog(collectActions, powerups, ["tile", "id"])) {
        flag("powerup_action_mismatch", "warning", "Power-up collection action events do not match the detailed collection log.", 8);
      }
      const activateActions = actions.filter((a: any) => a?.type === "powerup_activate");
      if (Number(evidence?.version) >= 2 && activateActions.length > collectActions.length) {
        flag("powerup_activation_without_collection", "high", "More power-up activations were recorded than collections.", 12);
      }
      const skipActions = actions.filter((a: any) => a?.type === "skip");
      if (!sameLog(skipActions, skips, ["tile", "count"])) {
        flag("skip_action_mismatch", "warning", "Skip action events do not match the detailed skip log.", 7);
      }

      const jumpActions = actions.filter((a: any) => a?.type === "jump").length;
      const boostActions = actions.filter((a: any) => a?.type === "boost").length;
      const landingActions = actions.filter((a: any) => a?.type === "tile_land").length;
      if (validated && jumpActions !== boundedNumber(validated.jumps_used)) {
        flag("jump_action_count_mismatch", "warning", `Input action log has ${jumpActions} jumps; reward record has ${boundedNumber(validated.jumps_used)}.`, 6);
      }
      if (validated && boostActions !== boundedNumber(validated.boosts_used)) {
        flag("boost_action_count_mismatch", "warning", `Input action log has ${boostActions} boosts; reward record has ${boundedNumber(validated.boosts_used)}.`, 6);
      }
      if (validated && landingActions !== boundedNumber(validated.tiles_landed)) {
        flag("landing_action_count_mismatch", "warning", `Action log has ${landingActions} landings; reward record has ${boundedNumber(validated.tiles_landed)}.`, 8);
      }

      const summaryCoinMap: Record<string, string> = {
        coinsFromTiles: "coinsFromTiles", coinsFromSkips: "coinsFromSkips",
        coinsFromMilestones: "coinsFromMilestones", coinsFromHyperdrive: "coinsFromHyperdrive",
        coinsFromFrenzy: "coinsFromFrenzy", coinsFromCoinHeaven: "coinsFromCoinHeaven",
      };
      for (const [summaryKey, bucketKey] of Object.entries(summaryCoinMap)) {
        if (hasStoredValidationFacts && summary[summaryKey] !== undefined && coinBuckets[bucketKey] !== undefined &&
            Math.abs(boundedNumber(summary[summaryKey]) - boundedNumber(coinBuckets[bucketKey])) > 0.11) {
          flag("coin_summary_changed_after_reward_validation", "high", `${summaryKey} differs between leaderboard evidence and the reward validation record.`, 12);
          break;
        }
      }

      const allowedSampleSpeed = boundedNumber(facts?.serverDerived?.maximumAcceptedSpeed, 100);
      const sampleSpeedViolations = samples.filter((sample: any[]) => Number(sample?.[8]) > allowedSampleSpeed + 0.01).length;
      if (sampleSpeedViolations) {
        flag("sample_speed_above_progression", "high", `${sampleSpeedViolations} time samples exceed the ticket's server-calculated speed allowance.`, 15);
      }
    }
  }

  score = Math.max(0, Math.min(100, Math.round(score)));
  const level = score >= 85 ? "low_concern" : score >= 60 ? "needs_review" : "high_concern";
  return {
    integrityScore: score,
    integrityLevel: level,
    flags,
    checks,
    disclaimer: "Rule-based screening score: starts at 100 and subtracts listed penalties. It is not a statistical probability or proof of fair play. Client telemetry can be modified; use the evidence and server facts for human review.",
  };
}

async function getRole(username: string): Promise<string | null> {
  const { data, error } = await supabase.from("voidhop_admin_roles")
    .select("role").eq("username", username).maybeSingle();
  if (error) throw new Error("Could not verify administrator permissions.");
  return data?.role || null;
}

async function writeAudit(actor: string, action: string, target: string | null, runId: string | null, details: any = {}) {
  const { error } = await supabase.from("voidhop_admin_audit_log").insert({
    actor_username: actor, action, target_username: target, run_id: runId, details,
  });
  if (error) console.error("[leaderboard-admin] Audit log insert failed:", error.code, error.message);
  return !error;
}

Deno.serve(async (req) => {
  const options = preflight(req);
  if (options) return options;
  if (!(await enforceIpLimit(req, "leaderboard-admin-ip", 60, 60))) return errorResponse(req, "Too many admin requests. Slow down.", 429);

  const auth = await authenticate(req);
  if (auth.ok === false) return errorResponse(req, auth.error, auth.status);
  if (!(await enforceUserLimit(req, auth.username, "leaderboard-admin-user", 60, 90, 60))) {
    return errorResponse(req, "Too many admin requests. Slow down.", 429);
  }

  try {
    if (req.method === "GET") {
      const url = new URL(req.url);
      const action = url.searchParams.get("action") || "whoami";
      const role = await getRole(auth.username);
      if (action === "whoami") return jsonResponse(req, { ok: true, username: auth.username, role });
      if (!role) return errorResponse(req, "Administrator access is required.", 403);

      if (action === "admins") {
        if (role !== "owner") return errorResponse(req, "Only the owner can manage administrators.", 403);
        const { data, error } = await supabase.from("voidhop_admin_roles")
          .select("username,role,created_by,created_at").order("created_at", { ascending: true });
        if (error) return errorResponse(req, "Could not load administrator accounts.", 500);
        return jsonResponse(req, { ok: true, admins: data || [] });
      }

      if (action === "inspect") {
        const runId = url.searchParams.get("runId") || "";
        if (!RUN_ID_RE.test(runId)) return errorResponse(req, "Run ID is invalid.", 400);
        const [entriesRes, validatedRes, evidenceRes, ticketRes, processedRes] = await Promise.all([
          supabase.from("leaderboard_entries").select("entry_id,run_id,username,category,difficulty,score,submitted_at,review_status,reviewed_at,reviewer_username,reviewer_note").eq("run_id", runId),
          supabase.from("player_validated_runs").select("*").eq("run_id", runId).maybeSingle(),
          supabase.from("leaderboard_evidence").select("run_id,username,evidence,consent_version,consented_at,submitted_at,expires_at").eq("run_id", runId).maybeSingle(),
          supabase.from("player_run_tickets").select("run_id,difficulty,started_at,expires_at,consumed_at,speed_milestone_tiles").eq("run_id", runId).maybeSingle(),
          supabase.from("player_processed_runs").select("run_id,processed_at").eq("run_id", runId).maybeSingle(),
        ]);
        const firstEntry = entriesRes.data?.[0];
        if (entriesRes.error || validatedRes.error || evidenceRes.error || ticketRes.error || processedRes.error) {
          console.error("[leaderboard-admin] Run inspection query failed:", entriesRes.error || validatedRes.error || evidenceRes.error || ticketRes.error || processedRes.error);
          return errorResponse(req, "Could not load the selected run's private review records. Check the leaderboard-admin function logs.", 500);
        }
        if (!firstEntry) return errorResponse(req, "That leaderboard submission was not found.", 404);
        const item: any = {
          runId,
          username: firstEntry.username,
          difficulty: firstEntry.difficulty,
          score: firstEntry.score,
          submittedAt: firstEntry.submitted_at,
          categories: (entriesRes.data || []).map((row: any) => row.category),
          entries: (entriesRes.data || []).map((row: any) => ({
            entryId: row.entry_id, category: row.category, score: row.score,
            status: row.review_status, reviewedAt: row.reviewed_at,
            reviewerUsername: row.reviewer_username, reviewerNote: row.reviewer_note,
          })),
          validated: validatedRes.data || null,
          evidence: evidenceRes.data || null,
          ticket: ticketRes.data || null,
          processed: processedRes.data || null,
        };
        item.review = evaluateRunReview(item);
        return jsonResponse(req, { ok: true, role, run: item });
      }

      if (action !== "queue") return errorResponse(req, "Unknown admin request.", 400);
      const { data: entries, error: entriesError } = await supabase.from("leaderboard_entries")
        .select("entry_id,run_id,username,category,difficulty,score,submitted_at,review_status")
        .eq("review_status", "pending")
        .order("submitted_at", { ascending: true }).limit(MAX_QUEUE * 2);
      if (entriesError) return errorResponse(req, "Could not load pending leaderboard submissions.", 500);

      const runIds = [...new Set((entries || []).map((row: any) => row.run_id))].slice(0, MAX_QUEUE);
      if (!runIds.length) return jsonResponse(req, { ok: true, role, runs: [] });
      const [validatedRes, evidenceRes, ticketRes, processedRes] = await Promise.all([
        supabase.from("player_validated_runs").select("*").in("run_id", runIds),
        supabase.from("leaderboard_evidence").select("run_id,username,evidence,consent_version,consented_at,submitted_at,expires_at").in("run_id", runIds),
        supabase.from("player_run_tickets").select("run_id,difficulty,started_at,expires_at,consumed_at,speed_milestone_tiles").in("run_id", runIds),
        supabase.from("player_processed_runs").select("run_id,processed_at").in("run_id", runIds),
      ]);
      if (validatedRes.error || evidenceRes.error || ticketRes.error || processedRes.error) {
        console.error("[leaderboard-admin] Queue evidence query failed:", validatedRes.error || evidenceRes.error || ticketRes.error || processedRes.error);
        return errorResponse(req, "Could not load all private run-review records. Check the admin function logs.", 500);
      }
      const validatedMap = new Map((validatedRes.data || []).map((row: any) => [row.run_id, row]));
      const evidenceMap = new Map((evidenceRes.data || []).map((row: any) => [row.run_id, row]));
      const ticketMap = new Map((ticketRes.data || []).map((row: any) => [row.run_id, row]));
      const processedMap = new Map((processedRes.data || []).map((row: any) => [row.run_id, row]));
      const grouped = new Map<string, any>();
      for (const entry of entries || []) {
        if (!runIds.includes(entry.run_id)) continue;
        if (!grouped.has(entry.run_id)) {
          const item: any = {
            runId: entry.run_id,
            username: entry.username,
            difficulty: entry.difficulty,
            score: entry.score,
            submittedAt: entry.submitted_at,
            categories: [],
            entries: [],
            validated: validatedMap.get(entry.run_id) || null,
            evidence: evidenceMap.get(entry.run_id) || null,
            ticket: ticketMap.get(entry.run_id) || null,
            processed: processedMap.get(entry.run_id) || null,
          };
          item.review = evaluateRunReview(item);
          grouped.set(entry.run_id, item);
        }
        const item = grouped.get(entry.run_id);
        item.categories.push(entry.category);
        item.entries.push({ entryId: entry.entry_id, category: entry.category, score: entry.score, status: entry.review_status });
      }
      // Queue cards need only a summary. Keep the large private telemetry blob
      // server-side until an authorized reviewer explicitly inspects one run.
      const runs = [...grouped.values()].map((item: any) => ({
        runId: item.runId,
        username: item.username,
        difficulty: item.difficulty,
        score: item.score,
        submittedAt: item.submittedAt,
        categories: item.categories,
        entries: item.entries,
        review: item.review,
        evidenceSummary: item.evidence ? {
          version: item.evidence.evidence?.version ?? null,
          inputEventCount: item.evidence.evidence?.events?.length ?? 0,
          sampleCount: item.evidence.evidence?.samples?.length ?? 0,
          actionCount: item.evidence.evidence?.actions?.length ?? 0,
          powerupCount: item.evidence.evidence?.powerups?.length ?? 0,
          skipCount: item.evidence.evidence?.skips?.length ?? 0,
          truncated: item.evidence.evidence?.truncated === true,
          consentVersion: item.evidence.consent_version,
          submittedAt: item.evidence.submitted_at,
          expiresAt: item.evidence.expires_at,
        } : null,
      }));
      return jsonResponse(req, { ok: true, role, runs });
    }

    if (req.method !== "POST") return errorResponse(req, "Method not allowed.", 405);
    const versionBlock = await enforceClientBuild(req);
    if (versionBlock) return versionBlock;
    const parsed = await readJson(req, 32 * 1024);
    if (parsed.error) return errorResponse(req, parsed.error, 400);
    const body = parsed.data;
    const role = await getRole(auth.username);
    if (!role) return errorResponse(req, "Administrator access is required.", 403);

    if (body.action === "review") {
      const runId = typeof body.runId === "string" ? body.runId : "";
      const decision = body.decision;
      const note = typeof body.note === "string" ? body.note.trim().slice(0, 1000) : "";
      if (!RUN_ID_RE.test(runId) || !["approved", "rejected"].includes(decision)) {
        return errorResponse(req, "Run ID or review decision is invalid.", 400);
      }
      const { data: pendingRows, error: pendingError } = await supabase.from("leaderboard_entries")
        .select("username,category,difficulty,score").eq("run_id", runId).eq("review_status", "pending");
      if (pendingError) return errorResponse(req, "Could not verify the pending submission owner.", 500);
      if (!pendingRows?.length) return errorResponse(req, "This submission is no longer pending review.", 409);
      if (pendingRows.some((row: any) => row.username === auth.username)) {
        return errorResponse(req, "You cannot review your own run. Ask another administrator to review it.", 403);
      }
      const { data: updated, error } = await supabase.from("leaderboard_entries")
        .update({ review_status: decision, reviewed_at: new Date().toISOString(), reviewer_username: auth.username, reviewer_note: note || null })
        .eq("run_id", runId).eq("review_status", "pending")
        .select("entry_id,category");
      if (error) return errorResponse(req, "Could not save the moderation decision.", 500);
      if (!updated?.length) return errorResponse(req, "This submission is no longer pending review.", 409);
      const categories = updated.map((row: any) => row.category);
      const reviewedRun = pendingRows[0];
      const difficulty = String(reviewedRun?.difficulty || "unknown").toLowerCase();
      const score = Math.max(0, Math.floor(boundedNumber(reviewedRun?.score, 0)));
      const isApproved = decision === "approved";
      const notification = {
        username: reviewedRun.username,
        event_key: `leaderboard-review:${runId}:${decision}`,
        notification_type: isApproved ? "leaderboard_approved" : "leaderboard_rejected",
        title: isApproved ? "Leaderboard run approved" : "Leaderboard run rejected",
        message: `Your ${difficulty.toUpperCase()} run with a score of ${score.toLocaleString("en-US")} was ${decision}.`,
        details: { runId, difficulty, score, categories, reviewerNote: note || null },
      };
      const { error: notificationError } = await supabase.from("player_notifications")
        .upsert(notification, { onConflict: "event_key", ignoreDuplicates: true });
      if (notificationError) {
        console.error("[leaderboard-admin] Review notification insert failed:", notificationError.code, notificationError.message);
      }
      const auditLogged = await writeAudit(auth.username, isApproved ? "approve_run" : "reject_run", reviewedRun.username, runId, {
        categories, note, notificationCreated: !notificationError,
      });
      return jsonResponse(req, {
        ok: true, decision, updatedCategories: categories, auditLogged,
        notificationCreated: !notificationError,
      });
    }

    if (body.action === "grant_admin" || body.action === "revoke_admin") {
      if (role !== "owner") return errorResponse(req, "Only the owner can manage administrators.", 403);
      const requested = typeof body.username === "string" ? body.username.trim() : "";
      if (!USERNAME_RE.test(requested)) return errorResponse(req, "Enter a valid 1–17 character username.", 400);
      let { data: target, error: targetError } = await supabase.from("player_data")
        .select("username").eq("username", requested).maybeSingle();
      if (!target && !targetError && requested !== requested.toLowerCase()) {
        const fallback = await supabase.from("player_data")
          .select("username").eq("username", requested.toLowerCase()).maybeSingle();
        target = fallback.data;
        targetError = fallback.error;
      }
      if (targetError || !target) return errorResponse(req, "That player account could not be found. Use the exact username shown on the account.", 404);
      const { data: currentRole, error: roleError } = await supabase.from("voidhop_admin_roles")
        .select("role").eq("username", target.username).maybeSingle();
      if (roleError) return errorResponse(req, "Could not verify that player's current role.", 500);
      if (currentRole?.role === "owner") return errorResponse(req, "The owner account cannot be changed here.", 400);

      if (body.action === "grant_admin") {
        const { error } = await supabase.from("voidhop_admin_roles").upsert({
          username: target.username, role: "admin", created_by: auth.username,
        }, { onConflict: "username" });
        if (error) return errorResponse(req, "Could not grant administrator access.", 500);
        await writeAudit(auth.username, "grant_admin", target.username, null, {});
        return jsonResponse(req, { ok: true, username: target.username, role: "admin" });
      }

      const { error } = await supabase.from("voidhop_admin_roles").delete()
        .eq("username", target.username).eq("role", "admin");
      if (error) return errorResponse(req, "Could not revoke administrator access.", 500);
      await writeAudit(auth.username, "revoke_admin", target.username, null, {});
      return jsonResponse(req, { ok: true, username: target.username, role: null });
    }

    return errorResponse(req, "Unknown admin action.", 400);
  } catch (error) {
    console.error("[leaderboard-admin] Unhandled error:", error);
    return errorResponse(req, "The admin request failed. Check the leaderboard-admin function logs.", 500);
  }
});
