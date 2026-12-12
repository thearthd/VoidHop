const SFX_BASE   = ASSET_URLS.sfx_move.replace('Game/Move.wav', '');   // kept for compat, not used below
const MUSIC_BASE = ASSET_URLS.music_menu.replace('Audio/Music/VoidHopMenuTheme.mp3', ''); // same

const SOUND_DEFS = {
    move:                 { src: ASSET_URLS.sfx_move,            baseVolume: 0.5 },
    double_jump:          { src: ASSET_URLS.sfx_double_jump,     baseVolume: 0.8 },
    boost:                { src: ASSET_URLS.sfx_boost,           baseVolume: 0.9 },
    boost_ready:          { src: ASSET_URLS.sfx_boost_ready,     baseVolume: 0.7 },
    void_velocity_up:     { src: ASSET_URLS.sfx_void_velocity,   baseVolume: 0.8 },
    button_hover:         { src: ASSET_URLS.sfx_button_hover,    baseVolume: 0.4 },
    button_press:         { src: ASSET_URLS.sfx_button_press,    baseVolume: 0.6 },
    game_leave:           { src: ASSET_URLS.sfx_game_leave,      baseVolume: 0.7 },
    game_enter:           { src: ASSET_URLS.sfx_game_enter,      baseVolume: 0.7 },
    game_lose:            { src: ASSET_URLS.sfx_game_lose,       baseVolume: 0.9 },
    coin_collect:         { src: ASSET_URLS.sfx_coin_collect,    baseVolume: 0.3 },
    powerup_collect:      { src: ASSET_URLS.sfx_powerup_collect, baseVolume: 0.8 },
    reel_1:               { src: ASSET_URLS.sfx_reel_1,          baseVolume: 0.6 },
    reel_2:               { src: ASSET_URLS.sfx_reel_2,          baseVolume: 0.6 },
    reel_3:               { src: ASSET_URLS.sfx_reel_3,          baseVolume: 0.6 },
    reel_4:               { src: ASSET_URLS.sfx_reel_4,          baseVolume: 0.6 },
    reel_end:             { src: ASSET_URLS.sfx_reel_end,        baseVolume: 0.9 },
    powerup_ended:        { src: ASSET_URLS.sfx_powerup_ended,   baseVolume: 0.7 },
    voidwings_save:       { src: ASSET_URLS.sfx_voidwings_save,  baseVolume: 1.0 },
    lunar_drift_ambience: { src: ASSET_URLS.sfx_lunar_ambience,  baseVolume: 0.5 },
    hyperdrive_ambience:  { src: ASSET_URLS.sfx_hyperdrive_amb,  baseVolume: 0.5 },
    coin_heaven_enter:    { src: ASSET_URLS.sfx_coin_heaven_in,  baseVolume: 0.8 },
    coin_heaven_leave:    { src: ASSET_URLS.sfx_coin_heaven_out, baseVolume: 0.8 },
    rift_step_jump:       { src: ASSET_URLS.sfx_rift_step,       baseVolume: 0.8 },
    giant_tiles_growth:   { src: ASSET_URLS.sfx_giant_tiles,     baseVolume: 0.7 },
    coin_frenzy_spawn:    { src: ASSET_URLS.sfx_coin_frenzy,     baseVolume: 0.6 },
    new_high_score:       { src: ASSET_URLS.sfx_new_highscore,   baseVolume: 1.0 },
    skip_1:               { src: ASSET_URLS.sfx_skip_1,          baseVolume: 0.6 },
    skip_2:               { src: ASSET_URLS.sfx_skip_2,          baseVolume: 0.65 },
    skip_3:               { src: ASSET_URLS.sfx_skip_3,          baseVolume: 0.7 },
    skip_4:               { src: ASSET_URLS.sfx_skip_4,          baseVolume: 0.75 },
    skip_5:               { src: ASSET_URLS.sfx_skip_5,          baseVolume: 0.8 },
    skip_ultra:           { src: ASSET_URLS.sfx_skip_ultra,      baseVolume: 0.9 },
    slamstart_default:    { src: ASSET_URLS.sfx_slam,            baseVolume: 0.8 },
    void_land_soft:       { src: ASSET_URLS.sfx_void_soft,       baseVolume: 0.5 },
    void_land_hard:       { src: ASSET_URLS.sfx_void_hard,       baseVolume: 0.7 },
    beach_land_soft:      { src: ASSET_URLS.sfx_beach_soft,      baseVolume: 0.5 },
    beach_land_hard:      { src: ASSET_URLS.sfx_beach_hard,      baseVolume: 0.7 },
    corn_land_soft:       { src: ASSET_URLS.sfx_corn_soft,       baseVolume: 0.5 },
    corn_land_hard:       { src: ASSET_URLS.sfx_corn_hard,       baseVolume: 0.7 },
    saturn_land_soft:     { src: ASSET_URLS.sfx_saturn_soft,     baseVolume: 0.5 },
    saturn_land_hard:     { src: ASSET_URLS.sfx_saturn_hard,     baseVolume: 0.7 },
    soccer_land_soft:     { src: ASSET_URLS.sfx_soccer_soft,     baseVolume: 0.5 },
    soccer_land_hard:     { src: ASSET_URLS.sfx_soccer_hard,     baseVolume: 0.7 },

    menu:                 { src: ASSET_URLS.music_menu,          baseVolume: 0.6 },
    menu_ffa:             { src: ASSET_URLS.music_ffa,           baseVolume: 0.6 },
    menu_og:              { src: ASSET_URLS.music_menu_og,       baseVolume: 0.6 },
    game:                 { src: ASSET_URLS.music_game,          baseVolume: 0.6 },
};

