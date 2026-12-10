import {
  authenticate, errorResponse, enforceIpLimit, enforceUserLimit, finiteNumber, isPlainObject,
  jsonResponse, preflight, readJson, safeSaveDataForClient, supabase, enforceClientBuild,
} from "../_shared/security.ts";

const ALLOWED_SETTINGS = new Set([
  "controls", "graphics", "hudLayout", "hudLayouts", "mobile", "camAngle", "cameraFov", "cameraHeight",
  "camYFollow", "camXFollow", "lowDetail", "sfxVolume", "musicVolume", "difficulty",
  "equipped", "equippedSkin", "hasSeenTutorial", "saveVersion",
]);
const STARTER_OWNERSHIP: Record<string, { key: string; starter: string }> = {
  ball_skin: { key: "ownedBalls", starter: "voidball" },
  platform_bundle: { key: "ownedTileBundles", starter: "voidtilebundle" },
  menu_song: { key: "ownedSongs", starter: "voidhopmenusong1" },
};

function cleanSmallObject(value: unknown, maxBytes: number): Record<string, any> | null {
  if (!isPlainObject(value)) return null;
  try {
    const json = JSON.stringify(value);
    if (new TextEncoder().encode(json).length > maxBytes) return null;
    const copy = JSON.parse(json);
    // Avoid prototype-like keys being carried into profile data.
    const removeUnsafe = (obj: any, depth: number) => {
      if (!obj || typeof obj !== "object" || depth > 5) return;
      for (const key of Object.keys(obj)) {
        if (key === "__proto__" || key === "prototype" || key === "constructor") delete obj[key];
        else removeUnsafe(obj[key], depth + 1);
      }
    };
    removeUnsafe(copy, 0);
    return copy;
  } catch {
    return null;
  }
}

function sanitizeSettings(input: unknown, current: Record<string, any>) {
  if (!isPlainObject(input)) return { error: "Settings must be an object." } as const;
  const patch: Record<string, any> = {};
  for (const [key, value] of Object.entries(input)) {
    if (!ALLOWED_SETTINGS.has(key)) continue;
    if (key === "controls") {
      const obj = cleanSmallObject(value, 4_000);
      if (obj) {
        const clean: Record<string, string> = {};
        for (const control of ["left", "right", "jump", "boost", "slam", "restart"]) {
          const code = obj[control];
          if (typeof code === "string" && /^[A-Za-z][A-Za-z0-9]{0,23}$/.test(code)) clean[control] = code;
        }
        patch.controls = clean;
      }
    } else if (key === "graphics") {
      const obj = cleanSmallObject(value, 4_000);
      if (obj) {
        const clean: Record<string, any> = {};
        for (const k of ["fog", "platformLight", "skybox", "particles", "stars", "rimLight", "edgeGlow", "cameraFrame", "models", "showFps", "menuSpectrum"]) {
          if (typeof obj[k] === "boolean") clean[k] = obj[k];
        }
        const numericGraphics: Record<string, [number, number]> = {
          spectrumBars: [16, 64], spectrumIntensity: [1, 10], spectrumOpacity: [0.01, 1],
          spectrumXOffset: [-20, 20], spectrumSpacing: [0.2, 1], spectrumBarWidth: [0.05, 1],
          spectrumFps: [1, 60],
        };
        for (const [k, [min, max]] of Object.entries(numericGraphics)) {
          const n = finiteNumber(obj[k], min, max);
          if (n !== null) clean[k] = k === "spectrumBars" || k === "spectrumFps" ? Math.floor(n) : n;
        }
        patch.graphics = clean;
      }
    } else if (key === "hudLayout") {
      const obj = cleanSmallObject(value, 8_000);
      if (obj) {
        const clean: Record<string, { x: number; y: number }> = {};
        for (const [slot, pos] of Object.entries(obj)) {
          if (!/^[a-zA-Z0-9_-]{1,32}$/.test(slot) || !isPlainObject(pos)) continue;
          const x = finiteNumber(pos.x, -0.25, 1.25);
          const y = finiteNumber(pos.y, -0.25, 1.25);
          if (x !== null && y !== null) clean[slot] = { x, y };
        }
        patch.hudLayout = clean;
      }
    } else if (key === "hudLayouts") {
      const obj = cleanSmallObject(value, 16_000);
      if (obj) {
        const allowedSlots = ["scoreHud", "coinHud", "boost", "voidMult", "popup", "powerupReel", "powerupCountdown", "mobileBoost", "pauseButton"];
        const cleanProfile = (profile: unknown) => {
          if (!isPlainObject(profile)) return null;
          const clean: Record<string, { x: number; y: number }> = {};
          for (const slot of allowedSlots) {
            const pos = profile[slot];
            if (!isPlainObject(pos)) continue;
            const x = finiteNumber(pos.x, -0.25, 1.25);
            const y = finiteNumber(pos.y, -0.25, 1.25);
            if (x !== null && y !== null) clean[slot] = { x, y };
          }
          return clean;
        };
        const pc = cleanProfile(obj.pc);
        const mobile = cleanProfile(obj.mobile);
        if (pc || mobile) patch.hudLayouts = { ...(pc ? { pc } : {}), ...(mobile ? { mobile } : {}) };
      }
    } else if (key === "mobile") {
      const obj = cleanSmallObject(value, 1_000);
      if (obj) {
        const clean: Record<string, any> = {};
        if (typeof obj.enabled === "boolean") clean.enabled = obj.enabled;
        if (obj.boostMode === "button" || obj.boostMode === "doubleTap") clean.boostMode = obj.boostMode;
        const boostX = finiteNumber(obj.boostX, 0.08, 0.92);
        const boostY = finiteNumber(obj.boostY, 0.08, 0.92);
        if (boostX !== null) clean.boostX = boostX;
        if (boostY !== null) clean.boostY = boostY;
        patch.mobile = clean;
      }
    } else if (key === "difficulty") {
      if (["easy", "medium", "hard"].includes(String(value))) patch.difficulty = value;
    } else if (key === "lowDetail" || key === "hasSeenTutorial") {
      if (typeof value === "boolean") patch[key] = value;
    } else if (key === "camAngle") {
      const n = finiteNumber(value, -60, 60); if (n !== null) patch[key] = n;
    } else if (key === "cameraFov") {
      const n = finiteNumber(value, 30, 110); if (n !== null) patch[key] = n;
    } else if (key === "cameraHeight") {
      const n = finiteNumber(value, -100, 100); if (n !== null) patch[key] = n;
    } else if (key === "camYFollow") {
      const n = finiteNumber(value, -10, 10); if (n !== null) patch[key] = n;
    } else if (key === "camXFollow") {
      const n = finiteNumber(value, 0, 1); if (n !== null) patch[key] = n;
    } else if (key === "sfxVolume" || key === "musicVolume") {
      const n = finiteNumber(value, 0, 1); if (n !== null) patch[key] = n;
    } else if (key === "saveVersion") {
      const n = finiteNumber(value, 0, 1000); if (n !== null) patch[key] = Math.floor(n);
    } else if (key === "equippedSkin") {
      const owned = Array.isArray(current.ownedBalls) ? current.ownedBalls : [];
      if (typeof value === "string" && /^[a-z0-9_:-]{1,80}$/i.test(value) &&
          (value === "voidball" || owned.includes(value))) patch.equippedSkin = value;
    } else if (key === "equipped") {
      const obj = cleanSmallObject(value, 2_000);
      if (obj) {
        // Preserve existing valid slots when the client sends only one changed slot.
        const clean: Record<string, string> = {};
        const existing = isPlainObject(current.equipped) ? current.equipped : {};
        for (const slot of Object.keys(STARTER_OWNERSHIP)) {
          const rule = STARTER_OWNERSHIP[slot];
          const candidate = Object.prototype.hasOwnProperty.call(obj, slot) ? obj[slot] : existing[slot];
          if (typeof candidate !== "string" || !/^[a-z0-9_:-]{1,80}$/i.test(candidate)) continue;
          const owned = Array.isArray(current[rule.key]) ? current[rule.key] : [];
          if (candidate === rule.starter || owned.includes(candidate)) clean[slot] = candidate;
        }
        patch.equipped = clean;
        if (clean.ball_skin) patch.equippedSkin = clean.ball_skin;
      }
    }
  }

  // Keep the old display field in sync, but only when the selected skin is owned.
  const selectedSkin = patch.equipped?.ball_skin;
  if (selectedSkin) patch.equippedSkin = selectedSkin;
  return { patch } as const;
}

