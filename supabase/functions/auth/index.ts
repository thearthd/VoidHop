import {
  authenticate, errorResponse, enforceIpLimit, enforceUserLimit,
  isPlainObject, jsonResponse, preflight, readJson, safeSaveDataForClient, sha256Hex, supabase, enforceClientBuild,
} from "../_shared/security.ts";

const PBKDF2_ITERATIONS = 310_000;
const SESSION_DAYS = 30;
const encoder = new TextEncoder();
const DUMMY_PASSWORD_SALT = "5f7d3c8a1b2e4d6f8091a3b5c7d9e0f2";

function hexToBytes(hex: string): Uint8Array {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}

function bytesToHex(bytes: Uint8Array): string {
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function passwordHash(password: string, saltHex: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({
    name: "PBKDF2",
    hash: "SHA-256",
    salt: hexToBytes(saltHex),
    iterations: PBKDF2_ITERATIONS,
  }, key, 256);
  return bytesToHex(new Uint8Array(bits));
}

async function newSalt(): Promise<string> {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return bytesToHex(bytes);
}

async function newPasswordRecord(password: string) {
  const salt = await newSalt();
  return { password_salt: salt, password_hash: await passwordHash(password, salt) };
}

async function newOpaqueToken(): Promise<string> {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

async function issueSession(username: string): Promise<string> {
  const token = await newOpaqueToken();
  const tokenHash = await sha256Hex(token);
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86400_000).toISOString();

  // A unique database index on username guarantees one active session per
  // account. Upsert atomically replaces the previous token, including when two
  // sign-ins happen at nearly the same time; every older token stops working.
  const { error } = await supabase.from("player_sessions").upsert({
    token_hash: tokenHash,
    username,
    expires_at: expiresAt,
    created_at: new Date().toISOString(),
  }, { onConflict: "username" });
  if (error) throw error;
  return token;
}

function normalizeUsername(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const value = input.trim().toLowerCase();
  return /^[a-z0-9_]{3,17}$/.test(value) ? value : null;
}

function cleanLoginUsername(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const value = input.trim();
  // Keep the exact legacy spelling for old accounts; new account names are lowercase.
  return /^[a-zA-Z0-9_]{1,17}$/.test(value) ? value : null;
}

function validPassword(input: unknown, requireStrong = false): input is string {
  if (typeof input !== "string" || input.length > 128) return false;
  return requireStrong ? input.length >= 10 : input.length >= 1;
}

async function loadCredentials(username: string) {
  return await supabase.from("player_data")
    .select("username, password_hash, password_salt, save_data, recovery_question, recovery_salt, recovery_hash, recovery_legacy_hash")
    .eq("username", username)
    .maybeSingle();
}

async function verifyPassword(row: any, password: string): Promise<boolean> {
  if (row.password_salt && /^[a-f0-9]{32}$/i.test(row.password_salt)) {
    const candidate = await passwordHash(password, row.password_salt);
    return constantTimeEqual(candidate, String(row.password_hash || ""));
  }
  // One-time migration path for existing VoidHop users. Run the same PBKDF2
  // work used for new accounts before checking the legacy digest, reducing the
  // username-existence timing difference during the migration window.
  await passwordHash(password, DUMMY_PASSWORD_SALT);
  const legacy = await sha256Hex(`${String(row.username).toLowerCase()}:${password}`);
  return constantTimeEqual(legacy, String(row.password_hash || ""));
}

async function verifyRecovery(row: any, answer: string): Promise<boolean> {
  const normalized = answer.trim().toLowerCase();
  if (row.recovery_salt && row.recovery_hash) {
    const candidate = await passwordHash(normalized, row.recovery_salt);
    return constantTimeEqual(candidate, String(row.recovery_hash));
  }
  // Existing SHA-256 recovery hashes were moved into a private column by the
  // migration; they remain verifiable until the player sets a new PBKDF2 answer.
  if (typeof row.recovery_legacy_hash !== "string") return false;
  const candidate = await sha256Hex(`recovery:${normalized}`);
  return constantTimeEqual(candidate, row.recovery_legacy_hash);
}

function freshSaveData() {
  return {
    coins: 0,
    fragments: 0,
    xp: 0,
    level: 1,
    totalRuns: 0,
    totalTiles: 0,
    highScore: 0,
    highScores: { easy: 0, medium: 0, hard: 0 },
    stats: { totalPowerups: 0, lifetimeCoins: 0, totalBoosts: 0, totalJumps: 0, maxSpeed: 0 },
    ownedBalls: ["voidball"],
    ownedTileBundles: ["voidtilebundle"],
    ownedSongs: ["voidhopmenusong1"],
    ownedBadges: [],
    unlockedBadges: [],
    bpLevel: 0,
    bpClaimed: [],
    quests: null,
    equipped: { ball_skin: "voidball", platform_bundle: "voidtilebundle", menu_song: "voidhopmenusong1" },
    equippedSkin: "voidball",
    difficulty: "medium",
  };
}

async function requireCurrentPassword(row: any, password: unknown): Promise<boolean> {
  return validPassword(password) && await verifyPassword(row, password);
}

Deno.serve(async (req) => {
  const options = preflight(req);
  if (options) return options;
  if (req.method !== "POST") return errorResponse(req, "Method not allowed.", 405);
  if (!(await enforceIpLimit(req, "auth-edge-ip", 300, 60))) {
    return errorResponse(req, "Too many account requests from this network. Please slow down.", 429);
  }

  const parsed = await readJson(req);
  if (parsed.error) return errorResponse(req, parsed.error, 400);
  const body = parsed.data;
  const action = typeof body.action === "string" ? body.action : "";
  if (["signup", "setRecoveryQuestion", "changePassword", "changeUsername", "resetSaveData", "deleteAccount"].includes(action)) {
    const versionBlock = await enforceClientBuild(req);
    if (versionBlock) return versionBlock;
  }

  try {
    if (action === "signup") {
      if (!(await enforceIpLimit(req, "signup-hour", 3, 3600)) ||
          !(await enforceIpLimit(req, "signup-day", 8, 86400))) {
        return errorResponse(req, "Too many accounts created from this network. Try again later.", 429);
      }
      const username = normalizeUsername(body.username);
      const password = body.password;
      if (!username) return errorResponse(req, "Username must be 3–17 letters, numbers, or underscores.", 400);
      if (!validPassword(password, true)) return errorResponse(req, "Password must be at least 10 characters (maximum 128).", 400);

      const credentials = await newPasswordRecord(password);
      const { data, error } = await supabase.from("player_data").insert({
        username,
        ...credentials,
        save_data: freshSaveData(),
        updated_at: new Date().toISOString(),
      }).select("save_data").single();

      if (error) {
        if (error.code === "23505") return errorResponse(req, "That username is already taken.", 409);
        console.error("Signup insert failed:", error.message);
        return errorResponse(req, "Account creation failed. Try again later.", 500);
      }
      const token = await issueSession(username);
      return jsonResponse(req, { ok: true, username, token, saveData: data.save_data || freshSaveData() }, 201);
    }

    if (action === "login") {
      const username = cleanLoginUsername(body.username);
      const password = body.password;
      if (!username || !validPassword(password)) {
        // Same error shape for nonexistent users and invalid credentials.
        return errorResponse(req, "Invalid username or password.", 401);
      }
      if (!(await enforceIpLimit(req, "login-ip", 12, 900)) ||
          !(await enforceUserLimit(req, username, "login", 6, 30, 900))) {
        return errorResponse(req, "Too many sign-in attempts. Try again later.", 429);
      }

      const { data: row, error } = await loadCredentials(username);
      if (error || !row) {
        // Do comparable password-hash work for nonexistent usernames so the
        // generic error response does not become a trivial timing oracle.
        await passwordHash(password, DUMMY_PASSWORD_SALT);
        return errorResponse(req, "Invalid username or password.", 401);
      }
      if (!(await verifyPassword(row, password))) {
        return errorResponse(req, "Invalid username or password.", 401);
      }

      // Upgrade legacy SHA-256 password hashes to salted PBKDF2 after a
      // successful sign-in. Old hashes are never sent to the browser.
      if (!row.password_salt) {
        const upgraded = await newPasswordRecord(password);
        const { error: upgradeError } = await supabase.from("player_data")
          .update(upgraded).eq("username", row.username);
        if (upgradeError) {
          console.error("Legacy password upgrade failed:", upgradeError.message);
          return errorResponse(req, "Could not safely migrate this account. Try again.", 500);
        }
      }

      const token = await issueSession(row.username);
      const safeSaveData = safeSaveDataForClient(row.save_data || freshSaveData());
      return jsonResponse(req, {
        ok: true,
        username: row.username,
        token,
        saveData: safeSaveData,
      });
    }

    const session = await authenticate(req);
    if (session.ok === false) return errorResponse(req, session.error, session.status);
    const username = session.username;

    if (!(await enforceUserLimit(req, username, `account-${action}`, 30, 90, 60))) {
      return errorResponse(req, "Too many requests. Please slow down.", 429);
    }
    if (["setRecoveryQuestion", "verifyRecoveryAnswer", "changePassword", "resetSaveData", "deleteAccount"].includes(action) &&
        !(await enforceUserLimit(req, username, `sensitive-${action}`, 5, 20, 3600))) {
      return errorResponse(req, "Too many security checks. Try again later.", 429);
    }

    if (action === "logout") {
      await supabase.from("player_sessions").delete().eq("token_hash", session.tokenHash);
      return jsonResponse(req, { ok: true });
    }

    if (action === "getAccountInfo") {
      const { data: row, error } = await supabase.from("player_data")
        .select("username, recovery_question, recovery_hash, recovery_legacy_hash")
        .eq("username", username).maybeSingle();
      if (error || !row) return errorResponse(req, "Account not found.", 404);
      return jsonResponse(req, {
        ok: true,
        username: row.username,
        recoveryQuestion: typeof row.recovery_question === "string" ? row.recovery_question : "",
        hasRecovery: !!row.recovery_hash || !!row.recovery_legacy_hash,
      });
    }

    const { data: row, error: rowError } = await loadCredentials(username);
    if (rowError || !row) return errorResponse(req, "Account not found.", 404);

    if (action === "setRecoveryQuestion") {
      const question = typeof body.question === "string" ? body.question.trim() : "";
      const answer = typeof body.answer === "string" ? body.answer.trim() : "";
      if (question.length < 1 || question.length > 128) return errorResponse(req, "Question must be 1–128 characters.");
      if (answer.length < 1 || answer.length > 128) return errorResponse(req, "Backup answer must be 1–128 characters.");
      if (!(await requireCurrentPassword(row, body.currentPassword))) return errorResponse(req, "Current password is incorrect.", 401);
      const recoverySalt = await newSalt();
      const recoveryHash = await passwordHash(answer.toLowerCase(), recoverySalt);
      const { error } = await supabase.from("player_data").update({
        recovery_question: question,
        recovery_salt: recoverySalt,
        recovery_hash: recoveryHash,
        recovery_legacy_hash: null,
      }).eq("username", username);
      if (error) return errorResponse(req, "Could not update backup question.", 500);
      return jsonResponse(req, { ok: true });
    }

    if (action === "verifyRecoveryAnswer") {
      if (!row.recovery_hash && !row.recovery_legacy_hash) return errorResponse(req, "No backup question is set.", 400);
      if (!(await verifyRecovery(row, String(body.answer || "")))) return errorResponse(req, "Backup answer is incorrect.", 401);
      return jsonResponse(req, { ok: true });
    }

    if (action === "changePassword") {
      const newPassword = body.newPassword;
      if (!validPassword(newPassword, true)) return errorResponse(req, "New password must be at least 10 characters.");
      const verified = body.recoveryAnswer
        ? await verifyRecovery(row, String(body.recoveryAnswer))
        : await requireCurrentPassword(row, body.currentPassword);
      if (!verified) return errorResponse(req, "Password verification failed.", 401);

      const credentials = await newPasswordRecord(newPassword);
      const { error } = await supabase.from("player_data").update(credentials).eq("username", username);
      if (error) return errorResponse(req, "Could not change password.", 500);
      await supabase.from("player_sessions").delete().eq("username", username);
      const token = await issueSession(username);
      return jsonResponse(req, { ok: true, token, username });
    }

    if (action === "changeUsername") {
      const newUsername = normalizeUsername(body.newUsername);
      if (!newUsername) return errorResponse(req, "Username must be 3–17 letters, numbers, or underscores.");
      if (newUsername === username.toLowerCase()) return errorResponse(req, "That is already your username.");
      if (!(await requireCurrentPassword(row, body.currentPassword))) return errorResponse(req, "Current password is incorrect.", 401);
      const { error } = await supabase.from("player_data").update({ username: newUsername }).eq("username", username);
      if (error) {
        if (error.code === "23505") return errorResponse(req, "That username is already taken.", 409);
        return errorResponse(req, "Could not change username.", 500);
      }
      return jsonResponse(req, { ok: true, username: newUsername });
    }

    if (action === "resetSaveData" || action === "deleteAccount") {
      const hasRecovery = !!row.recovery_hash || !!row.recovery_legacy_hash;
      const recoveryAnswer = typeof body.recoveryAnswer === "string" ? body.recoveryAnswer.trim() : "";
      if (!(await requireCurrentPassword(row, body.currentPassword))) {
        return errorResponse(req, "Current password is incorrect.", 401);
      }
      if (hasRecovery && recoveryAnswer && !(await verifyRecovery(row, recoveryAnswer))) {
        return errorResponse(req, "Backup answer is incorrect.", 401);
      }

      if (action === "resetSaveData") {
        const { error } = await supabase.from("player_data").update({
          save_data: freshSaveData(),
          updated_at: new Date().toISOString(),
          last_reward_at: null,
          last_run_id: null,
        }).eq("username", username);
        if (error) return errorResponse(req, "Could not reset cloud save.", 500);
        // Prevent a completed run from before the reset being redeemed later.
        await supabase.from("player_run_tickets").delete().eq("username", username);
        await supabase.from("player_processed_runs").delete().eq("username", username);
        return jsonResponse(req, { ok: true });
      }

      const { error } = await supabase.from("player_data").delete().eq("username", username);
      if (error) return errorResponse(req, "Could not delete account.", 500);
      return jsonResponse(req, { ok: true, deleted: true });
    }

    return errorResponse(req, "Unknown account action.", 400);
  } catch (error) {
    console.error("Auth endpoint error:", error);
    return errorResponse(req, "Server error. Please try again.", 500);
  }
});