const MUSIC_IDS = new Set(['menu', 'menu_ffa', 'menu_og', 'game']);
const ALL_MUSIC_IDS = ['menu', 'menu_ffa', 'menu_og', 'game'];
const MENU_MUSIC_IDS = ['menu', 'menu_ffa', 'menu_og'];

class AudioManager {
constructor(saveData) {
    this.saveData = saveData;
    this._loops = {};          // id -> currently playing looped Audio
    this._pausedLoops = new Set(); // ids paused by pauseAll(), resumed by resumeAll()
    this._pool = {};           // id -> preloaded Audio element (uses a fully downloaded Blob URL)
    this._audioBlobUrls = new Map(); // original URL -> local Blob URL; prevents late CDN requests
    this._audioFetchPromises = new Map();
    this._soundLoadPromises = new Map();
    this._lazySoundRequests = new Set();
    this._failedAudioIds = new Set();
    this._shutdown = false;
    this._shutdownGeneration = 0;
    this._fetchControllers = new Set();
    this._pendingAudioCancels = new Set();
    this._fadeTimers = new Set();
    this._reelTimer = null;
    this._reelIndex = 0;
    this._ambience = {};       // id -> { audio, fadingOut, isStillActive, _onEnded }
    this._oneshots = new Set(); // track all fire-and-forget Audio elements
    this._menuPulseAnalyzer = null;
    this._menuPulseFreqData = null;
    this._visibilityPausedAudio = new Set();
    this._backgrounded = !!document.hidden;
    this._pauseForBackground = () => {
        this._backgrounded = true;
        const managed = new Set([
            ...Object.values(this._loops),
            ...Object.values(this._ambience).map(state => state?.audio).filter(Boolean),
            ...this._oneshots,
        ]);
        managed.forEach(audio => {
            if (audio && !audio.paused && !audio.ended) {
                this._visibilityPausedAudio.add(audio);
                try { audio.pause(); } catch (_) {}
            }
        });
        this._audioCtx?.suspend?.().catch?.(() => {});
    };
    this._resumeIfAppCanPlay = () => {
        if (document.hidden || window._voidhopApp?.currentGame?._paused) return;
        this._backgrounded = false;
        this._resumeVisibilityPausedAudio();
    };
    this._onDocumentVisibilityChange = () => {
        if (document.hidden) this._pauseForBackground();
        else this._resumeIfAppCanPlay();
    };
    this._onWindowBlur = () => this._pauseForBackground();
    this._onWindowFocus = () => this._resumeIfAppCanPlay();
    document.addEventListener('visibilitychange', this._onDocumentVisibilityChange);
    window.addEventListener('blur', this._onWindowBlur);
    window.addEventListener('focus', this._onWindowFocus);
}

_resumeVisibilityPausedAudio() {
    this._visibilityPausedAudio.forEach(audio => {
        if (audio && !audio.ended) audio.play().catch(() => {});
    });
    this._visibilityPausedAudio.clear();
    if (this._audioCtx?.state === 'suspended') this._audioCtx.resume().catch(() => {});
}


getMenuAnalyzer() {
    // Keep this analyser dedicated to the menu spectrum. Its 256-point FFT
    // and FPS-based smoothing are the original visualizer settings.
    const audio = MENU_MUSIC_IDS.map(id => this._loops[id]).find(Boolean);
    if (!audio) return null;

    if (this._menuAnalyzerSource && this._menuAnalyzerAudio !== audio) {
        try { this._menuAnalyzerSource.disconnect(); } catch(e) {}
        try { this._menuAnalyzer?.disconnect(); } catch(e) {}
        try { this._menuPulseAnalyzer?.disconnect(); } catch(e) {}
        this._menuAnalyzerSource = null;
        this._menuAnalyzer = null;
        this._menuPulseAnalyzer = null;
        this._menuFreqData = null;
        this._menuPulseFreqData = null;
        this._menuAnalyzerAudio = null;
    }

    if (this._menuAnalyzer && this._menuAnalyzerSource && this._menuPulseAnalyzer) {
        return this._menuAnalyzer;
    }

    try {
        if (!this._audioCtx) {
            this._audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        }
        if (this._audioCtx.state === 'suspended') this._audioCtx.resume();

        const source = this._audioCtx.createMediaElementSource(audio);
        const spectrumAnalyzer = this._audioCtx.createAnalyser();
        spectrumAnalyzer.fftSize = 256;
        const specFps = this.saveData.graphics?.spectrumFps ?? 30;
        spectrumAnalyzer.smoothingTimeConstant = Math.max(0.1, Math.min(0.95, specFps / 75));

        // A separate high-resolution analyser drives only the camera pulse.
        // AnalyserNodes pass audio through, so the serial chain preserves the
        // original music output level while keeping the spectrum data unchanged.
        const pulseAnalyzer = this._audioCtx.createAnalyser();
        pulseAnalyzer.fftSize = 2048;
        pulseAnalyzer.smoothingTimeConstant = 0.12;

        source.connect(spectrumAnalyzer);
        spectrumAnalyzer.connect(pulseAnalyzer);
        pulseAnalyzer.connect(this._audioCtx.destination);

        this._menuAnalyzerAudio = audio;
        this._menuAnalyzerSource = source;
        this._menuAnalyzer = spectrumAnalyzer;
        this._menuFreqData = new Uint8Array(spectrumAnalyzer.frequencyBinCount);
        this._menuPulseAnalyzer = pulseAnalyzer;
        this._menuPulseFreqData = new Uint8Array(pulseAnalyzer.frequencyBinCount);

        return spectrumAnalyzer;
    } catch(e) {
        console.warn('[VoidHop Audio] Could not create menu analyzers:', e);
        return null;
    }
}

getMenuPulseAnalyzer() {
    if (!this._menuPulseAnalyzer) this.getMenuAnalyzer();
    return this._menuPulseAnalyzer || null;
}

updateAnalyzerSmoothing() {
    if (!this._menuAnalyzer) return;
    const specFps = this.saveData.graphics?.spectrumFps ?? 30;
    this._menuAnalyzer.smoothingTimeConstant = Math.max(0.1, Math.min(0.95, specFps / 75));
}

getMenuFrequencyData() {
    if (!this._menuAnalyzer || !this._menuFreqData) return null;
    this._menuAnalyzer.getByteFrequencyData(this._menuFreqData);
    return this._menuFreqData;
}

getMenuPulseFrequencyData() {
    const analyzer = this.getMenuPulseAnalyzer();
    if (!analyzer || !this._menuPulseFreqData) return null;
    analyzer.getByteFrequencyData(this._menuPulseFreqData);
    return this._menuPulseFreqData;
}

cleanupMenuAnalyzer() {
    if (this._menuAnalyzerSource) {
        try { this._menuAnalyzerSource.disconnect(); } catch(e) {}
        this._menuAnalyzerSource = null;
    }
    if (this._menuAnalyzer) {
        try { this._menuAnalyzer.disconnect(); } catch(e) {}
    }
    if (this._menuPulseAnalyzer) {
        try { this._menuPulseAnalyzer.disconnect(); } catch(e) {}
    }
    this._menuAnalyzer = null;
    this._menuPulseAnalyzer = null;
    this._menuFreqData = null;
    this._menuPulseFreqData = null;
    this._menuAnalyzerAudio = null;
}

// --- section-aware audio loading --------------------------------------------
// Only the audio needed by the current screen is preloaded. Other configured
// sounds are fetched once on first use and then kept in the shared audio pool.
async _fetchAudioBlob(src) {
    if (this._shutdown) {
        const error = new Error('Audio loading was cancelled.');
        error.name = 'AbortError';
        throw error;
    }
    const cached = this._audioBlobUrls.get(src);
    if (cached) return cached;

    let pending = this._audioFetchPromises.get(src);
    if (!pending) {
        pending = (async () => {
            const fallbackUrl = (() => {
                try { return window.__VOIDHOP_GET_RAW_ASSET_URL__?.(src) || null; }
                catch (_) { return null; }
            })();
            const urls = [src];
            if (fallbackUrl && fallbackUrl !== src) urls.push(fallbackUrl);
            let lastError = null;

            // A controlled service worker already makes a jsDelivr-first,
            // GitHub-Raw-second request. Keeping the direct fallback here too
            // protects audio if the CDN returns a 200 response with bad data.
            for (let index = 0; index < urls.length; index++) {
                if (this._shutdown) {
                    const error = new Error('Audio loading was cancelled.');
                    error.name = 'AbortError';
                    throw error;
                }
                const requestUrl = urls[index];
                const controller = new AbortController();
                this._fetchControllers.add(controller);
                let timedOut = false;
                const timeout = setTimeout(() => {
                    timedOut = true;
                    controller.abort();
                }, 30000);
                try {
                    const response = await fetch(requestUrl, {
                        method: 'GET',
                        mode: 'cors',
                        credentials: 'omit',
                        cache: 'no-cache',
                        signal: controller.signal
                    });
                    if (!response.ok) throw new Error(`HTTP ${response.status} from ${requestUrl}`);
                    const blob = await response.blob();
                    if (!blob || !blob.size) throw new Error(`The audio file was empty: ${requestUrl}`);
                    const objectUrl = URL.createObjectURL(blob);
                    this._audioBlobUrls.set(src, objectUrl);
                    if (index > 0) {
                        console.warn(`[VoidHop Audio] Primary host failed; loaded ${src} from GitHub Raw.`);
                    }
                    return objectUrl;
                } catch (error) {
                    if (this._shutdown) {
                        const cancelled = new Error('Audio loading was cancelled.');
                        cancelled.name = 'AbortError';
                        throw cancelled;
                    }
                    lastError = timedOut
                        ? new Error(`Audio request timed out after 30 seconds: ${requestUrl}`)
                        : (error instanceof Error ? error : new Error(String(error)));
                    if (index === 0 && urls.length > 1) {
                        console.warn(`[VoidHop Audio] jsDelivr request failed; trying GitHub Raw for ${src}.`, lastError);
                    } else if (error?.name === 'AbortError' && !timedOut) {
                        const cancelled = new Error('Audio loading was cancelled.');
                        cancelled.name = 'AbortError';
                        throw cancelled;
                    }
                } finally {
                    clearTimeout(timeout);
                    this._fetchControllers.delete(controller);
                }
            }

            const failure = new Error(`Audio file could not be loaded from jsDelivr or GitHub Raw: ${src}`);
            failure.cause = lastError;
            throw failure;
        })().finally(() => this._audioFetchPromises.delete(src));
        this._audioFetchPromises.set(src, pending);
    }
    return pending;
}

_ensureSoundReadyWithRetry(id) {
    if (this._shutdown) {
        const error = new Error('Audio loading was cancelled.');
        error.name = 'AbortError';
        return Promise.reject(error);
    }
    if (!window.VoidHopResourceCache?.retryLoad) return this._ensureSoundReady(id);
    return window.VoidHopResourceCache.retryLoad(
        () => this._ensureSoundReady(id),
        `audio asset ${id}`
    );
}

async _prepareAudioElement(objectUrl, id) {
    const audio = new Audio();
    audio.preload = 'auto';
    audio.src = objectUrl;

    const ready = await new Promise(resolve => {
        let settled = false;
        let cancelPrepare = null;
        const finish = ok => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            audio.removeEventListener('loadeddata', onReady);
            audio.removeEventListener('canplaythrough', onReady);
            audio.removeEventListener('error', onError);
            if (cancelPrepare) this._pendingAudioCancels.delete(cancelPrepare);
            resolve(ok);
        };
        const onReady = () => finish(true);
        const onError = () => finish(false);
        const timer = setTimeout(() => finish(audio.readyState >= 2), 10000);
        cancelPrepare = () => {
            try { audio.pause(); audio.removeAttribute('src'); audio.load(); } catch (_) {}
            finish(false);
        };
        this._pendingAudioCancels.add(cancelPrepare);
        audio.addEventListener('loadeddata', onReady, { once: true });
        audio.addEventListener('canplaythrough', onReady, { once: true });
        audio.addEventListener('error', onError, { once: true });
        audio.load();
        if (audio.readyState >= 2) finish(true);
    });

