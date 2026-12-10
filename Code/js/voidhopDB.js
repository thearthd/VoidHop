// voidhopDB.js — client access to authenticated VoidHop Edge Functions.
// Only user preferences are sent to save(); all progression/economy is server-owned.

const SAVE_COOLDOWN_MS = 60 * 1000;
const SAVE_COOLDOWN_KEY = 'voidhop_lastSaveAt';

function vhFunctionHeaders(session, includeBuild = true) {
    const headers = {
        'Content-Type': 'application/json',
        'apikey': SUPABASE_KEY,
        'Authorization': `Bearer ${SUPABASE_KEY}`,
        'x-voidhop-session': session.token,
    };
    // Only send the client-build header to endpoints that read or enforce it.
    // Avoid adding a needless custom header to read-only requests.
    if (includeBuild) headers['x-voidhop-client-build'] = String(VOIDHOP.BUILD_VERSION || 0);
    return headers;
}

async function vhReadResponse(response) {
    const data = await response.json().catch(() => ({ ok: false, error: 'The server returned an unreadable response.' }));
    // A second device/browser that signs into the same account replaces the
    // server token. Clear the old local token on the first authenticated 401.
    if (response.status === 401) window.Auth?.handleSessionExpired?.(data?.error, response.status);
    if (data?.code === 'CLIENT_UPDATE_REQUIRED') {
        window.__VOIDHOP_VERSION_BLOCKED__ = true;
        window.dispatchEvent(new CustomEvent('voidhopClientUpdateRequired', { detail: data }));
    }
    if (!response.ok) return { ...data, ok: false, error: data?.error || `Request failed (${response.status}).` };
    return data;
}

// Bound network waits so a dropped connection cannot leave a run ticket or
// reward sync promise pending forever. The run remains in memory for retry.
async function vhFetch(url, options = {}, timeoutMs = 15000) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    const headers = new Headers(options.headers || {});
    try {
        return await fetch(url, { ...options, headers, signal: controller.signal });
    } finally {
        clearTimeout(timeout);
    }
}

// Keep the cloud preference payload in one place so the manual Save button
// and Options' automatic settings sync cannot drift apart.
function vhSettingsPayload(saveData) {
    return {
        controls:         saveData.controls,
        graphics:         saveData.graphics,
        hudLayout:        saveData.hudLayout,
        hudLayouts:       SaveData.getHudLayouts(saveData),
        mobile:           saveData.mobile,
        camAngle:         saveData.camAngle,
        cameraFov:        saveData.cameraFov,
        cameraHeight:     saveData.cameraHeight,
        camYFollow:       saveData.camYFollow,
        camXFollow:       saveData.camXFollow ?? 0.3,
        lowDetail:        saveData.lowDetail,
        sfxVolume:        saveData.sfxVolume,
        musicVolume:      saveData.musicVolume,
        difficulty:       saveData.difficulty,
        equipped:         saveData.equipped,
        equippedSkin:     saveData.equippedSkin,
        hasSeenTutorial:  saveData.hasSeenTutorial,
        saveVersion:      saveData.saveVersion,
    };
}

const VoidHopDB = {
_connectivityPromise: null,

async getClientVersionPolicy() {
    try {
        const res = await vhFetch(`${SUPABASE_URL}/functions/v1/app-version`, {
            method: 'GET', headers: {
                apikey: SUPABASE_KEY,
                'x-voidhop-client-build': String(VOIDHOP.BUILD_VERSION || 0),
            }, cache: 'no-store'
        }, 8000);
        return await vhReadResponse(res);
    } catch (error) {
        return { ok: false, offline: true, error: 'Could not check the required game version.' };
    }
},

async checkConnectivity() {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        window.__VOIDHOP_CLOUD_REACHABLE__ = false;
        return false;
    }
    if (this._connectivityPromise) return this._connectivityPromise;
    this._connectivityPromise = (async () => {
        try {
            // This dedicated endpoint avoids probing /rest/v1/ (the OpenAPI
            // root), which Supabase intentionally restricts for public keys.
            // It also confirms that VoidHop's Edge Functions and DB-backed
            // rate-limit store are responding.
            const response = await vhFetch(`${SUPABASE_URL}/functions/v1/cloud-status`, {
                method: 'GET',
                headers: { apikey: SUPABASE_KEY },
                cache: 'no-store',
            }, 5000);
            const data = await response.json().catch(() => null);
            const reachable = response.ok && data?.ok === true;
            window.__VOIDHOP_CLOUD_REACHABLE__ = reachable;
            if (!reachable) console.warn('[VoidHop] Cloud status check failed:', response.status, data?.error || 'Unexpected response');
            return reachable;
        } catch (error) {
            window.__VOIDHOP_CLOUD_REACHABLE__ = false;
            console.warn('[VoidHop] Cloud status check could not reach the backend:', error?.message || error);
            return false;
        }
    })();
    try { return await this._connectivityPromise; }
    finally { this._connectivityPromise = null; }
},

