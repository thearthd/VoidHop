const BASE_CDN = window.__VOIDHOP_ASSET_BASE__ || window.__VOIDHOP_CDN_BASE__;

function getRawAssetFallbackUrl(url) {
    try {
        return window.__VOIDHOP_GET_RAW_ASSET_URL__?.(url) || null;
    } catch (_) {
        return null;
    }
}

const ASSET_URLS = {
    // ── Game models ──────────────────────────────────────────────────────────
    ball:              BASE_CDN + 'Models/balls/voidball.glb',
    coin:              BASE_CDN + 'Models/general/coin.glb',
    fragment:          BASE_CDN + 'Models/general/fragment.glb',
    powerupbox:        BASE_CDN + 'Models/Powerup/powerupbox.glb',
    coinheaven:        BASE_CDN + 'Models/Powerup/coinheaven.glb',
    spaceship:         BASE_CDN + 'Models/flyingobjects/spaceship.glb',
    asteroid:          BASE_CDN + 'Models/flyingobjects/asteroid.glb',
    spacestation:      BASE_CDN + 'Models/flyingobjects/spacestation.glb',
    planet:            BASE_CDN + 'Models/flyingobjects/planet.glb',

    // ── Ball skins ───────────────────────────────────────────────────────────
    ball_voidball:       BASE_CDN + 'Models/balls/voidball.glb',
    ball_beachball:      BASE_CDN + 'Models/balls/beachball.glb',
    ball_soccerball:     BASE_CDN + 'Models/balls/soccerball.glb',
    ball_cornball:       BASE_CDN + 'Models/balls/cornball.glb',
    ball_saturnball:     BASE_CDN + 'Models/balls/Saturn/saturnball.glb',
    ball_saturnring:     BASE_CDN + 'Models/balls/Saturn/saturnring.glb',
    ball_voidmasterball: BASE_CDN + 'Models/balls/voidmasterball.glb',

    // ── Menu ─────────────────────────────────────────────────────────────────
    menu_hover:    BASE_CDN + 'Models/menu/menuballhover.glb',
    menu_platform: BASE_CDN + 'Models/tilebundles/void/platform1_void.glb',

    // ── Tile bundles ─────────────────────────────────────────────────────────
    // Void
    tile_void_platform:        BASE_CDN + 'Models/tilebundles/void/platform1_void.glb',
    tile_void_platform2:       BASE_CDN + 'Models/tilebundles/void/platform2_void.glb',
    tile_void_coin:            BASE_CDN + 'Models/tilebundles/void/platformthreecoin_void.glb',
    tile_void_powerup:         BASE_CDN + 'Models/tilebundles/void/platformpowerup_void.glb',
    // Disco
    tile_disco_platform:       BASE_CDN + 'Models/tilebundles/disco/platform1_disco.glb',
    tile_disco_platform2:      BASE_CDN + 'Models/tilebundles/disco/platform2_disco.glb',
    tile_disco_coin:           BASE_CDN + 'Models/tilebundles/disco/platformthreecoin_disco.glb',
    tile_disco_powerup:        BASE_CDN + 'Models/tilebundles/disco/platformpowerup_disco.glb',
    // Trampoline
    tile_trampoline_platform:  BASE_CDN + 'Models/tilebundles/trampoline/platform1_trampoline.glb',
    tile_trampoline_platform2: BASE_CDN + 'Models/tilebundles/trampoline/platform2_trampoline.glb',
    tile_trampoline_coin:      BASE_CDN + 'Models/tilebundles/trampoline/platformthreecoin_trampoline.glb',
    tile_trampoline_powerup:   BASE_CDN + 'Models/tilebundles/trampoline/platformpowerup_trampoline.glb',

    // ── Textures ─────────────────────────────────────────────────────────────
    skybox:       BASE_CDN + 'Textures/Game/skybox.jpg',
    logo:         BASE_CDN + 'Textures/General/logo.png',
    tex_coin:     BASE_CDN + 'Textures/General/Coin.png',
    tex_fragment: BASE_CDN + 'Textures/General/Fragments.png',
    bg_menu:      BASE_CDN + 'Textures/Menu/VH menu.jpg',
    bg_updateboard: BASE_CDN + 'Textures/Menu/updateboards/vhub_v1.00.png',

    // Powerup icons
    icon_void_wings:  BASE_CDN + 'Textures/Powerups/VoidWings.jpg',
    icon_lunar_drift: BASE_CDN + 'Textures/Powerups/LunarDrift.jpg',
    icon_coin_heaven: BASE_CDN + 'Textures/Powerups/Coinheaven.jpg',
    icon_rift_step:   BASE_CDN + 'Textures/Powerups/RiftStep.jpg',
    icon_hyperdrive:  BASE_CDN + 'Textures/Powerups/Hyperdrive.jpg',
    icon_big_tiles:   BASE_CDN + 'Textures/Powerups/BigTiles.jpg',
    icon_coin_frenzy: BASE_CDN + 'Textures/Powerups/Coin Frenzy.jpg',
    icon_score_surge: BASE_CDN + 'Textures/Powerups/ScoreSurge.jpg',

    // Item previews — balls
    preview_voidball:       BASE_CDN + 'Textures/ItemPreview/Balls/voidball.jpg',
    preview_beachball:      BASE_CDN + 'Textures/ItemPreview/Balls/beachballshop.jpg',
    preview_soccerball:     BASE_CDN + 'Textures/ItemPreview/Balls/soccerballshop.jpg',
    preview_cornball:       BASE_CDN + 'Textures/ItemPreview/Balls/cornball.jpg',
    preview_saturnball:     BASE_CDN + 'Textures/ItemPreview/Balls/saturnball.jpg',
    preview_voidmasterball: BASE_CDN + 'Textures/ItemPreview/Balls/voidmasterball.jpg',

    // Item previews — tile bundles
    preview_tile_void:        BASE_CDN + 'Textures/ItemPreview/TileBundles/Void.jpg',
    preview_tile_disco:       BASE_CDN + 'Textures/ItemPreview/TileBundles/Disco.png',
    preview_tile_trampoline:  BASE_CDN + 'Textures/ItemPreview/TileBundles/Trampoline.jpg',

    // Item previews — battle pass general
    preview_bp_coin:      BASE_CDN + 'Textures/ItemPreview/General/CoinBP.jpg',
    preview_bp_fragment:  BASE_CDN + 'Textures/ItemPreview/General/FragmentsBP.jpg',

    // Item previews — songs
    preview_song_ffa:    BASE_CDN + 'Textures/ItemPreview/Songs/voidffaisfun.jpg',
    preview_song_menu:   BASE_CDN + 'Textures/ItemPreview/Songs/menusong.jpg',
    preview_song_first:  BASE_CDN + 'Textures/ItemPreview/Songs/firstrendition.jpg',

    // ── Audio — SFX ──────────────────────────────────────────────────────────
    // New SFX set (NEWSFX). Source files are kept in their original lossless
    // .wav form where supplied that way.
    sfx_move:             BASE_CDN + 'Audio/SFX/Game/Move.wav',
    sfx_double_jump:      BASE_CDN + 'Audio/SFX/Game/DoubleJump.wav',
    sfx_boost:            BASE_CDN + 'Audio/SFX/Game/Boost.wav',
    sfx_boost_ready:      BASE_CDN + 'Audio/SFX/Game/BoostReady.wav',
    sfx_void_velocity:    BASE_CDN + 'Audio/SFX/Game/VoidVelocityIncreased.wav',
    sfx_button_hover:     BASE_CDN + 'Audio/SFX/Menu/ButtonHover.wav',
    sfx_button_press:     BASE_CDN + 'Audio/SFX/Menu/ButtonPress.wav',
    sfx_game_leave:       BASE_CDN + 'Audio/SFX/Game/GameLeave.wav',
    sfx_game_enter:       BASE_CDN + 'Audio/SFX/Game/GameEnter.wav',
    sfx_game_lose:        BASE_CDN + 'Audio/SFX/Game/GameLose.wav',
    sfx_slam:             BASE_CDN + 'Audio/SFX/Game/Slam.wav',
    sfx_coin_collect:     BASE_CDN + 'Audio/SFX/Game/CoinCollect.wav',
    sfx_powerup_collect:  BASE_CDN + 'Audio/SFX/Game/Powerups/PowerupBoxCollect.wav',
    sfx_reel_1:           BASE_CDN + 'Audio/SFX/Game/Powerups/PowerupReel1.wav',
    sfx_reel_2:           BASE_CDN + 'Audio/SFX/Game/Powerups/PowerupReel2.wav',
    sfx_reel_3:           BASE_CDN + 'Audio/SFX/Game/Powerups/PowerupReel3.wav',
    sfx_reel_4:           BASE_CDN + 'Audio/SFX/Game/Powerups/PowerupReel4.wav',
    sfx_reel_end:         BASE_CDN + 'Audio/SFX/Game/Powerups/PowerupReelEnded.wav',
    sfx_powerup_ended:    BASE_CDN + 'Audio/SFX/Game/Powerups/PowerupEnded.wav',
    sfx_voidwings_save:   BASE_CDN + 'Audio/SFX/Game/Powerups/VoidWingsSave.wav',
    sfx_lunar_ambience:   BASE_CDN + 'Audio/SFX/Game/Powerups/LunarDriftAmbience.wav',
    sfx_hyperdrive_amb:   BASE_CDN + 'Audio/SFX/Game/Powerups/HyperdriveAmbience.wav',
    sfx_coin_heaven_in:   BASE_CDN + 'Audio/SFX/Game/Powerups/CoinHeavenEnter.wav',
    sfx_coin_heaven_out:  BASE_CDN + 'Audio/SFX/Game/Powerups/CoinHeavenLeave.wav',
    sfx_rift_step:        BASE_CDN + 'Audio/SFX/Game/Powerups/RiftStepJump.wav',
    sfx_giant_tiles:      BASE_CDN + 'Audio/SFX/Game/Powerups/GiantTilesGrowth.wav',
    sfx_coin_frenzy:      BASE_CDN + 'Audio/SFX/Game/Powerups/CoinFrenzyCoinSpawn.wav',
    sfx_new_highscore:    BASE_CDN + 'Audio/SFX/Game/NewHighScore.wav',
    sfx_skip_1:           BASE_CDN + 'Audio/SFX/Game/Skips/Skip.wav',
    sfx_skip_2:           BASE_CDN + 'Audio/SFX/Game/Skips/SkipDouble.wav',
    sfx_skip_3:           BASE_CDN + 'Audio/SFX/Game/Skips/SkipTriple.wav',
    sfx_skip_4:           BASE_CDN + 'Audio/SFX/Game/Skips/SkipQuad.wav',
    sfx_skip_5:           BASE_CDN + 'Audio/SFX/Game/Skips/SkipPenta.wav',
    sfx_skip_ultra:       BASE_CDN + 'Audio/SFX/Game/Skips/SkipUltra.mp3',
    // Ball landing SFX
    sfx_void_soft:        BASE_CDN + 'Audio/SFX/balls/void/VoidBallLandSoft.wav',
    sfx_void_hard:        BASE_CDN + 'Audio/SFX/balls/void/VoidBallLandHard.wav',
    sfx_beach_soft:       BASE_CDN + 'Audio/SFX/balls/beach/BeachBallLandSoft.mp3',
    sfx_beach_hard:       BASE_CDN + 'Audio/SFX/balls/beach/BeachBallLandHard.wav',
    sfx_corn_soft:        BASE_CDN + 'Audio/SFX/balls/corn/CornBallLandSoft.wav',
    sfx_corn_hard:        BASE_CDN + 'Audio/SFX/balls/corn/CornBallLandHard.wav',
    sfx_saturn_soft:      BASE_CDN + 'Audio/SFX/balls/saturn/SaturnBallLandSoft.wav',
    sfx_saturn_hard:      BASE_CDN + 'Audio/SFX/balls/saturn/SaturnBallLandHard.wav',
    sfx_soccer_soft:      BASE_CDN + 'Audio/SFX/balls/soccer/SoccerBallLandSoft.wav',
    sfx_soccer_hard:      BASE_CDN + 'Audio/SFX/balls/soccer/SoccerBallLandHard.wav',
    // Powerup-specific SFX
    sfx_powerup_reel_end: BASE_CDN + 'Audio/SFX/Game/Powerups/PowerupReelEnded.wav',
    // ── Audio — Music ────────────────────────────────────────────────────────
    music_menu:     BASE_CDN + 'Audio/Music/VoidHopMenuTheme.mp3',
    music_game:     BASE_CDN + 'Audio/Music/VoidHopGameTheme.mp3',
    music_menu_og:  BASE_CDN + 'Audio/Music/VoidHopMenuThemeOG.mp3',
    music_ffa:      BASE_CDN + 'Audio/Music/VoidFFAisFUN.mp3',
};