    if (!ready) {
        try { audio.pause(); } catch (_) {}
        try { audio.removeAttribute('src'); audio.load(); } catch (_) {}
        throw new Error(`Audio element could not decode or prepare: ${id}`);
    }
    return audio;
}

_ensureSoundReady(id) {
    if (this._shutdown) {
        const error = new Error('Audio loading was cancelled.');
        error.name = 'AbortError';
        return Promise.reject(error);
    }
    const generation = this._shutdownGeneration;
    if (this._pool[id]) return Promise.resolve(this._pool[id]);
    const existing = this._soundLoadPromises.get(id);
    if (existing) return existing;

    const def = SOUND_DEFS[id];
    if (!def || !def.src) return Promise.reject(new Error(`Unknown audio asset: ${id}`));

    const promise = (async () => {
        let objectUrl = await this._fetchAudioBlob(def.src);
        if (this._shutdown || generation !== this._shutdownGeneration) {
            const error = new Error('Audio loading was cancelled.');
            error.name = 'AbortError';
            throw error;
        }
        if (this._pool[id]) return this._pool[id];

        let audio;
        try {
            audio = await this._prepareAudioElement(objectUrl, id);
        } catch (primaryDecodeError) {
            if (this._shutdown || generation !== this._shutdownGeneration) {
                const error = new Error('Audio loading was cancelled.');
                error.name = 'AbortError';
                throw error;
            }
            // A host can return HTTP 200 with a truncated or invalid audio file.
            // If that happens, bypass the service-worker/CDN response and try
            // the exact file directly from GitHub Raw before giving up.
            let rawFallbackUrl = null;
            try { rawFallbackUrl = window.__VOIDHOP_GET_RAW_ASSET_URL__?.(def.src) || null; }
            catch (_) {}
            if (!rawFallbackUrl || rawFallbackUrl === def.src) throw primaryDecodeError;

            console.warn(`[VoidHop Audio] Downloaded audio could not be prepared; forcing GitHub Raw fallback for ${id}.`, primaryDecodeError);
            const staleObjectUrl = this._audioBlobUrls.get(def.src);
            this._audioBlobUrls.delete(def.src);
            if (staleObjectUrl) {
                try { URL.revokeObjectURL(staleObjectUrl); } catch (_) {}
            }

            objectUrl = await this._fetchAudioBlob(rawFallbackUrl);
            if (this._shutdown || generation !== this._shutdownGeneration) {
                const error = new Error('Audio loading was cancelled.');
                error.name = 'AbortError';
                throw error;
            }
            this._audioBlobUrls.set(def.src, objectUrl);
            try {
                audio = await this._prepareAudioElement(objectUrl, id);
            } catch (fallbackDecodeError) {
                fallbackDecodeError.primaryDecodeError = primaryDecodeError;
                throw fallbackDecodeError;
            }
        }

        if (this._shutdown || generation !== this._shutdownGeneration) {
            try { audio.pause(); audio.removeAttribute('src'); audio.load(); } catch (_) {}
            const error = new Error('Audio loading was cancelled.');
            error.name = 'AbortError';
            throw error;
        }
        this._pool[id] = audio;
        this._failedAudioIds.delete(id);
        return audio;
    })().catch(error => {
        if (error?.name !== 'AbortError' && generation === this._shutdownGeneration) this._failedAudioIds.add(id);
        throw error;
    }).finally(() => this._soundLoadPromises.delete(id));

    this._soundLoadPromises.set(id, promise);
    return promise;
}

