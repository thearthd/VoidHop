// VoidHop functions use custom opaque sessions via x-voidhop-session, not Supabase Auth JWTs.
// The Supabase gateway verify_jwt check is intentionally disabled in config.toml;
// every protected handler must call authenticate() before reading or changing player data.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL");
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
const RATE_LIMIT_PEPPER = Deno.env.get("RATE_LIMIT_PEPPER");

if (!SUPABASE_URL || !SERVICE_ROLE_KEY || !RATE_LIMIT_PEPPER || RATE_LIMIT_PEPPER.length < 32) {
  throw new Error("Missing required Supabase secrets or RATE_LIMIT_PEPPER is shorter than 32 characters.");
}

export const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
});

const encoder = new TextEncoder();
const MAX_BODY_BYTES = 128 * 1024;

export function corsHeaders(_req: Request): Record<string, string> {
  // VoidHop uses opaque x-voidhop-session tokens rather than cookies.
  // Wildcard CORS is safe here because browser origin is not an authentication
  // factor; every protected operation still authenticates and authorizes the
  // session on the server, and mutation endpoints enforce the client build.
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type, x-voidhop-session, x-voidhop-client-build",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Max-Age": "600",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
  };
}

export function preflight(req: Request): Response | null {
  if (req.method !== "OPTIONS") return null;
  return new Response(null, { status: 204, headers: corsHeaders(req) });
}

export function jsonResponse(req: Request, data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders(req), "Content-Type": "application/json; charset=utf-8" },
  });
}

export function errorResponse(req: Request, message: string, status = 400): Response {
  return jsonResponse(req, { ok: false, error: message }, status);
}

// Every mutation endpoint calls this before writing any player/game data.
// The database policy is authoritative; if it cannot be read, writes fail
// closed rather than allowing an outdated build to bypass the rollout gate.
export async function enforceClientBuild(req: Request): Promise<Response | null> {
  const rawBuild = req.headers.get("x-voidhop-client-build") || "0";
  const clientBuild = /^\d{1,8}$/.test(rawBuild) ? Number(rawBuild) : 0;
  const { data, error } = await supabase.from("voidhop_app_version_policy")
    .select("current_build,required_build,enforcement_at,release_label")
    .eq("policy_id", 1).maybeSingle();

  if (error || !data) {
    console.error("[version-gate] Could not load the required client build:", error?.code, error?.message);
    return jsonResponse(req, {
      ok: false, code: "VERSION_POLICY_UNAVAILABLE",
      error: "The game version policy is temporarily unavailable. Database changes are paused for safety; try again shortly.",
    }, 503);
  }

  const requiredBuild = Math.max(1, Math.floor(Number(data.required_build) || 1));
  const currentBuild = Math.max(requiredBuild, Math.floor(Number(data.current_build) || requiredBuild));
  const enforcementAt = Date.parse(String(data.enforcement_at || ""));
  if (!Number.isFinite(enforcementAt)) {
    return jsonResponse(req, { ok: false, code: "VERSION_POLICY_INVALID", error: "The game version policy is not configured correctly. Writes are paused." }, 503);
  }

  if (clientBuild < requiredBuild && Date.now() >= enforcementAt) {
    return jsonResponse(req, {
      ok: false, code: "CLIENT_UPDATE_REQUIRED",
      error: `VoidHop has updated. Please reload the game to version ${currentBuild} before saving or submitting runs.`,
      clientBuild, currentBuild, requiredBuild, enforcementAt: new Date(enforcementAt).toISOString(),
    }, 426);
  }
  return null;
}

export async function readJson(req: Request, maxBytes = MAX_BODY_BYTES): Promise<{ data: any | null; error: string | null }> {
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 1024 || maxBytes > 1024 * 1024) maxBytes = MAX_BODY_BYTES;
  const headerLength = Number(req.headers.get("content-length") || 0);
  if (Number.isFinite(headerLength) && headerLength > maxBytes) {
    return { data: null, error: "Request is too large." };
  }

  // Count bytes while streaming. Request.text() buffers the full body before
  // checking its size, which leaves chunked/unknown-length requests able to
  // consume unbounded memory before the limit is applied.
  if (!req.body) return { data: null, error: "Request body is required." };
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        return { data: null, error: "Request is too large." };
      }
      chunks.push(value);
    }
  } catch {
    return { data: null, error: "Could not read request body." };
  }
  if (!total) return { data: null, error: "Request body is required." };
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  try {
    const raw = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return { data: null, error: "Invalid request body." };
    }
    return { data: parsed, error: null };
  } catch {
    return { data: null, error: "Invalid JSON." };
  }
}