// Screen artwork is preloaded by the screen that needs it (Shop, Inventory,
// or Void Pass) and awaited before that panel opens. Keep section-specific
// fetches out of this module so one screen does not download another screen's art.


// Shared resource cache. PlayCanvas Asset instances are scoped to an Application,
// while image requests can be shared for the lifetime of the page. This prevents
// repeated menu/game/shop visits from requesting the same resource again.
window.VoidHopResourceCache = (() => {
    const appAssetCaches = new WeakMap();
    const imagePromises = new Map();
    const imageLoads = new Map();
    let assetSerial = 0;
    const RETRY_DELAYS_MS = [650, 1300, 2600];
    const MAX_ATTEMPTS = RETRY_DELAYS_MS.length + 1;

    function makeAbortError(message = 'VoidHop loading was cancelled.') {
        const error = new Error(message);
        error.name = 'AbortError';
        return error;
    }
    const wait = (ms, signal = null) => new Promise((resolve, reject) => {
        if (signal?.aborted) { reject(makeAbortError()); return; }
        const timer = setTimeout(done, ms);
        function done() { signal?.removeEventListener('abort', abort); resolve(); }
        function abort() {
            clearTimeout(timer);
            signal?.removeEventListener('abort', abort);
            reject(makeAbortError());
        }
        signal?.addEventListener('abort', abort, { once: true });
    });

    async function retryLoad(loadAttempt, label = 'asset', signal = null) {
        let lastError = null;
        for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
            if (signal?.aborted) throw makeAbortError();
            try {
                return await loadAttempt(attempt);
            } catch (error) {
                if (signal?.aborted || error?.name === 'AbortError') throw makeAbortError();
                lastError = error instanceof Error ? error : new Error(String(error || 'Unknown load error'));
                if (attempt >= MAX_ATTEMPTS) break;
                console.warn(`[VoidHop Assets] ${label} failed (attempt ${attempt}/${MAX_ATTEMPTS}); retrying.`, lastError);
                await wait(RETRY_DELAYS_MS[attempt - 1], signal);
            }
        }

        const failure = new Error(`Could not load ${label} after ${MAX_ATTEMPTS} attempts. Please try again later.`);
        failure.cause = lastError;
        failure.assetLabel = label;
        failure.attempts = MAX_ATTEMPTS;
        throw failure;
    }

    // Try jsDelivr first. If it continues to fail, retry the exact same file
    // through GitHub Raw. With the service worker active, its virtual asset URL
    // already tries both hosts; this second stage also protects against a CDN
    // response that was HTTP 200 but contained an unusable model/image.
    async function retryLoadWithHostFallback(loadAttempt, url, label = 'asset', signal = null) {
        const rawFallbackUrl = getRawAssetFallbackUrl(url);
        try {
            return await retryLoad(() => loadAttempt(url), `${label} (jsDelivr first)`, signal);
        } catch (primaryError) {
            if (signal?.aborted || primaryError?.name === 'AbortError') throw makeAbortError();
            if (!rawFallbackUrl || rawFallbackUrl === url) throw primaryError;
            console.warn(`[VoidHop Assets] ${label} failed on the primary host; switching to GitHub Raw.`, primaryError);
            try {
                return await retryLoad(() => loadAttempt(rawFallbackUrl), `${label} (GitHub Raw fallback)`, signal);
            } catch (fallbackError) {
                if (signal?.aborted || fallbackError?.name === 'AbortError') throw makeAbortError();
                const combined = new Error(`${label} could not be loaded from jsDelivr or GitHub Raw. Please try again later.`);
                combined.primaryError = primaryError;
                combined.fallbackError = fallbackError;
                combined.cause = fallbackError;
                throw combined;
            }
        }
    }

    function getAppAssetCache(app) {
        let cache = appAssetCaches.get(app);
        if (!cache) {
            cache = new Map();
            appAssetCaches.set(app, cache);
        }
        return cache;
    }

    function loadPcAsset(app, type, url) {
        if (!app || !app.assets || !url || !type) {
            return Promise.reject(new Error('Cannot load an asset without an app, type, and URL.'));
        }

        const cache = getAppAssetCache(app);
        const key = `${type}|${url}`;
        const cached = cache.get(key);
        if (cached) return cached.promise;

        const entry = { asset: null, promise: null, controller: new AbortController(), pending: true, cancel: null };
        entry.cancel = () => entry.controller.abort();
        const loadAttempt = requestUrl => new Promise((resolve, reject) => {
            const signal = entry.controller.signal;
            if (signal.aborted) { reject(makeAbortError()); return; }
            const asset = new pc.Asset(`vh_cached_${type}_${++assetSerial}`, type, { url: requestUrl });
            entry.asset = asset;
            app.assets.add(asset);

            let settled = false;
            let timeout = null;
            let abortHandler = null;
            const cleanupFailedAsset = () => {
                try { app.assets.remove(asset); } catch (e) {}
                try { asset.unload(); } catch (e) {}
            };
            const finish = (fn, value) => {
                if (settled) return;
                settled = true;
                if (timeout) clearTimeout(timeout);
                if (abortHandler) signal.removeEventListener('abort', abortHandler);
                fn(value);
            };
            abortHandler = () => {
                cleanupFailedAsset();
                finish(reject, makeAbortError());
            };
            signal.addEventListener('abort', abortHandler, { once: true });
            if (signal.aborted) { abortHandler(); return; }

            const finishLoadedAsset = () => {
                if (!asset.resource) {
                    cleanupFailedAsset();
                    finish(reject, new Error(`Asset loaded without a usable resource: ${requestUrl}`));
                    return;
                }

                // A GLB is not considered ready until its container can actually
                // create a render entity. This prevents broken model resources
                // from passing the loading gate and failing later in a screen.
                if (type === 'container') {
                    let probe = null;
                    try {
                        if (typeof asset.resource.instantiateRenderEntity !== 'function') {
                            throw new Error(`Model container has no render-instantiation method: ${requestUrl}`);
                        }
                        probe = asset.resource.instantiateRenderEntity();
                        if (!probe) throw new Error(`Model container did not create a render entity: ${requestUrl}`);
                    } catch (error) {
                        cleanupFailedAsset();
                        finish(reject, error);
                        return;
                    } finally {
                        try { probe?.destroy(); } catch (e) {}
                    }
                }

                finish(resolve, asset);
            };

            asset.once('load', finishLoadedAsset);
            asset.once('error', err => {
                cleanupFailedAsset();
                const reason = typeof err === 'string'
                    ? err
                    : (err?.message || err?.error || 'The asset server rejected the request.');
                finish(reject, err instanceof Error ? err : new Error(`Failed to load ${requestUrl}: ${reason}`));
            });

            timeout = setTimeout(() => {
                cleanupFailedAsset();
                finish(reject, new Error(`Timed out loading asset: ${requestUrl}`));
            }, 45000);

            if (asset.resource || asset.loaded) {
                finishLoadedAsset();
            } else {
                try {
                    app.assets.load(asset);
                } catch (error) {
                    cleanupFailedAsset();
                    finish(reject, error);
                }
            }
        });

        entry.promise = retryLoadWithHostFallback(loadAttempt, url, `3D asset ${url}`, entry.controller.signal).catch(error => {
            if (cache.get(key) === entry) cache.delete(key);
            throw error;
        }).finally(() => {
            entry.pending = false;
            entry.cancel = null;
        });
        cache.set(key, entry);
        return entry.promise;
    }

    function getPcAsset(app, type, url) {
        const cache = app && appAssetCaches.get(app);
        return cache?.get(`${type}|${url}`)?.asset || null;
    }

    function loadImageOnce(url) {
        return new Promise((resolve, reject) => {
            const img = new Image();
            img.decoding = 'async';
            let settled = false;
            const record = { cancel: null };
            const timeout = setTimeout(() => {
                img.onload = null;
                img.onerror = null;
                try { img.removeAttribute('src'); } catch (e) {}
                finish(reject, new Error(`Timed out loading image: ${url}`));
            }, 25000);
            const finish = (fn, value) => {
                if (settled) return;
                settled = true;
                clearTimeout(timeout);
                if (imageLoads.get(url) === record) imageLoads.delete(url);
                img.onload = null;
                img.onerror = null;
                fn(value);
            };
            record.cancel = () => {
                if (settled) return;
                try { img.removeAttribute('src'); } catch (e) {}
                finish(reject, makeAbortError());
            };
            imageLoads.set(url, record);
            img.onload = async () => {
                try {
                    if (typeof img.decode === 'function') await img.decode();
                    if (img.naturalWidth > 0 && img.naturalHeight > 0) finish(resolve, img);
                    else finish(reject, new Error(`Image decoded without usable dimensions: ${url}`));
                } catch (error) {
                    finish(reject, new Error(`Image could not be decoded: ${url}: ${error?.message || error}`));
                }
            };
            img.onerror = () => finish(reject, new Error(`Image request failed: ${url}`));
            try {
                img.src = url;
                if (img.complete && img.naturalWidth > 0 && img.naturalHeight > 0) finish(resolve, img);
            } catch (error) { finish(reject, error); }
        });
    }

    function getImagePromise(url) {
        let promise = imagePromises.get(url);
        if (promise) return promise;

        promise = retryLoadWithHostFallback(loadImageOnce, url, `image ${url}`)
            .then(image => ({ url, ok: true, image }))
            .catch(error => {
                if (imagePromises.get(url) === promise) imagePromises.delete(url);
                throw error;
            });
        imagePromises.set(url, promise);
        return promise;
    }

    function preloadImages(urls, onProgress) {
        const uniqueUrls = [...new Set((urls || []).filter(Boolean))];
        let completed = 0;
        if (!uniqueUrls.length) {
            if (onProgress) onProgress(1);
            return Promise.resolve([]);
        }

        const tasks = uniqueUrls.map(url => getImagePromise(url).finally(() => {
            completed++;
            if (onProgress) onProgress(completed / uniqueUrls.length);
        }));

        return Promise.allSettled(tasks).then(results => {
            const failed = results
                .map((result, index) => result.status === 'rejected'
                    ? { url: uniqueUrls[index], error: result.reason }
                    : null)
                .filter(Boolean);
            if (failed.length) {
                const error = new Error(
                    `${failed.length} of ${uniqueUrls.length} required image(s) could not be loaded. Please try again later.`
                );
                error.failures = failed;
                throw error;
            }
            return results.map(result => result.value);
        });
    }

    function cancelPendingLoads(app) {
        const cache = app && appAssetCaches.get(app);
        if (cache) {
            cache.forEach(entry => {
                if (entry?.pending) {
                    try { entry.cancel?.(); } catch (error) {}
                }
            });
            cache.clear();
        }
        [...imageLoads.values()].forEach(load => {
            try { load.cancel?.(); } catch (error) {}
        });
        imagePromises.clear();
    }
    return { loadPcAsset, getPcAsset, preloadImages, retryLoad, retryLoadWithHostFallback, cancelPendingLoads, maxAttempts: MAX_ATTEMPTS };
})();