preload(ids, onProgress) {
    const requested = [...new Set((Array.isArray(ids) ? ids : []).filter(id => !!SOUND_DEFS[id]))];
    if (!requested.length) {
        if (typeof onProgress === 'function') onProgress(1, 'NO AUDIO REQUIRED');
        return Promise.resolve({ total: 0, loaded: 0, failed: 0, failedIds: [] });
    }

    requested.forEach(id => this._failedAudioIds.delete(id));
    const queue = requested.slice();
    const failedIds = [];
    let completed = 0;
    const report = id => {
        completed++;
        if (typeof onProgress === 'function') onProgress(completed / requested.length, `PREPARING AUDIO ${completed}/${requested.length}`);
    };

    const worker = async () => {
        while (queue.length) {
            const id = queue.shift();
            try {
                await this._ensureSoundReadyWithRetry(id);
            } catch (error) {
                failedIds.push(id);
                console.warn('[VoidHop Audio] Could not prepare audio asset:', id, error);
            } finally {
                report(id);
            }
        }
    };

    return Promise.all(Array.from({ length: Math.min(4, requested.length) }, () => worker()))
        .then(() => {
            const result = {
                total: requested.length,
                loaded: requested.length - failedIds.length,
                failed: failedIds.length,
                failedIds
            };
            if (failedIds.length) {
                const error = new Error(
                    `${failedIds.length} required audio asset(s) could not be loaded. Please try again later.`
                );
                error.failedIds = failedIds.slice();
                throw error;
            }
            return result;
        });
}