export function isPlainObject(value: unknown): value is Record<string, any> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

export function safeSaveDataForClient(raw: unknown): Record<string, any> {
  const source = isPlainObject(raw) ? raw : {};
  const number = (value: unknown, min: number, max: number, fallback = 0) => {
    const n = typeof value === "number" ? value : Number(value);
    return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
  };
  const integer = (value: unknown, min: number, max: number, fallback = 0) =>
    Math.floor(number(value, min, max, fallback));
  const stringList = (value: unknown, max = 2000): string[] => {
    if (!Array.isArray(value)) return [];
    return [...new Set(value.filter((v) => typeof v === "string" && /^[a-z0-9_:-]{1,80}$/i.test(v)))].slice(0, max);
  };

  // Construct a response from a strict field allowlist. Do not echo unknown
  // legacy JSON back to the browser: older versions allowed arbitrary nested
  // save objects, which could later be interpolated into HTML or CSS.
  const save: Record<string, any> = {
    coins: number(source.coins, 0, 9_999_999),
    fragments: number(source.fragments, 0, 9_999_999),
    xp: number(source.xp, 0, 9_999),
    level: integer(source.level, 1, 9_999, 1),
    totalRuns: integer(source.totalRuns, 0, 1_000_000_000),
    totalTiles: integer(source.totalTiles, 0, 1_000_000_000_000),
    highScore: integer(source.highScore, 0, 500_000),
    coinlessHighScoreEasy: integer(source.coinlessHighScoreEasy, 0, 500_000),
    bpLevel: integer(source.bpLevel, 0, 50),
    bpClaimed: Array.isArray(source.bpClaimed)
      ? [...new Set(source.bpClaimed.map((v: unknown) => Number(v))
          .filter((v: number) => Number.isInteger(v) && v >= 1 && v <= 50))]
      : [],
    ownedBalls: stringList(source.ownedBalls),
    ownedTileBundles: stringList(source.ownedTileBundles),
    ownedSongs: stringList(source.ownedSongs),
    ownedBadges: stringList(source.ownedBadges),
    unlockedBadges: stringList(source.unlockedBadges),
    difficulty: ["easy", "medium", "hard"].includes(String(source.difficulty)) ? source.difficulty : "medium",
    lowDetail: source.lowDetail === true,
    hasSeenTutorial: source.hasSeenTutorial === true,
    camAngle: number(source.camAngle, -60, 60, -18),
    cameraFov: number(source.cameraFov, 30, 110, 60),
    cameraHeight: number(source.cameraHeight, -100, 100, 6),
    camYFollow: number(source.camYFollow, -10, 10, 1),
    camXFollow: number(source.camXFollow, 0, 1, 0.3),
    sfxVolume: number(source.sfxVolume, 0, 1, 0.7),
    musicVolume: number(source.musicVolume, 0, 1, 0.6),
    saveVersion: integer(source.saveVersion, 0, 1000, 0),
  };

  const highScores = isPlainObject(source.highScores) ? source.highScores : {};
  save.highScores = {
    easy: integer(highScores.easy, 0, 500_000),
    medium: integer(highScores.medium, 0, 500_000),
    hard: integer(highScores.hard, 0, 500_000),
  };

  const stats = isPlainObject(source.stats) ? source.stats : {};
  save.stats = {
    totalPowerups: integer(stats.totalPowerups, 0, 1_000_000_000),
    lifetimeCoins: number(stats.lifetimeCoins, 0, 1_000_000_000_000),
    totalBoosts: integer(stats.totalBoosts, 0, 1_000_000_000),
    totalJumps: integer(stats.totalJumps, 0, 1_000_000_000),
    maxSpeed: number(stats.maxSpeed, 0, 100),
  };

  const graphics = isPlainObject(source.graphics) ? source.graphics : {};
  const graphicFlags = [
    "fog", "platformLight", "skybox", "particles", "stars", "rimLight", "edgeGlow",
    "cameraFrame", "models", "showFps", "menuSpectrum",
  ];
  const safeGraphics: Record<string, any> = {};
  for (const key of graphicFlags) {
    if (typeof graphics[key] === "boolean") safeGraphics[key] = graphics[key];
  }
  const graphicNumbers: Record<string, [number, number]> = {
    spectrumBars: [16, 64], spectrumIntensity: [1, 10], spectrumOpacity: [0.01, 1],
    spectrumXOffset: [-20, 20], spectrumSpacing: [0.2, 1], spectrumBarWidth: [0.05, 1],
    spectrumFps: [1, 60],
  };
  for (const [key, [min, max]] of Object.entries(graphicNumbers)) {
    if (graphics[key] !== undefined) safeGraphics[key] = number(graphics[key], min, max, min);
  }
  save.graphics = safeGraphics;

  const controls = isPlainObject(source.controls) ? source.controls : {};
  const safeControls: Record<string, string> = {};
  for (const key of ["left", "right", "jump", "boost", "slam", "restart"]) {
    const value = controls[key];
    if (typeof value === "string" && /^[A-Za-z][A-Za-z0-9]{0,23}$/.test(value)) safeControls[key] = value;
  }
  save.controls = safeControls;

  const mobile = isPlainObject(source.mobile) ? source.mobile : {};
  save.mobile = {
    enabled: typeof mobile.enabled === "boolean" ? mobile.enabled : true,
    boostMode: mobile.boostMode === "doubleTap" ? "doubleTap" : "button",
    boostX: number(mobile.boostX, 0.08, 0.92, 0.86),
    boostY: number(mobile.boostY, 0.08, 0.92, 0.82),
  };

  // Only coordinate slots are persisted. In particular, drop legacy popupSize
  // and arbitrary style strings before they can reach CSS template literals.
  const pcFallback: Record<string, { x: number; y: number }> = {
    scoreHud: { x: 0.06, y: 0.08 }, coinHud: { x: 0.50, y: 0.06 }, boost: { x: 0.50, y: 0.92 },
    voidMult: { x: 0.50, y: 0.80 }, popup: { x: 0.50, y: 0.50 }, powerupReel: { x: 0.50, y: 0.18 }, powerupCountdown: { x: 0.06, y: 0.75 },
  };
  const mobileFallback: Record<string, { x: number; y: number }> = {
    scoreHud: { x: 0.07, y: 0.06 }, coinHud: { x: 0.70, y: 0.06 }, boost: { x: 0.50, y: 0.91 },
    voidMult: { x: 0.50, y: 0.15 }, popup: { x: 0.50, y: 0.48 }, powerupReel: { x: 0.50, y: 0.23 }, powerupCountdown: { x: 0.07, y: 0.72 },
    mobileBoost: { x: number(mobile.boostX, 0.08, 0.92, 0.86), y: number(mobile.boostY, 0.08, 0.92, 0.82) },
    pauseButton: { x: 0.91, y: 0.065 },
  };
  const cleanHudProfile = (profile: unknown, fallback: Record<string, { x: number; y: number }>) => {
    const hud = isPlainObject(profile) ? profile : {};
    const clean: Record<string, { x: number; y: number }> = {};
    for (const slot of Object.keys(fallback)) {
      const pos = hud[slot];
      clean[slot] = isPlainObject(pos)
        ? { x: number(pos.x, -0.25, 1.25, fallback[slot].x), y: number(pos.y, -0.25, 1.25, fallback[slot].y) }
        : { ...fallback[slot] };
    }
    return clean;
  };
  const rawHudLayouts = isPlainObject(source.hudLayouts) ? source.hudLayouts : {};
  const safeHud = cleanHudProfile(rawHudLayouts.pc || source.hudLayout, pcFallback);
  save.hudLayout = safeHud; // legacy PC alias retained for older clients
  save.hudLayouts = {
    pc: safeHud,
    mobile: cleanHudProfile(rawHudLayouts.mobile, mobileFallback),
  };

  const equipped = isPlainObject(source.equipped) ? source.equipped : {};
  const equipRules: Record<string, { owned: string[]; starter: string }> = {
    ball_skin: { owned: save.ownedBalls, starter: "voidball" },
    platform_bundle: { owned: save.ownedTileBundles, starter: "voidtilebundle" },
    menu_song: { owned: save.ownedSongs, starter: "voidhopmenusong1" },
  };
  const safeEquipped: Record<string, string> = {};
  for (const [slot, rule] of Object.entries(equipRules)) {
    const candidate = slot === "ball_skin" && typeof equipped[slot] !== "string"
      ? source.equippedSkin : equipped[slot];
    if (typeof candidate === "string" && /^[a-z0-9_:-]{1,80}$/i.test(candidate) &&
        (candidate === rule.starter || rule.owned.includes(candidate))) {
      safeEquipped[slot] = candidate;
    } else {
      safeEquipped[slot] = rule.starter;
    }
  }
  save.equipped = safeEquipped;
  save.equippedSkin = safeEquipped.ball_skin;

  // Quest text and icons are rebuilt from shipped templates. Only progress can
  // survive the legacy record, and all numeric values are clamped.
  if (isPlainObject(source.quests) && Array.isArray(source.quests.list)) {
    const templates: Record<string, { type: string; targets: number[]; fallback: number }> = {
      quest_score: { type: "score", targets: [2000, 3000, 4000, 5000], fallback: 2000 },
      quest_powerups: { type: "powerups", targets: [10, 15, 20, 25, 30], fallback: 10 },
      quest_coins: { type: "coins", targets: [50, 75, 100, 125, 150], fallback: 50 },
    };
    const oldList = source.quests.list;
    const dayKey = typeof source.quests.dayKey === "string" && /^\d{1,16}$/.test(source.quests.dayKey)
      ? source.quests.dayKey : "";
    save.quests = {
      dayKey,
      list: Object.entries(templates).map(([id, def]) => {
        const old = oldList.find((entry: any) => isPlainObject(entry) && entry.id === id) || {};
        const target = def.targets.includes(old.target) ? old.target : def.fallback;
        const oldProgress = number(old.progress, 0, target);
        const progress = Math.min(target, oldProgress);
        const completed = old.completed === true && progress >= target;
        return { id, type: def.type, target, progress, completed, xpClaimed: completed };
      }),
    };
  } else {
    save.quests = null;
  }

  // Recovery material, transient client queues and unknown keys are never
  // returned, even if an old save row contains them.
  return save;
}