async pushSave(saveData) {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return { ok: false, offline: true, error: 'Cloud saving requires an internet connection. Your cloud profile has not been changed.' };
    const session = Auth.getSession();
    if (!session) return { ok: false, error: 'Not logged in.' };

    // Upload a snapshot of the queue. A new run may be appended while the
    // request is in flight, so never clear the entire live array on success.
    if (Array.isArray(saveData.pendingRuns) && saveData.pendingRuns.length) {
        const isServerTicketed = run => run && typeof run.runId === 'string' &&
            /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(run.runId) &&
            run.runTicketId === run.runId;
        const runsToSend = saveData.pendingRuns.filter(isServerTicketed).slice(0, 20);
        // New runs can briefly wait for the server's ticket response. Keep them
        // queued, but never submit a placeholder/client-generated run ID.
        // A request still waiting for its ticket is not a reward submission.
        // Let the preference save continue rather than blocking unrelated saves.
        if (!runsToSend.length) {
            console.info('[VoidHop] No server-ticketed runs are ready to submit; saving preferences only.');
        }
        if (runsToSend.length) {
            // A queue can contain many runs, each with its own score ledger.
            // Split by encoded request size (not just run count) so the payload
            // stays below the Edge Function's 1 MiB parser limit.
            const MAX_REWARD_BATCH_BYTES = 900 * 1024;
            const encoder = new TextEncoder();
            let batchPayload = [];
            let batchOriginals = [];

            const clearBatchFromQueue = originals => {
                const ids = new Set(originals.map(run => run?.runId).filter(Boolean));
                const objects = new Set(originals);
                saveData.pendingRuns = (Array.isArray(saveData.pendingRuns) ? saveData.pendingRuns : []).filter(run => {
                    if (run?.runId && ids.has(run.runId)) return false;
                    return !objects.has(run);
                });
            };

            const payloadSize = runs => encoder.encode(JSON.stringify({ runs })).byteLength;
            const flushRewardBatch = async () => {
                if (!batchPayload.length) return { ok: true };
                const originals = batchOriginals.slice();
                const rewardsRes = await VoidHopDB.pushRewards(batchPayload);
                if (!rewardsRes.ok) {
                    if (typeof rewardsRes.error === 'string' && /already\s+processed/i.test(rewardsRes.error)) {
                        console.info('[VoidHop] Runs were already rewarded on the server; refreshing the authoritative profile before clearing this batch.');
                        clearBatchFromQueue(originals);
                        try {
                            const authoritativeSave = await VoidHopDB.pullSave();
                            if (authoritativeSave && SaveData?.updateFromRemote) {
                                SaveData.updateFromRemote(saveData, authoritativeSave);
                            }
                        } catch (refreshError) {
                            console.warn('[VoidHop] Could not refresh rewards for an already-processed run:', refreshError?.message || refreshError);
                        }
                        SaveData.saveNow(saveData);
                    } else {
                        console.warn('[VoidHop] save-rewards failed:', rewardsRes.error);
                        return {
                            ok: false,
                            error: rewardsRes.error,
                            serverDebug: rewardsRes.serverDebug || rewardsRes.debug || null,
                        };
                    }
                } else {
                    clearBatchFromQueue(originals);
                    VoidHopDB._applyRewardsResult(saveData, rewardsRes);
                    SaveData.saveNow(saveData);
                    if (window.BattlePass) BattlePass.showPendingRewards();
                    document.dispatchEvent(new CustomEvent('xpChanged', {
                        detail: { xp: saveData.xp, level: saveData.level }
                    }));
                }
                batchPayload = [];
                batchOriginals = [];
                return { ok: true };
            };

            for (const original of runsToSend) {
                const candidate = [...batchPayload, original];
                if (batchPayload.length && payloadSize(candidate) > MAX_REWARD_BATCH_BYTES) {
                    const flushed = await flushRewardBatch();
                    if (!flushed.ok) return flushed;
                }
                if (payloadSize([original]) > MAX_REWARD_BATCH_BYTES) {
                    return {
                        ok: false,
                        error: 'A queued run exceeds the safe reward-upload size. It remains queued; its evidence was not discarded.',
                    };
                }
                batchPayload.push(original);
                batchOriginals.push(original);
            }
            const flushed = await flushRewardBatch();
            if (!flushed.ok) return flushed;
        }
    }

    // Send client-owned fields (settings, equipped state, etc.)
    // Currency, ownership, quests, and battlepass are server-owned.
    const savePayload = vhSettingsPayload(saveData);

    try {
        const res = await vhFetch(`${SUPABASE_URL}/functions/v1/save`, {
            method: 'POST',
            headers: vhFunctionHeaders(session),
            body: JSON.stringify({ saveData: savePayload }),
            cache: 'no-store',
        });
        return await vhReadResponse(res);
    } catch (error) {
        return { ok: false, offline: true, error: 'Could not reach cloud saving. Your cloud profile has not been changed.' };
    }
},