// Kept for compatibility with older callers, but the app no longer invokes it
// during startup. Prefer preload([...ids]) for a particular screen or mode.
preloadAll(onProgress) {
    return this.preload(Object.keys(SOUND_DEFS), onProgress);
}

pauseAll() {
    // Pause loops (music etc.) and remember exactly which ones we paused.
    this._pausedLoops.clear();
    Object.entries(this._loops).forEach(([id, a]) => {
        if (a.paused) return;
        this._pausedLoops.add(id);
        a.pause();
    });
    // Pause ambience
    Object.values(this._ambience).forEach(s => { if (s.audio) s.audio.pause(); });
    // Pause all in-flight one-shots
    this._oneshots.forEach(a => a.pause());
    // Freeze the reel cycling interval
    if (this._reelTimer) {
        clearInterval(this._reelTimer);
        this._reelTimer = 'paused'; // sentinel so we know it was active
    }
}

resumeAll() {
    // resumeAll is called only when the player explicitly resumes gameplay.
    this._backgrounded = false;
    this._resumeVisibilityPausedAudio();
    this._pausedLoops.forEach(id => {
        const audio = this._loops[id];
        if (audio) audio.play().catch(() => {});
    });
    this._pausedLoops.clear();
    Object.values(this._ambience).forEach(s => {
        if (s.audio && !s.fadingOut) s.audio.play().catch(() => {});
    });
    this._oneshots.forEach(a => a.play().catch(() => {}));
    // Restart reel interval if it was running
    if (this._reelTimer === 'paused') {
        this._reelTimer = null;
        this.startPowerupReel(); // resumes cycling from current index
    }
}

// --- volume helpers ----------------------------------------------------------
_categoryVolume(id) {
    return MUSIC_IDS.has(id)
        ? (this.saveData.musicVolume ?? 0.5)
        : (this.saveData.sfxVolume ?? 0.8);
}

_resolvedVolume(id) {
    const def = SOUND_DEFS[id];
    const base = def ? def.baseVolume : 1.0;
    return base * this._categoryVolume(id);
}