export function finiteNumber(value: unknown, min: number, max: number): number | null {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n) || n < min || n > max) return null;
  return n;
}

export function getClientIp(req: Request): string {
  // This project calls the hosted *.supabase.co endpoint, which is fronted by
  // Cloudflare. Trust only CF-Connecting-IP, which Cloudflare overwrites from
  // the connecting socket. Do not fall back to X-Forwarded-For: callers can
  // prepend forged values, and the right-most value can be an internal proxy.
  // A missing header deliberately maps to one shared "unknown" bucket instead
  // of trusting an attacker-controlled fallback and making IP limits bypassable.
  const cfIp = req.headers.get("cf-connecting-ip")?.trim() || "";
  if (!cfIp || cfIp.length > 96 || cfIp.includes(",") || /[\s\r\n]/.test(cfIp)) return "unknown";
  return cfIp;
}

export async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(value));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function rateKey(scope: string, subject: string): Promise<string> {
  return await sha256Hex(`${RATE_LIMIT_PEPPER}|${scope}|${subject}`);
}

async function consume(key: string, limit: number, windowSeconds: number): Promise<boolean> {
  const { data, error } = await supabase.rpc("voidhop_consume_rate_limit", {
    p_key_hash: key,
    p_limit: limit,
    p_window_seconds: windowSeconds,
  });
  if (error) {
    console.error("Rate-limit RPC failed:", error.message);
    // Fail closed: an unavailable limiter must not silently disable abuse controls.
    return false;
  }
  return data === true;
}