// Persist preferences without submitting any pending gameplay rewards.
// Options calls this after Apply and after live audio/key-binding edits.
async pushSettings(saveData) {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        return { ok: false, offline: true, error: 'Cloud saving requires an internet connection.' };
    }
    const session = Auth.getSession();
    if (!session) return { ok: false, skipped: true, error: 'Not logged in.' };
    try {
        const res = await vhFetch(`${SUPABASE_URL}/functions/v1/save`, {
            method: 'POST',
            headers: vhFunctionHeaders(session),
            body: JSON.stringify({ saveData: vhSettingsPayload(saveData) }),
            cache: 'no-store',
        });
        return await vhReadResponse(res);
    } catch (error) {
        return { ok: false, offline: true, error: 'Could not reach cloud saving. Your cloud settings have not been changed.' };
    }
},

// Copies a save-rewards server response onto the live saveData object.
// This is the ONLY function that is allowed to set coins/xp/level/fragments/
// owned*/unlockedBadges/bpLevel/bpClaimed/quests on saveData.
_applyRewardsResult(saveData, data) {
    if (!data || !data.ok) return;
    // Remember what the client already knew was owned before replacing it with
    // the authoritative response. Some older reward responses may include
    // previously-owned badges in grantedThisRun; those must not toast again.
    const canonicalBadgeId = id => SaveData?.canonicalizeCosmeticId
        ? SaveData.canonicalizeCosmeticId(id) : id;
    const previouslyOwnedBadges = new Set([
        ...(Array.isArray(saveData.ownedBadges) ? saveData.ownedBadges : []),
        ...(Array.isArray(saveData.unlockedBadges) ? saveData.unlockedBadges : []),
    ].filter(id => typeof id === 'string').map(canonicalBadgeId));

    // The server response is authoritative. Never union client-owned arrays or
    // take a maximum with local counters: doing so would preserve forged values.
    const exactFields = [
        'coins', 'fragments', 'xp', 'level', 'quests', 'bpLevel', 'bpClaimed',
        'ownedBalls', 'ownedTileBundles', 'ownedSongs', 'ownedBadges', 'unlockedBadges',
        'coinlessHighScoreEasy', 'stats', 'totalRuns', 'totalTiles', 'highScore', 'highScores',
    ];
    exactFields.forEach(key => {
        if (Object.prototype.hasOwnProperty.call(data, key)) {
            saveData[key] = Array.isArray(data[key]) ? data[key].slice() :
                (data[key] && typeof data[key] === 'object' ? JSON.parse(JSON.stringify(data[key])) : data[key]);
        }
    });
    if (Array.isArray(saveData.ownedBalls) && typeof SaveData !== 'undefined') {
        saveData.ownedBalls = SaveData.canonicalizeCosmeticList(saveData.ownedBalls);
        saveData.ownedTileBundles = SaveData.canonicalizeCosmeticList(saveData.ownedTileBundles || []);
        saveData.ownedSongs = SaveData.canonicalizeCosmeticList(saveData.ownedSongs || []);
        saveData.ownedBadges = SaveData.canonicalizeCosmeticList(saveData.ownedBadges || []);
        saveData.unlockedBadges = SaveData.canonicalizeCosmeticList(saveData.unlockedBadges || []);
    }
    if (Array.isArray(data.grantedThisRun) && window.AchievementSystem) {
        const ids = [...new Set(data.grantedThisRun
            .filter(reward => reward?.type === 'badge' && typeof reward.itemId === 'string')
            .map(reward => canonicalBadgeId(reward.itemId)))]
            .filter(id => !previouslyOwnedBadges.has(id));
        if (ids.length) AchievementSystem.showServerUnlocks(ids);
    }
    document.querySelectorAll('.coin-count').forEach(el => { el.textContent = `${saveData.coins} VOID COINS`; });
    document.querySelectorAll('.menu-fragments-value').forEach(el => { el.textContent = saveData.fragments; });
},

    getSaveCooldownRemaining() {
        const last = parseInt(localStorage.getItem(SAVE_COOLDOWN_KEY) || '0', 10);
        return Math.max(0, SAVE_COOLDOWN_MS - (Date.now() - last));
    },