// Call this whenever sfxVolume or musicVolume changes (from the options slider)
// to update every currently-playing sound live.
refreshAllVolumes() {
    Object.entries(this._loops).forEach(([id, a]) => { a.volume = this._resolvedVolume(id); });
    Object.entries(this._ambience).forEach(([id, state]) => {
        if (state.audio && !state.fadingOut) state.audio.volume = this._resolvedVolume(id);
    });
}

// --- core one-shot / loop playback -------------------------------------------
_play(id, loop = false) {
    if (this._shutdown) return null;
    // Visibility pause must also block sounds whose lazy-load promise resolves
    // after the user has switched away from this tab/application.
    if (typeof document !== 'undefined' && (document.hidden || this._backgrounded)) return null;
    if (loop && this._loops[id]) {
        // Never hand a previously routed/paused element back to a caller that
        // expects playback to start now. Replace it with a clean playback
        // element built from the same fully downloaded Blob URL.
        const old = this._loops[id];
        try { old.pause(); old.currentTime = 0; } catch (e) {}
        delete this._loops[id];
        this._pausedLoops.delete(id);
    }

    const pooledAudio = this._pool[id];
    if (!pooledAudio) {
        if (SOUND_DEFS[id]) {
            // Rare/unselected sounds are lazy-loaded once. Screen-specific
            // preload groups normally prepare important sounds before play.
            if (!this._failedAudioIds.has(id) && !this._lazySoundRequests.has(id)) {
                this._lazySoundRequests.add(id);
                const generation = this._shutdownGeneration;
                this._ensureSoundReadyWithRetry(id)
                    .then(() => {
                        if (!this._shutdown && generation === this._shutdownGeneration) this._play(id, loop);
                    })
                    .catch(() => {})
                    .finally(() => this._lazySoundRequests.delete(id));
            }
            return null;
        }
        console.warn(`[VoidHop Audio] Ignored unconfigured sound id: ${id}`);
        return null;
    }

    // One-shots may overlap, so create a playback element from the already
    // downloaded Blob URL. This never contacts the remote asset host.
    const audio = new Audio(pooledAudio.src);
    audio.loop = loop;
    audio.volume = this._resolvedVolume(id);
    try { audio.currentTime = 0; } catch (e) {}
    const playAttempt = audio.play();
    if (playAttempt && typeof playAttempt.then === 'function') {
        if (MUSIC_IDS.has(id)) {
            playAttempt.then(() => {
                if (this._loops[id] === audio) this._menuPlaybackBlocked = false;
            }).catch(error => {
                if (this._loops[id] === audio) this._menuPlaybackBlocked = true;
                // Browser autoplay restrictions are recoverable: the Menu
                // retries from its persistent pointer/keyboard gesture handler.
                if (this._loops[id] === audio) {
                    console.info('[VoidHop Audio] Menu music is waiting for a user gesture:', error?.name || 'playback blocked');
                }
            });
        } else {
            playAttempt.catch(() => {});
        }
    }
    if (!loop) {
        this._oneshots.add(audio);
        audio.addEventListener('ended', () => this._oneshots.delete(audio), { once: true });
    }
    if (loop) {
        this._loops[id] = audio;
        // playMenuMusic() may run before a lazy-loaded song is ready. In that
        // case its first analyser attempt sees no playback element; reconnect
        // as soon as this delayed playback instance is actually created.
        if (MENU_MUSIC_IDS.includes(id)) this.getMenuAnalyzer();
    }
    return audio;
}

_stop(id) {
    const a = this._loops[id];
    if (a) {
        if (this._menuAnalyzerAudio === a) this.cleanupMenuAnalyzer();
        a.pause();
        a.currentTime = 0;
        delete this._loops[id];
        this._pausedLoops.delete(id);
    }
}

_stopAllMusicExcept(keepId = null) {
    ALL_MUSIC_IDS.forEach(id => { if (id !== keepId) this._stop(id); });
}

unlockMenuMusicFromGesture(saveData = this.saveData) {
    // Call synchronously from the sign-in submit gesture, before awaiting the
    // network. Browsers otherwise discard transient activation before the
    // asynchronous auth flow reaches Menu.show(), and HTMLAudioElement.play()
    // may be rejected by autoplay policy.
    this._unlocked = true;
    this._backgrounded = false;
    if (this._audioCtx?.state === 'suspended') this._audioCtx.resume().catch(() => {});
    this.playMenuMusic(saveData);
}

retryMenuMusicFromGesture(saveData = this.saveData) {
    const desiredId = this._desiredMenuAudioKey;
    const current = desiredId ? this._loops[desiredId] : null;
    if (current && !current.paused && !current.ended) return false;
    // Also retries a track whose fetch completed after the first tap. _play()
    // coalesces pending loads, so repeated menu gestures cannot spawn duplicates.
    this.playMenuMusic(saveData);
    return true;
}