Deno.serve(async (req) => {
  const options = preflight(req);
  if (options) return options;
  if (req.method !== "GET" && req.method !== "POST") return errorResponse(req, "Method not allowed.", 405);
  if (req.method === "POST") {
    const versionBlock = await enforceClientBuild(req);
    if (versionBlock) return versionBlock;
  }
  if (!(await enforceIpLimit(req, "save-edge-ip", 180, 60))) {
    return errorResponse(req, "Too many requests from this network. Please slow down.", 429);
  }

  const auth = await authenticate(req);
  if (auth.ok === false) return errorResponse(req, auth.error, auth.status);
  if (!(await enforceUserLimit(req, auth.username, "save", 30, 90, 60))) {
    return errorResponse(req, "Too many save requests. Please slow down.", 429);
  }

  const { data: row, error: loadError } = await supabase.from("player_data")
    .select("save_data").eq("username", auth.username).maybeSingle();
  if (loadError || !row) return errorResponse(req, "Account not found.", 404);
  const current = isPlainObject(row.save_data) ? row.save_data : {};

  if (req.method === "GET") {
    return jsonResponse(req, { ok: true, saveData: safeSaveDataForClient(current) });
  }

  const parsed = await readJson(req);
  if (parsed.error) return errorResponse(req, parsed.error, 400);
  const result = sanitizeSettings(parsed.data.saveData, current);
  if ("error" in result) return errorResponse(req, result.error, 400);

  if (!Object.keys(result.patch).length) return jsonResponse(req, { ok: true, unchanged: true });

  // The database RPC performs a JSONB merge atomically, so a settings update
  // cannot overwrite a reward/purchase committed at the same time.
  const { data, error } = await supabase.rpc("voidhop_patch_settings", {
    p_username: auth.username,
    p_patch: result.patch,
  });
  if (error) {
    console.error("Settings save failed:", error.message);
    return errorResponse(req, "Could not save settings.", 500);
  }
  return jsonResponse(req, { ok: true, saveData: data });
});