async pushRewards(runs) {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return { ok: false, offline: true, error: 'Offline. Ticketed run rewards will remain queued until the connection returns.' };
    const session = Auth.getSession();
    if (!session) return { ok: false, error: 'Not logged in.' };
    const runsArray = (Array.isArray(runs) ? runs : [runs]).slice(0, 20).map(run => {
        if (!run || typeof run !== 'object') return run;
        const powerups = Array.isArray(run.powerups) ? run.powerups : [];
        const skips = Array.isArray(run.skips) ? run.skips : [];
        const tilesLanded = Number(run.tilesLanded) || 0;
        const totalSkipped = skips.reduce((sum, s) => sum + (Number(s?.count) || 0), 0);
        const tilesPassed = Number.isFinite(Number(run.tilesPassed))
            ? Math.max(0, Math.floor(Number(run.tilesPassed)))
            : tilesLanded + totalSkipped;
        return {
            ...run,
            skips,
            powerups,
            tilesPassed,
            // Server requires this to match the log length exactly; normalize so
            // queued/legacy runs can be retried after client fixes.
            powerupsCollected: powerups.length,
        };
    });
    try {
        const res = await vhFetch(`${SUPABASE_URL}/functions/v1/save-rewards`, {
            method: 'POST',
            headers: vhFunctionHeaders(session),
            body: JSON.stringify({ runs: runsArray }),
            cache: 'no-store',
        });
        const data = await vhReadResponse(res);
        if (!res.ok || data?.ok === false) {
            const serverDebug = data?.serverDebug || data?.debug || null;
            const submittedRunSummary = runsArray.map(run => ({
                runId: run?.runId || null,
                difficulty: run?.difficulty || null,
                score: run?.score ?? null,
                elapsed: run?.elapsed ?? null,
                tilesLanded: run?.tilesLanded ?? null,
                tilesPassed: run?.tilesPassed ?? null,
                maxSpeed: run?.maxSpeed ?? null,
                totalCoins: run?.totalCoins ?? null,
                skips: (Array.isArray(run?.skips) ? run.skips : []).map(entry => ({
                    tile: entry?.tile ?? null,
                    count: entry?.count ?? null,
                    t: entry?.t ?? null,
                })),
                powerups: (Array.isArray(run?.powerups) ? run.powerups : []).map(powerup => ({
                    tile: powerup?.tile ?? null,
                    id: powerup?.id ?? null,
                    t: powerup?.t ?? null,
                })),
                coinBreakdown: {
                    tiles: run?.coinsFromTiles ?? null,
                    skips: run?.coinsFromSkips ?? null,
                    milestones: run?.coinsFromMilestones ?? null,
                    hyperdrive: run?.coinsFromHyperdrive ?? null,
                    frenzy: run?.coinsFromFrenzy ?? null,
                    coinHeaven: run?.coinsFromCoinHeaven ?? null,
                },
                scoreEventCaptureVersion: run?.scoreEventCaptureVersion ?? 0,
                scoreEventCaptureTruncated: run?.scoreEventCaptureTruncated === true,
                scoreEventCount: Array.isArray(run?.scoreEvents) ? run.scoreEvents.length : 0,
                scoreEventSamples: (Array.isArray(run?.scoreEvents) ? run.scoreEvents : []).slice(0, 30),
            }));
            console.groupCollapsed(`[VoidHop] save-rewards rejected (HTTP ${res.status})`);
            console.error('[VoidHop] Rejection:', data?.error || 'Unknown server error');
            console.log('[VoidHop] HTTP status:', res.status);
            console.log('[VoidHop] Server diagnostic version:', data?.diagnosticVersion || serverDebug?.diagnosticVersion || 'not supplied');
            if (serverDebug) {
                console.log('[VoidHop] Full server-side score calculations:', serverDebug);
            } else {
                console.error('[VoidHop] No serverDebug was returned. Confirm that the save-rewards v32 Edge Function is deployed. Full response:', data);
            }
            console.log('[VoidHop] Submitted run evidence:', submittedRunSummary);
            console.log('[VoidHop] Full save-rewards response:', data);
            console.groupEnd();
        }
        return { ...data, httpStatus: res.status };
    } catch (error) {
        console.error('[VoidHop] save-rewards request failed before a response was received:', error?.message || error);
        return { ok: false, offline: true, error: 'Could not reach cloud rewards. Ticketed runs will stay queued for a later retry.' };
    }
},