async prepareMenuMusic(saveData = this.saveData) {
    const equipped = saveData?.equipped?.menu_song || 'voidhopmenusong1';
    const song = (typeof SKINS !== 'undefined') ? SKINS.getMenuSong(equipped) : null;
    const audioKey = song?.audioKey || 'menu';
    try {
        await this._ensureSoundReadyWithRetry(audioKey);
        return { ok: true, audioKey };
    } catch (error) {
        console.warn('[VoidHop Audio] Could not prepare the selected menu song:', audioKey, error);
        return { ok: false, audioKey, error };
    }
}

playMenuMusic(saveData) {
    const equipped = (saveData && saveData.equipped && saveData.equipped['menu_song']) || 'voidhopmenusong1';
    const song = (typeof SKINS !== 'undefined') ? SKINS.getMenuSong(equipped) : null;
    let audioKey = (song && song.audioKey) ? song.audioKey : 'menu';
    // Keep a local fallback ready if a cloud-equipped song is unavailable on
    // this connection. Never silence the menu just because the selected track
    // failed to load after sign-in.
    if (audioKey !== 'menu' && this._failedAudioIds.has(audioKey)) {
        console.warn('[VoidHop Audio] Selected menu song failed to load; using the default theme.');
        audioKey = 'menu';
    }
    this._desiredMenuAudioKey = audioKey;
    const alreadyPlaying = this._loops[audioKey];
    if (alreadyPlaying && !alreadyPlaying.paused && !alreadyPlaying.ended) {
        this._menuPlaybackBlocked = false;
        if (!this._menuAnalyzer) this.getMenuAnalyzer();
        return alreadyPlaying;
    }
    this._menuPlaybackBlocked = false;

    this.cleanupMenuAnalyzer();
    // Always create a fresh menu loop. A tutorial/pause transition can leave the
    // old Audio element paused; reusing it made the menu look like it had no
    // music even though playMenuMusic() had been called.
    this._stopAllMusicExcept(null);
    this._play(audioKey, true);
    this.getMenuAnalyzer();
}

playGameMusic() {
    this._stopAllMusicExcept('game');
    this._play('game', true);
}

playPauseMusic() {
    // No pause track is defined in SOUND_DEFS. Keep the game track paused in
    // place; resumeAll() restores it. This avoids the old fallback request for
    // the nonexistent sounds/pause.mp3 file.
    const gameAudio = this._loops['game'];
    if (gameAudio) gameAudio.pause();
    this._stopAllMusicExcept('game');
}

playLoseTheme() {
    // The loss cue is already played by playGameLose(). There is no configured
    // lose music track, so stop music rather than requesting sounds/lose.mp3.
    this._stopAllMusicExcept(null);
}

stopMusic() {
    this._stopAllMusicExcept(null);
    this._menuPlaybackBlocked = false;
}

// --- movement -----------------------------------------------------------
playMove()           { this._play('move'); }
playDoubleJump()     { this._play('double_jump'); }
playBoost()          { this._play('boost'); }
playBoostReady()     { this._play('boost_ready'); }
playVoidVelocityUp() { this._play('void_velocity_up'); }

// --- UI -------------------------------------------------------------------
playButtonHover()    { this._play('button_hover'); }
playButtonPress()    { this._play('button_press'); }

// --- session --------------------------------------------------------------
playGameEnter()      { this._play('game_enter'); }
playGameLeave()      { this._play('game_leave'); }
playGameLose()       { this._play('game_lose'); }

// --- collectibles -----------------------------------------------------------
playCoinCollect()    { this._play('coin_collect'); }
playPowerupCollect() { this._play('powerup_collect'); }
playPowerupEnded()  { this._play('powerup_ended'); }
playVoidwingsSave()  { this._play('voidwings_save'); }
playNewHighscore()   { this._play('new_high_score'); }

// --- powerup reel cycling -----------------------------------------------
// Play the next tick of the spinning reel. The HUD calls this on its own
// decelerating schedule so the sounds slow down with the icons.
playReelTick(step = 0) {
    const ids = ['reel_1', 'reel_2', 'reel_3', 'reel_4'];
    const index = Math.abs(Math.floor(Number(step) || 0)) % ids.length;
    this._play(ids[index]);
}

// Call startPowerupReel() for a fixed-interval reel (kept for compatibility),
// and stopPowerupReel() the instant the result is determined (plays the
// "reel end" stinger by default). The HUD drives ticks through playReelTick().
startPowerupReel(intervalMs = 120) {
    if (this._shutdown) return;
    this.stopPowerupReel(false);
    this._reelIndex = 0;
    const ids = ['reel_1', 'reel_2', 'reel_3', 'reel_4'];
    this._play(ids[this._reelIndex % ids.length]);
    this._reelTimer = setInterval(() => {
        this._reelIndex++;
        this._play(ids[this._reelIndex % ids.length]);
    }, intervalMs);
}

stopPowerupReel(playEndSound = true) {
    if (this._reelTimer) {
        clearInterval(this._reelTimer);
        this._reelTimer = null;
    }
    if (playEndSound) this._play('reel_end');
}

