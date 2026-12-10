import {
  authenticate, enforceIpLimit, enforceUserLimit, errorResponse,
  jsonResponse, preflight, readJson, supabase, enforceClientBuild,
} from "../_shared/security.ts";

const THRESHOLDS: Record<string, number> = { easy: 30000, medium: 20000, hard: 10000, coinless_easy: 30000 };
const CONSENT_VERSION = "2026-11-23-v2";
const KEY_CODE = /^(ArrowLeft|ArrowRight|ArrowUp|ArrowDown|Space|ShiftLeft|ShiftRight|Key[A-Z]|Digit[0-9])$/;

function validEvidence(value: any, startedAt: string, elapsedSeconds: number, run: any, validatedAt: string, processedAt: string) {
  if (!value || typeof value !== "object" || ![1, 2].includes(value.version) || !Array.isArray(value.events) || !Array.isArray(value.samples)) {
    return { safe: null, reason: "The evidence version, input event list, or sample list has an invalid shape." };
  }
  const started = Date.parse(startedAt);
  if (!Number.isFinite(started)) return { safe: null, reason: "The server run-ticket start time is invalid." };

  // Review telemetry is optional supporting evidence, not the reward ledger.
  // Sanitize individual malformed records instead of rejecting an otherwise
  // valid, reward-approved run. Strict score/reward checks remain separate.
  const diagnostics: Record<string, any> = {
    inputEventsReceived: value.events.length,
    samplesReceived: value.samples.length,
    actionsReceived: Array.isArray(value.actions) ? value.actions.length : 0,
    skipsReceived: Array.isArray(value.skips) ? value.skips.length : 0,
    powerupsReceived: Array.isArray(value.powerups) ? value.powerups.length : 0,
    droppedInputEvents: 0,
    droppedSamples: 0,
    droppedActions: 0,
    droppedSkips: 0,
    droppedPowerups: 0,
    droppedOptionalFields: 0,
    cappedRecords: 0,
  };
  const maxT = Math.max(60000, Math.min(21660, Math.max(0, Number(elapsedSeconds) || 0) + 60) * 1000);
  const safeKeyCode = (v: unknown) => typeof v === "string" && /^[A-Za-z][A-Za-z0-9]{0,31}$/.test(v);
  const safeAt = (v: unknown) => Number.isSafeInteger(v) && Number(v) > 0;
  const safeT = (v: unknown) => Number.isInteger(v) && Number(v) >= 0 && Number(v) <= maxT;
  const sourceAllowed = new Set(["tile", "frenzy", "coin_heaven"]);
  const allowedPowerups = new Set(["coin_heaven", "void_wings", "lunar_drift", "rift_step", "hyperdrive", "big_tiles", "coin_frenzy", "score_surge"]);
  const allowedActions = new Set(["jump", "boost", "tile_land", "coin_pickup", "free_coin", "skip", "hyperdrive_coin", "powerup_collect", "powerup_activate", "powerup_consume", "powerup_end", "lane_change"]);

  const cap = (arr: any[], limit: number): any[] => {
    if (arr.length > limit) diagnostics.cappedRecords += arr.length - limit;
    return arr.slice(0, limit);
  };
  const events: any[] = [];
  let lastT = -1;
  for (const e of cap(value.events, 1800)) {
    if (!Array.isArray(e) || e.length !== 4) { diagnostics.droppedInputEvents++; continue; }
    const [t, at, code, action] = e;
    if (!safeT(t) || !safeAt(at) || !safeKeyCode(code) || ![0, 1].includes(action) || Number(t) < lastT) {
      diagnostics.droppedInputEvents++; continue;
    }
    lastT = Number(t);
    events.push([Number(t), Math.trunc(Number(at)), code, action]);
  }

  const samples: any[] = [];
  lastT = -1;
  for (const s of cap(value.samples, 360)) {
    if (!Array.isArray(s) || (value.version >= 2 ? s.length !== 10 : s.length !== 9)) { diagnostics.droppedSamples++; continue; }
    const [t, at, x, y, z, score, coins, tiles, speed, heldKeys] = s;
    if (!safeT(t) || !safeAt(at) || Number(t) < lastT ||
        ![x, y, z, speed].every(n => typeof n === "number" && Number.isFinite(n) && Math.abs(n) <= 100000) ||
        ![score, coins, tiles].every(n => Number.isSafeInteger(n) && n >= 0)) {
      diagnostics.droppedSamples++; continue;
    }
    lastT = Number(t);
    if (value.version >= 2) {
      const keys = Array.isArray(heldKeys) ? heldKeys.filter(safeKeyCode).slice(0, 12) : [];
      if (!Array.isArray(heldKeys) || keys.length !== heldKeys.length) diagnostics.droppedOptionalFields++;
      samples.push([Number(t), Math.trunc(Number(at)), x, y, z, score, coins, tiles, speed, [...new Set(keys)]]);
    } else {
      samples.push([Number(t), Math.trunc(Number(at)), x, y, z, score, coins, tiles, speed]);
    }
  }

  const inputSkips = Array.isArray(value.skips) ? value.skips : [];
  const inputPowerups = Array.isArray(value.powerups) ? value.powerups : [];
  const inputActions = Array.isArray(value.actions) ? value.actions : [];
  const skips: any[] = [];
  for (const item of cap(inputSkips, 2000)) {
    const tile = Number(item?.tile), count = Number(item?.count), t = Number(item?.t), at = Number(item?.at);
    if (!Number.isInteger(tile) || tile < 0 || tile > 2_000_000 || !Number.isInteger(count) || count < 1 || count > 2_000_000 ||
        !safeT(t) || !safeAt(at)) { diagnostics.droppedSkips++; continue; }
    skips.push({ tile, count, t, at: Math.trunc(at) });
  }

  const powerups: any[] = [];
  for (const item of cap(inputPowerups, 500)) {
    const tile = Number(item?.tile), t = Number(item?.t), at = Number(item?.at);
    if (!Number.isInteger(tile) || tile < -1 || tile > 2_000_000 || typeof item?.id !== "string" || !allowedPowerups.has(item.id) ||
        !safeT(t) || !safeAt(at)) { diagnostics.droppedPowerups++; continue; }
    powerups.push({ tile, id: item.id, t, at: Math.trunc(at) });
  }

  const actions: any[] = [];
  for (const item of cap(inputActions, 5000)) {
    const type = item?.type, t = Number(item?.t), at = Number(item?.at);
    if (typeof type !== "string" || !allowedActions.has(type) || !safeT(t) || !safeAt(at)) {
      diagnostics.droppedActions++; continue;
    }
    const safe: any = { type, t, at: Math.trunc(at) };
    let invalid = false;
    const integerField = (key: string, min: number, max: number) => {
      if (item[key] === undefined) return;
      const v = Number(item[key]);
      if (!Number.isInteger(v) || v < min || v > max) { invalid = true; return; }
      safe[key] = v;
    };
    const finiteField = (key: string, min: number, max: number) => {
      if (item[key] === undefined) return;
      const v = Number(item[key]);
      if (!Number.isFinite(v) || v < min || v > max) { invalid = true; return; }
      safe[key] = v;
    };
    integerField("tile", -1, 2_000_000);
    integerField("lane", -1, 10);
    integerField("playerLane", -1, 10);
    finiteField("offsetX", -10, 10);
    for (const axis of ["x", "y", "z"]) finiteField(axis, -100000, 100000);
    if (item.id !== undefined) {
      if (typeof item.id !== "string" || !allowedPowerups.has(item.id)) invalid = true;
      else safe.id = item.id;
    }
    integerField("count", 1, 2_000_000);
    finiteField("amount", 0, 10000);
    integerField("score", 0, 500000);
    finiteField("coins", 0, 10000);
    integerField("tilesLanded", 0, 2_000_000);
    finiteField("speed", 0, 100000);
    finiteField("duration", 0, 3600);
    integerField("remainingInstances", 0, 100);
    integerField("chargesBefore", 0, 3);
    integerField("chargesAfter", 0, 3);
    if (item.collectedAt !== undefined) {
      if (!safeAt(item.collectedAt)) invalid = true;
      else safe.collectedAt = Math.trunc(item.collectedAt);
    }
    if (item.reason !== undefined) {
      if (item.reason !== "duration_elapsed") diagnostics.droppedOptionalFields++;
      else safe.reason = item.reason;
    }
    if (item.source !== undefined) {
      if (!sourceAllowed.has(item.source)) diagnostics.droppedOptionalFields++;
      else safe.source = item.source;
    }
    if (invalid) { diagnostics.droppedActions++; continue; }
    actions.push(safe);
  }

  diagnostics.inputEventsAccepted = events.length;
  diagnostics.samplesAccepted = samples.length;
  diagnostics.actionsAccepted = actions.length;
  diagnostics.skipsAccepted = skips.length;
  diagnostics.powerupsAccepted = powerups.length;
  diagnostics.sanitized = diagnostics.droppedInputEvents + diagnostics.droppedSamples + diagnostics.droppedActions +
    diagnostics.droppedSkips + diagnostics.droppedPowerups + diagnostics.droppedOptionalFields + diagnostics.cappedRecords > 0;

  const n = (v: unknown, max: number) => { const x = Number(v); return Number.isFinite(x) ? Math.max(0, Math.min(max, x)) : 0; };
  const clientDate = (v: unknown) => typeof v === "string" && v.length <= 64 ? v : null;
  const runSummary = {
    seed: Number.isSafeInteger(run.seed) ? run.seed : null,
    difficulty: run.difficulty, score: n(run.score, 500000), elapsed: n(run.elapsed, 21600),
    tilesLanded: n(run.tilesLanded, 2000000), tilesPassed: n(run.tilesPassed, 2500000),
    totalCoins: n(run.totalCoins ?? run.coinsCollected, 10000),
    coinsFromTiles: n(run.coinsFromTiles, 10000), coinsFromSkips: n(run.coinsFromSkips, 10000),
    coinsFromMilestones: n(run.coinsFromMilestones, 10000), coinsFromHyperdrive: n(run.coinsFromHyperdrive, 10000),
    coinsFromFrenzy: n(run.coinsFromFrenzy, 10000), coinsFromCoinHeaven: n(run.coinsFromCoinHeaven, 10000), skipXp: n(run.skipXp, 100000),
    maxSpeed: n(run.maxSpeed, 100), powerupsCollected: n(run.powerupsCollected, 10000),
    powerups: Array.isArray(run.powerups) ? run.powerups.slice(0, 500).map((item: any) => ({ tile: item?.tile, id: item?.id, t: item?.t, at: item?.at })) : [],
    skips: Array.isArray(run.skips) ? run.skips.slice(0, 2000).map((item: any) => ({ tile: item?.tile, count: item?.count, t: item?.t, at: item?.at })) : [],
    scoreEventCaptureVersion: n(run.scoreEventCaptureVersion, 10),
    scoreEventCaptureTruncated: run.scoreEventCaptureTruncated === true,
    scoreEvents: Array.isArray(run.scoreEvents) ? run.scoreEvents.slice(0, 2000).map((item: any) => ({
      type: item?.type, tile: item?.tile, count: item?.count, coinHeaven: item?.coinHeaven,
      basePoints: item?.basePoints, multiplier: item?.multiplier, points: item?.points, t: item?.t,
    })) : [],
    boostsUsed: n(run.boostsUsed, 100000), jumpsUsed: n(run.jumpsUsed, 1000000),
    startedAtClient: clientDate(run.startedAtClient), endedAtClient: clientDate(run.endedAtClient),
    serverRunStartedAt: new Date(started).toISOString(),
    serverRunValidatedAt: validatedAt, serverRewardProcessedAt: processedAt,
  };
  return {
    safe: {
      version: value.version,
      clock_basis: "client_device_clock_untrusted; elapsed_offsets_are_client_reported",
      captured_at_client: Number.isSafeInteger(value.capturedAt) ? Math.trunc(value.capturedAt) : null,
      server_received_at: new Date().toISOString(),
      run_summary: runSummary,
      events, samples, actions, skips, powerups,
      truncated: value.truncated === true || diagnostics.sanitized,
      capture_diagnostics: diagnostics,
    },
    reason: null,
  };
}