async startRun(difficulty) {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return { ok: false, offline: true, error: 'Offline runs cannot receive a secure cloud reward ticket.' };
    const session = Auth.getSession();
    if (!session) return { ok: false, error: 'Not logged in.' };
    try {
        const res = await vhFetch(`${SUPABASE_URL}/functions/v1/start-run`, {
            method: 'POST',
            headers: vhFunctionHeaders(session),
            body: JSON.stringify({ difficulty }),
            cache: 'no-store',
        });
        const data = await vhReadResponse(res);
        return data;
    } catch (error) {
        console.error('[VoidHop] start-run request failed:', error?.message || error);
        return { ok: false, offline: true, error: 'Could not reach the run-ticket service. This run will be local-only.' };
    }
},

markSaved() {
    localStorage.setItem(SAVE_COOLDOWN_KEY, Date.now().toString());
    localStorage.removeItem('voidhop_saveDirty');
},

async pullSave() {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return null;
    const session = Auth.getSession();
    if (!session) return null;
    try {
        const res = await vhFetch(`${SUPABASE_URL}/functions/v1/save`, {
            method: 'GET',
            headers: vhFunctionHeaders(session, false),
            cache: 'no-store',
        });
        const data = await vhReadResponse(res);
        return data?.ok ? data.saveData : null;
    } catch (error) {
        return null;
    }
},

async submitLeaderboard(run, evidence, consent) {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return { ok: false, offline: true, error: 'Leaderboard submission requires an internet connection.' };
    const session = Auth.getSession();
    if (!session) return { ok: false, error: 'Sign in to submit leaderboard scores.' };
    try {
        const res = await vhFetch(`${SUPABASE_URL}/functions/v1/leaderboard-submit`, {
            method: 'POST', headers: vhFunctionHeaders(session),
            body: JSON.stringify({ run, evidence, consent }), cache: 'no-store'
        }, 20000);
        return await vhReadResponse(res);
    } catch {
        return { ok: false, offline: true, error: 'Could not reach leaderboard review. Your score has not been submitted.' };
    }
},

async getLeaderboard(category) {
    const allowed = ['easy', 'medium', 'hard', 'coinless_easy'];
    if (!allowed.includes(category)) return { ok: false, error: 'Invalid leaderboard.' };
    try {
        const res = await vhFetch(`${SUPABASE_URL}/functions/v1/leaderboard-list?category=${encodeURIComponent(category)}`, {
            method: 'GET', headers: { apikey: SUPABASE_KEY }, cache: 'no-store'
        }, 12000);
        return await vhReadResponse(res);
    } catch {
        return { ok: false, error: 'Leaderboard is currently unavailable.' };
    }
},