// --- stardust ascent / event one-shots --------------------------------------
playCoinHeavenEnter()  { this._play('coin_heaven_enter'); }
playCoinHeavenLeave()  { this._play('coin_heaven_leave'); }
playRiftStepJump()     { this._play('rift_step_jump'); }
playGiantTilesGrowth() { this._play('giant_tiles_growth'); }
playCoinFrenzySpawn()  { this._play('coin_frenzy_spawn'); }

// --- skip streak --------------------------------------------------------
playSkip(streakCount) {
    const map = { 1:'skip_1', 2:'skip_2', 3:'skip_3', 4:'skip_4', 5:'skip_5' };
    const id = streakCount >= 6 ? 'skip_ultra' : (map[streakCount] || 'skip_1');
    this._play(id);
}


playLandSoft(skinId) {
    const skinKeyMap = {
        voidball:      'void',
        beachball:     'beach',
        soccer:        'soccer',
        corn_ball:    'corn',
        void_collectors_ball:    'void',
        quantum_sphere:    'void',
        saturn_ball:    'saturn',
    };
    const prefix = skinKeyMap[skinId] || 'void';
    this._play(prefix + '_land_soft');
}

playLandHard(skinId) {
    const skinKeyMap = {
        voidball:      'void',
        beachball:     'beach',
        soccer:        'soccer',
        corn_ball:    'corn',
        void_collectors_ball:    'void',
        quantum_sphere:    'void',
        saturn_ball:    'saturn',
    };
    const prefix = skinKeyMap[skinId] || 'void';
    this._play(prefix + '_land_hard');
}

playSlamStart() {
    this._play('slamstart_default');
}

// --- ambience: play looped, fade out on end, queue restart if still active ----
// id: 'lunar_drift_ambience' | 'hyperdrive_ambience'
// isStillActive: function returning true while the powerup/effect is ongoing
startAmbience(id, isStillActive) {
    if (this._ambience[id] && this._ambience[id].audio) return; // already running
    const pooledAudio = this._pool[id];
    if (!pooledAudio) return; // absent/failed audio is not fetched during gameplay
    const audio = new Audio(pooledAudio.src);
    audio.loop = false; // manual looping so we can fade + wait for natural end
    audio.volume = this._resolvedVolume(id);

    const state = { audio, fadingOut: false, isStillActive };
    this._ambience[id] = state;

    const onEnded = () => {
        if (!state.isStillActive || !state.isStillActive()) {
            this._cleanupAmbience(id);
            return;
        }
        // still active: clip finished naturally, now restart it (no early/overlapping loop)
        audio.currentTime = 0;
        audio.volume = this._resolvedVolume(id);
        audio.play().catch(() => {});
    };
    audio.addEventListener('ended', onEnded);
    state._onEnded = onEnded;

    audio.play().catch(() => {});
}

// Call when the powerup ends / runs out. Fades the currently playing
// ambience out smoothly instead of cutting it or letting it loop again.
stopAmbience(id, fadeMs = 800) {
    const state = this._ambience[id];
    if (!state || !state.audio || state.fadingOut) return;
    state.fadingOut = true;
    const audio = state.audio;
    const startVol = audio.volume;
    const steps = 20;
    const stepTime = fadeMs / steps;
    let i = 0;
    const fade = setInterval(() => {
        i++;
        audio.volume = Math.max(0, startVol * (1 - i / steps));
        if (i >= steps) {
            clearInterval(fade);
            this._fadeTimers.delete(fade);
            this._cleanupAmbience(id);
        }
    }, stepTime);
    this._fadeTimers.add(fade);
}

_cleanupAmbience(id) {
    const state = this._ambience[id];
    if (!state) return;
    const { audio, _onEnded } = state;
    if (audio) {
        if (_onEnded) audio.removeEventListener('ended', _onEnded);
        audio.pause();
        audio.currentTime = 0;
    }
    delete this._ambience[id];
}

shutdown() {
    if (this._shutdown) return;
    this._shutdown = true;
    this._shutdownGeneration++;
    this._fetchControllers.forEach(controller => { try { controller.abort(); } catch (_) {} });
    this._fetchControllers.clear();
    this._pendingAudioCancels.forEach(cancel => { try { cancel(); } catch (_) {} });
    this._pendingAudioCancels.clear();
    this._fadeTimers.forEach(timer => clearInterval(timer));
    this._fadeTimers.clear();
    this.stopPowerupReel(false);
    this.stopMusic();
    Object.keys(this._ambience).forEach(id => this._cleanupAmbience(id));
    this._oneshots.forEach(audio => { try { audio.pause(); audio.currentTime = 0; } catch (_) {} });
    this._oneshots.clear();
    this._visibilityPausedAudio.clear();
    this._pausedLoops.clear();
    this.cleanupMenuAnalyzer();
    try { this._audioCtx?.suspend?.().catch?.(() => {}); } catch (_) {}
}

resumeFromShutdown() {
    this._shutdown = false;
    this._backgrounded = !!document.hidden;
}

cleanupAll() {
    this.shutdown();
}
}