export async function enforceIpLimit(
  req: Request,
  scope: string,
  limit: number,
  windowSeconds: number,
): Promise<boolean> {
  const ip = getClientIp(req);
  return await consume(await rateKey(`${scope}:ip`, ip), limit, windowSeconds);
}

export async function enforceUserLimit(
  req: Request,
  username: string,
  scope: string,
  accountLimit: number,
  ipLimit: number,
  windowSeconds: number,
): Promise<boolean> {
  const ip = getClientIp(req);
  const user = username.trim().toLowerCase();
  const [byIp, byUser] = await Promise.all([
    consume(await rateKey(`${scope}:ip`, ip), ipLimit, windowSeconds),
    consume(await rateKey(`${scope}:user`, user), accountLimit, windowSeconds),
  ]);
  return byIp && byUser;
}

export async function authenticate(req: Request): Promise<
  { ok: true; username: string; tokenHash: string } |
  { ok: false; status: number; error: string }
> {
  const token = req.headers.get("x-voidhop-session") || "";
  if (token.length < 40 || token.length > 200) {
    return { ok: false, status: 401, error: "Your session has expired. Please sign in again." };
  }

  const tokenHash = await sha256Hex(token);
  const { data, error } = await supabase
    .from("player_sessions")
    .select("username, expires_at")
    .eq("token_hash", tokenHash)
    .gt("expires_at", new Date().toISOString())
    .maybeSingle();

  if (error || !data?.username) {
    return { ok: false, status: 401, error: "Your session has expired. Please sign in again." };
  }
  return { ok: true, username: data.username, tokenHash };
}

export async function loadPlayer(username: string, columns = "save_data, updated_at") {
  return await supabase.from("player_data").select(columns).eq("username", username).maybeSingle();
}

export const MAX_BODY_BYTES_LIMIT = MAX_BODY_BYTES;