async getNotifications() {
    const session = Auth.getSession();
    if (!session) return { ok: false, error: 'Sign in to view notifications.' };
    try {
        const res = await vhFetch(`${SUPABASE_URL}/functions/v1/notifications`, {
            method: 'GET', headers: vhFunctionHeaders(session), cache: 'no-store'
        }, 12000);
        return await vhReadResponse(res);
    } catch {
        return { ok: false, offline: true, error: 'Could not reach the notification service.' };
    }
},

async markNotificationsRead(ids = []) {
    const session = Auth.getSession();
    if (!session) return { ok: false, error: 'Sign in to update notifications.' };
    const safeIds = Array.isArray(ids) ? ids.filter(id => typeof id === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)).slice(0, 50) : [];
    if (!safeIds.length) return { ok: true, updated: 0 };
    try {
        const res = await vhFetch(`${SUPABASE_URL}/functions/v1/notifications`, {
            method: 'POST', headers: vhFunctionHeaders(session),
            body: JSON.stringify({ action: 'mark_read', ids: safeIds }), cache: 'no-store'
        }, 12000);
        return await vhReadResponse(res);
    } catch {
        return { ok: false, offline: true, error: 'Could not update notification status.' };
    }
},

async getEvents() {
    try {
        const res = await vhFetch(`${SUPABASE_URL}/functions/v1/game-events`, {
            method: 'GET', headers: { apikey: SUPABASE_KEY }, cache: 'no-store'
        }, 12000);
        return await vhReadResponse(res);
    } catch {
        return { ok: false, offline: true, error: 'Could not reach the events service.' };
    }
},

async adminEvents(action = 'list', payload = null) {
    const session = Auth.getSession();
    if (!session) return { ok: false, error: 'Sign in to manage Events.' };
    try {
        const isRead = action === 'list';
        const url = `${SUPABASE_URL}/functions/v1/game-events${isRead ? '?admin=1' : ''}`;
        const res = await vhFetch(url, {
            method: isRead ? 'GET' : 'POST',
            headers: vhFunctionHeaders(session, !isRead),
            ...(isRead ? {} : { body: JSON.stringify({ action, ...(payload || {}) }) }),
            cache: 'no-store',
        }, 20000);
        return await vhReadResponse(res);
    } catch {
        return { ok: false, offline: true, error: 'Could not reach the Events administration service.' };
    }
},

async adminLeaderboard(action = 'whoami', payload = null) {
    const session = Auth.getSession();
    if (!session) return { ok: false, error: 'Sign in to continue.' };
    const safeAction = String(action || 'whoami');
    const isRead = !payload || safeAction === 'inspect';
    try {
        const query = isRead
            ? `?action=${encodeURIComponent(safeAction)}${safeAction === 'inspect' && payload?.runId ? `&runId=${encodeURIComponent(payload.runId)}` : ''}`
            : '';
        const url = `${SUPABASE_URL}/functions/v1/leaderboard-admin${query}`;
        const res = await vhFetch(url, {
            method: isRead ? 'GET' : 'POST',
            headers: vhFunctionHeaders(session, !isRead),
            ...(isRead ? {} : { body: JSON.stringify({ action: safeAction, ...payload }) }),
            cache: 'no-store',
        }, 20000);
        return await vhReadResponse(res);
    } catch {
        return { ok: false, offline: true, error: 'Could not reach the leaderboard administration service.' };
    }
},

pruneUnverifiedPendingRuns(saveData) {
    if (!saveData || !Array.isArray(saveData.pendingRuns)) return;
    saveData.pendingRuns = saveData.pendingRuns.filter(run => run &&
        typeof run.runId === 'string' && run.runTicketId === run.runId &&
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(run.runId));
},

};
// Expose only the connectivity probe to the bootstrap; the DB client itself
// remains a global lexical binding like the rest of the game modules.
window.__VOIDHOP_CHECK_CLOUD__ = () => VoidHopDB.checkConnectivity();