Deno.serve(async (req) => {
  const options = preflight(req);
  if (options) return options;
  if (req.method !== "POST") return errorResponse(req, "Method not allowed.", 405);
  const versionBlock = await enforceClientBuild(req);
  if (versionBlock) return versionBlock;
  if (!(await enforceIpLimit(req, "leaderboard-submit-ip", 30, 3600))) return errorResponse(req, "Too many leaderboard submissions from this network.", 429);
  const auth = await authenticate(req);
  if (auth.ok === false) return errorResponse(req, auth.error, auth.status);
  if (!(await enforceUserLimit(req, auth.username, "leaderboard-submit", 3, 10, 3600))) return errorResponse(req, "Leaderboard submission limit reached. Try again later.", 429);
  // Opt-in run evidence can include a bounded input stream and per-second samples.
  const parsed = await readJson(req, 1024 * 1024);
  if (parsed.error) return errorResponse(req, parsed.error, 400);
  const { run, evidence, consent } = parsed.data;
  if (!run || typeof run.runId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(run.runId) ||
      run.runTicketId !== run.runId || consent?.accepted !== true || consent?.version !== CONSENT_VERSION) {
    return errorResponse(req, "The run, ticket, or review consent is invalid.", 400);
  }

  const { data: validated, error: validatedErr } = await supabase.from("player_validated_runs")
    .select("run_id,username,difficulty,score,elapsed,coins_collected,tiles_landed,boosts_used,jumps_used,powerups_collected,validated_at,validation_facts")
    .eq("run_id", run.runId).eq("username", auth.username).maybeSingle();
  if (validatedErr || !validated) return errorResponse(req, "This run has not been successfully validated by the reward service. Sync the run first.", 409);
  const { data: processed, error: processedErr } = await supabase.from("player_processed_runs")
    .select("run_id,processed_at").eq("username", auth.username).eq("run_id", run.runId).maybeSingle();
  if (processedErr || !processed) return errorResponse(req, "The server has not recorded this completed run yet. Please retry after run sync.", 409);
  const { data: ticket, error: ticketErr } = await supabase.from("player_run_tickets")
    .select("difficulty,started_at,consumed_at,expires_at,speed_milestone_tiles").eq("username", auth.username).eq("run_id", run.runId).maybeSingle();
  if (ticketErr || !ticket || !ticket.consumed_at || ticket.difficulty !== validated.difficulty) return errorResponse(req, "The run ticket could not be verified.", 409);
  const elapsed = Number(validated.elapsed);
  const evidenceResult = validEvidence(evidence, ticket.started_at, elapsed, run, validated.validated_at, processed.processed_at);
  if (!evidenceResult?.safe) {
    return jsonResponse(req, { ok: false, error: "Gameplay review data has an invalid top-level structure.", diagnostic: evidenceResult?.reason || "Evidence could not be normalized." }, 400);
  }
  const safeEvidence = evidenceResult.safe;

  const score = Number(validated.score);
  const difficulty = validated.difficulty;
  const coins = Number(validated.coins_collected);
  const categories = [difficulty];
  if (difficulty === "easy" && coins === 0) categories.push("coinless_easy");
  const eligible = categories.filter(category => score > THRESHOLDS[category]);
  if (!eligible.length) return errorResponse(req, "This score does not meet the leaderboard minimum.", 400);
  if (run.difficulty !== difficulty || Number(run.score) !== score ||
      Number(run.coinsCollected ?? run.totalCoins) !== coins ||
      Math.abs(Number(run.elapsed) - elapsed) > 1 ||
      Number(run.tilesLanded) !== Number(validated.tiles_landed) ||
      Number(run.boostsUsed || 0) !== Number(validated.boosts_used || 0) ||
      Number(run.jumpsUsed || 0) !== Number(validated.jumps_used || 0) ||
      Number(run.powerupsCollected || 0) !== Number(validated.powerups_collected || 0)) {
    return errorResponse(req, "The submitted run summary does not match the server-validated run.", 400);
  }
  const validationFacts = validated.validation_facts && typeof validated.validation_facts === "object"
    ? validated.validation_facts : {};
  const serverSubmission = validationFacts.submitted && typeof validationFacts.submitted === "object"
    ? validationFacts.submitted : null;
  const serverCoinBreakdown = validationFacts.coinBreakdown && typeof validationFacts.coinBreakdown === "object"
    ? validationFacts.coinBreakdown : null;
  if (serverSubmission && Object.keys(serverSubmission).length) {
    if ((serverCoinBreakdown && ["coinsFromTiles", "coinsFromSkips", "coinsFromMilestones", "coinsFromHyperdrive", "coinsFromFrenzy", "coinsFromCoinHeaven"]
          .some(field => Math.abs(Number(run[field] || 0) - Number(serverCoinBreakdown[field] || 0)) > 0.001)) ||
        (serverSubmission.maxSpeed !== undefined && Math.abs(Number(run.maxSpeed || 15) - Number(serverSubmission.maxSpeed)) > 0.001) ||
        (serverSubmission.seed !== null && serverSubmission.seed !== undefined && run.seed !== serverSubmission.seed)) {
      return errorResponse(req, "The submitted reward breakdown does not match the server-validated run.", 400);
    }
    const sameLog = (a: any, b: any, keys: string[]) => Array.isArray(a) && Array.isArray(b) && a.length === b.length &&
      a.every((item, index) => keys.every(key => item?.[key] === b[index]?.[key]));
    if ((Array.isArray(validationFacts.powerups) && !sameLog(run.powerups || [], validationFacts.powerups, ["tile", "id"])) ||
        (Array.isArray(validationFacts.skips) && !sameLog(run.skips || [], validationFacts.skips, ["tile", "count"])) ||
        ((Number(serverSubmission.scoreEventCaptureVersion) >= 1 || serverSubmission.scoreEventCaptureTruncated === true) &&
          (Number(run.scoreEventCaptureVersion || 0) !== Number(serverSubmission.scoreEventCaptureVersion || 0) ||
           Boolean(run.scoreEventCaptureTruncated) !== Boolean(serverSubmission.scoreEventCaptureTruncated) ||
           !sameLog(run.scoreEvents || [], validationFacts.scoreEvents || [], ["type", "tile", "count", "coinHeaven", "basePoints", "multiplier", "points", "t"])))) {
      return errorResponse(req, "The submitted skip, power-up, or score-event records do not match the server-validated run.", 400);
    }
  }
  const submittedAt = new Date(); // authoritative server receipt timestamp
  const evidenceRow = {
    run_id: run.runId, username: auth.username, evidence: safeEvidence,
    consent_version: CONSENT_VERSION, consented_at: submittedAt.toISOString(),
    submitted_at: submittedAt.toISOString(), expires_at: new Date(submittedAt.getTime() + 90 * 86400_000).toISOString(),
  };
  // Never overwrite evidence after the first accepted submission for a run.
  const { error: evidenceError } = await supabase.from("leaderboard_evidence").insert(evidenceRow);
  if (evidenceError && evidenceError.code !== "23505") {
    console.error("Could not store private leaderboard evidence:", evidenceError.message);
    return errorResponse(req, "Could not store the private review evidence. Please retry.", 500);
  }
  if (evidenceError?.code === "23505") {
    const { data: existingEvidence, error: existingError } = await supabase.from("leaderboard_evidence")
      .select("run_id").eq("run_id", run.runId).eq("username", auth.username).maybeSingle();
    if (existingError || !existingEvidence) return errorResponse(req, "Existing review evidence could not be verified.", 409);
    // Idempotent retry: retain the original evidence record and timestamp.
  }
  // Only the seed previously captured by save-rewards is eligible for
  // publication. Never trust a seed supplied only to this review endpoint.
  const validatedSeed = Number.isSafeInteger(serverSubmission?.seed) &&
    serverSubmission.seed >= 1 && serverSubmission.seed <= 2147483647
    ? serverSubmission.seed : null;
  const rows = eligible.map(category => ({
    run_id: run.runId, username: auth.username, category, difficulty, score,
    seed: validatedSeed,
    submitted_at: submittedAt.toISOString(), review_status: "pending",
  }));
  const { error: entryError } = await supabase.from("leaderboard_entries").upsert(rows, { onConflict: "run_id,category", ignoreDuplicates: true });
  if (entryError) {
    console.error("Could not create leaderboard entries:", entryError.message);
    return errorResponse(req, "Evidence was stored, but leaderboard entries could not be created. Please retry.", 500);
  }
  return jsonResponse(req, { ok: true, status: "pending_review", categories: eligible, score, submittedAt: new Date().toISOString() }, 201);
});