class AssetLoader {
    constructor(app) {
        this.app = app;
        this.assets = {};
        this._bundleGeneration = 0;
    }

    // Takes a flat { name: { type, url } } map. Required assets must all load;
    // a failed resource rejects the batch instead of silently storing null.
    load(assetMap, onComplete, onProgress) {
        const entries = Object.entries(assetMap || {});
        const total = entries.length;
        let loaded = 0;
        const loadedAssets = {};

        if (total === 0) {
            if (onProgress) onProgress(1);
            if (onComplete) onComplete(this.assets);
            return Promise.resolve(this.assets);
        }

        const tasks = entries.map(async ([name, descriptor]) => {
            try {
                const { type, url } = descriptor || {};
                if (!type || !url) throw new Error(`Asset "${name}" has no valid type or URL.`);
                const asset = await VoidHopResourceCache.loadPcAsset(this.app, type, url);
                loadedAssets[name] = asset;
                return asset;
            } catch (error) {
                console.warn(`Failed to load required asset: ${name}`, error);
                const wrapped = new Error(`Required asset "${name}" failed to load: ${error?.message || error}`);
                wrapped.cause = error;
                wrapped.assetName = name;
                throw wrapped;
            } finally {
                loaded++;
                if (onProgress) onProgress(loaded / total);
            }
        });

        return Promise.allSettled(tasks).then(results => {
            const failures = results.filter(result => result.status === 'rejected').map(result => result.reason);
            if (failures.length) {
                const error = new Error(
                    `${failures.length} required 3D asset(s) could not be loaded. Please try again later.`
                );
                error.failures = failures;
                throw error;
            }
            // Commit only after every required asset succeeds. A failed batch
            // must not overwrite resources used by the currently open screen.
            Object.assign(this.assets, loadedAssets);
            if (onComplete) onComplete(this.assets);
            return this.assets;
        });
    }

    loadBundle(bundle, slotMap, onComplete, onProgress) {
        if (!bundle || !bundle.tiles) {
            if (typeof onProgress === 'function') onProgress(1);
            if (onComplete) onComplete(this.assets);
            return Promise.resolve(this.assets);
        }

        const generation = ++this._bundleGeneration;
        const toLoad = [];
        Object.entries(bundle.tiles).forEach(([slot, tile]) => {
            const name = slotMap[slot];
            if (!name || !tile || !tile.tileUrl) return;
            const current = this.assets[name];
            if (current && current.resource && current.file && current.file.url === tile.tileUrl) return;
            toLoad.push({ name, url: tile.tileUrl });
        });

        if (!toLoad.length) {
            if (typeof onProgress === 'function') onProgress(1);
            if (onComplete) onComplete(this.assets);
            return Promise.resolve(this.assets);
        }

        let completed = 0;
        const loadedBundleAssets = {};
        const tasks = toLoad.map(async ({ name, url }) => {
            try {
                const asset = await VoidHopResourceCache.loadPcAsset(this.app, 'container', url);
                if (!asset?.resource) throw new Error(`Loaded bundle asset has no model resource: ${url}`);
                loadedBundleAssets[name] = asset;
                return asset;
            } catch (error) {
                console.warn(`Failed to load required bundle asset: ${name}`, error);
                const wrapped = new Error(`Required platform asset "${name}" failed to load: ${error?.message || error}`);
                wrapped.cause = error;
                wrapped.assetName = name;
                throw wrapped;
            } finally {
                completed++;
                if (typeof onProgress === 'function') onProgress(completed / toLoad.length);
            }
        });

        return Promise.allSettled(tasks).then(results => {
            const failures = results.filter(result => result.status === 'rejected').map(result => result.reason);
            if (failures.length) {
                const error = new Error(`${failures.length} platform model(s) could not be loaded. Please try again later.`);
                error.failures = failures;
                throw error;
            }
            // Swap the full set only after all of its models succeeded.
            // If a newer selection was requested, leave that newer selection
            // in charge and do not commit this stale result.
            if (generation === this._bundleGeneration) {
                Object.assign(this.assets, loadedBundleAssets);
                if (onComplete) onComplete(this.assets);
            }
            return this.assets;
        });
    }

    get(name) {
        return this.assets[name] || null;
    }

    unloadAll() {
        // Assets are shared by URL for this Application. Clearing aliases must
        // not unload resources still used by other scenes or cached previews.
        this.assets = {};
    }
}