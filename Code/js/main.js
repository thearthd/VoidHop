// main.js - VoidHop App Controller
// Requires: PlayCanvas loaded, all other JS files loaded

function bootVoidHopApplication() {
    const canvas = document.getElementById('app-canvas');
    if (!canvas) { console.error('No canvas found!'); return; }

    // PlayCanvas Application
    const app = new pc.Application(canvas, {
        mouse: new pc.Mouse(canvas),
        keyboard: new pc.Keyboard(window),
        graphicsDeviceOptions: {
            antialias: false,          // Off for perf
            alpha: false,
            preserveDrawingBuffer: false,
            powerPreference: 'high-performance',
        },
    });
    app.setCanvasFillMode(pc.FILLMODE_FILL_WINDOW);
    app.setCanvasResolution(pc.RESOLUTION_AUTO);

    // Keep the PlayCanvas backing buffer aligned with mobile browser viewport
    // changes (address-bar collapse, safe-area changes, and orientation swaps).
    const resizeGameCanvas = () => {
        app.resizeCanvas();
        if (app.graphicsDevice && app.graphicsDevice.canvas) {
            app.graphicsDevice.canvas.style.width = '100vw';
            app.graphicsDevice.canvas.style.height = '100dvh';
        }
    };
    window.addEventListener('resize', resizeGameCanvas, { passive: true });
    window.addEventListener('orientationchange', resizeGameCanvas, { passive: true });
    if (window.visualViewport) window.visualViewport.addEventListener('resize', resizeGameCanvas, { passive: true });

app.start();
const saveData = SaveData.load();

// Award any achievements already earned by this profile before the new live
// badge pipeline was installed. This also normalizes the legacy ownership lists.
if (window.AchievementSystem?.processProfile) {
    const backfilledBadges = AchievementSystem.processProfile(saveData);
    if (backfilledBadges.length) {
        console.info(`[VoidHop] Restored ${backfilledBadges.length} previously-earned badge(s).`);
    }
}

if (saveData.pendingRun) {
    console.warn('[VoidHop] Stale pendingRun found on load, clearing.');
    delete saveData.pendingRun;
    SaveData.saveNow(saveData);
}


    // FPS Counter
const fpsEl = document.createElement('div');
fpsEl.id = 'fps-counter';
fpsEl.className = 'vh-fps-counter';
document.body.appendChild(fpsEl);

if (saveData.graphics?.showFps) fpsEl.style.display = 'block';

let _fpsFrames = 0, _fpsLast = performance.now();
app.on('update', () => {
    if (!saveData.graphics?.showFps) return;
    _fpsFrames++;
    const now = performance.now();
    if (now - _fpsLast >= 500) {
        fpsEl.textContent = Math.round(_fpsFrames * 1000 / (now - _fpsLast)) + ' FPS';
        _fpsFrames = 0;
        _fpsLast = now;
    }
});
    
    window._voidhopControls = saveData.controls;

const audio = new AudioManager(saveData);
window._voidhopAudio = audio;

// Global delegated button sound hooks — works for any button-like element,
// even ones created dynamically later (menu.js, ui.js, pauseMenu.js, etc.)
const _BTN_SELECTOR = 'button, .btn, .menu-btn';
let _lastHoveredBtn = null;
document.addEventListener('mouseover', (e) => {
    const btn = e.target.closest(_BTN_SELECTOR);
    if (btn && btn !== _lastHoveredBtn) {
        _lastHoveredBtn = btn;
        audio.playButtonHover();
    }
});
document.addEventListener('mouseout', (e) => {
    const btn = e.target.closest(_BTN_SELECTOR);
    if (btn && btn === _lastHoveredBtn && !btn.contains(e.relatedTarget)) {
        _lastHoveredBtn = null;
    }
});
document.addEventListener('click', (e) => {
    if (e.target.closest(_BTN_SELECTOR)) audio.playButtonPress();
});

    // UI
    const ui = new UI();

    // Global app reference (for cross-module callbacks)
window._voidhopApp = {
    app,
    context: null,
    currentGame: null,
    startGame: null,
    showMenu: null,
    reloadScene: null,
    saveData: saveData,  // ← add this
    showAuthScreen: null,
};

    let currentGame = null;
    let currentMenu = null;
    let assets = {};

    // Quiet server-driven build countdown. It stays as a small chip during a
    // run and expands to a concise banner in menus; it never interrupts play.
    const versionNotice = document.createElement('div');
    versionNotice.id = 'vh-client-version-notice';
    versionNotice.setAttribute('role', 'status');
    versionNotice.setAttribute('aria-live', 'polite');
    versionNotice.style.cssText = 'display:none;position:fixed;z-index:10040;left:50%;bottom:calc(10px + env(safe-area-inset-bottom));transform:translateX(-50%);max-width:min(92vw,520px);padding:8px 12px;border:1px solid rgba(255,186,65,.42);border-radius:12px;background:rgba(22,15,35,.94);color:#ffe0a0;font:600 11px/1.35 system-ui,sans-serif;letter-spacing:.03em;box-shadow:0 8px 28px rgba(0,0,0,.35);pointer-events:none;text-align:center;';
    document.body.appendChild(versionNotice);
    let versionPolicyState = null;
    let versionDeadlineMs = 0;
    let versionPolicyTimer = null;

    function isSessionTerminating() {
        return window.__VOIDHOP_SESSION_TERMINATING__ === true;
    }
    function renderClientVersionNotice() {
        if (isSessionTerminating()) { versionNotice.style.display = 'none'; return; }
        if (!versionPolicyState || Number(versionPolicyState.requiredBuild) <= Number(VOIDHOP.BUILD_VERSION)) {
            versionNotice.style.display = 'none';
            window.__VOIDHOP_VERSION_BLOCKED__ = false;
            return;
        }
        const remaining = Math.max(0, Math.ceil((versionDeadlineMs - Date.now()) / 1000));
        const hours = Math.floor(remaining / 3600);
        const minutes = Math.floor((remaining % 3600) / 60);
        const seconds = remaining % 60;
        const countdown = hours > 0
            ? `${hours}h ${String(minutes).padStart(2, '0')}m`
            : `${minutes}:${String(seconds).padStart(2, '0')}`;
        const blocked = remaining <= 0;
        window.__VOIDHOP_VERSION_BLOCKED__ = blocked;
        const inRun = !!(currentGame?.started && currentGame?.alive);
        versionNotice.textContent = blocked
            ? `VOIDHOP UPDATE REQUIRED · RELOAD TO BUILD ${versionPolicyState.currentBuild} · CLOUD SAVES PAUSED`
            : (inRun
                ? `UPDATE IN ${countdown} · FINISH YOUR RUN BEFORE RELOADING`
                : `VOIDHOP UPDATE · BUILD ${versionPolicyState.currentBuild} · PLEASE RELOAD WITHIN ${countdown}`);
        versionNotice.style.display = 'block';
        versionNotice.style.borderColor = blocked ? 'rgba(255,85,105,.65)' : 'rgba(255,186,65,.42)';
        versionNotice.style.color = blocked ? '#ffb3bd' : '#ffe0a0';
        versionNotice.style.top = inRun ? 'calc(8px + env(safe-area-inset-top))' : 'auto';
        versionNotice.style.bottom = inRun ? 'auto' : 'calc(10px + env(safe-area-inset-bottom))';
        versionNotice.style.fontSize = inRun ? '10px' : '11px';
    }

    async function refreshClientVersionPolicy() {
        if (isSessionTerminating() || !window.VoidHopDB?.getClientVersionPolicy) return;
        const result = await VoidHopDB.getClientVersionPolicy();
        if (isSessionTerminating() || !result?.ok) return; // preserve the last verified server deadline while offline
        versionPolicyState = result;
        versionDeadlineMs = Date.now() + Math.max(0, Number(result.secondsRemaining) || 0) * 1000;
        renderClientVersionNotice();
    }
    function startVersionPolicyPolling() {
        if (isSessionTerminating()) return;
        if (!versionPolicyTimer) versionPolicyTimer = setInterval(() => {
            if (isSessionTerminating()) return;
            renderClientVersionNotice();
            refreshClientVersionPolicy();
        }, 30000);
        refreshClientVersionPolicy();
    }
    function stopVersionPolicyPolling() {
        if (versionPolicyTimer) clearInterval(versionPolicyTimer);
        versionPolicyTimer = null;
    }
    startVersionPolicyPolling();
    document.addEventListener('visibilitychange', () => {
        if (!isSessionTerminating() && document.visibilityState === 'visible') refreshClientVersionPolicy();
    });
    window.addEventListener('voidhopClientUpdateRequired', (event) => {
        const detail = event.detail || {};
        versionPolicyState = { ...(versionPolicyState || {}), ...detail,
            currentBuild: detail.currentBuild || versionPolicyState?.currentBuild,
            requiredBuild: detail.requiredBuild || versionPolicyState?.requiredBuild };
        versionDeadlineMs = Date.now();
        window.__VOIDHOP_VERSION_BLOCKED__ = true;
        renderClientVersionNotice();
    });
    let _bundleApplySerial = 0;

    // One equipment path for menu inventory and pause inventory. It loads
    // the selected bundle, updates the shared asset table, and immediately
    // refreshes already-spawned game tiles without restarting the run.
    window._voidhopApp.applyTileBundle = async (bundleId) => {
        if (isSessionTerminating()) return false;
        const epoch = Number(window.__VOIDHOP_SCREEN_EPOCH__ || 0);
        const bundle = (typeof SKINS !== 'undefined') && SKINS.getTileBundle(bundleId);
        if (!bundle) return false;
        const serial = ++_bundleApplySerial;
        try {
            return await LoadingScreen.runSection(
                'UPDATING PLATFORM BUNDLE',
                'LOADING YOUR EQUIPPED PLATFORMS',
                async report => {
                    const updatedAssets = await loader.loadBundle(bundle, BUNDLE_SLOT_MAP, null, progress =>
                        report(progress, 'LOADING PLATFORM MODELS')
                    );
                    if (isSessionTerminating() || epoch !== Number(window.__VOIDHOP_SCREEN_EPOCH__ || 0) || serial !== _bundleApplySerial) return false;
                    Object.assign(assets, updatedAssets || {});
                    if (currentGame && currentGame.tileManager) {
                        currentGame.assets = assets;
                        currentGame.tileManager.setPlatformAsset(assets.platform || null, assets.platform2 || assets.platform || null);
                        currentGame.tileManager.setBonusTileAssets(assets.platformtriplecoin || null, assets.platformpowerup || null);
                    }
                    return true;
                }
            );
        } catch (error) {
            console.warn('[VoidHop] Platform bundle was not applied because its models failed:', error);
            if (window.VoidUI?.toast) VoidUI.toast('Platforms were not changed', {
                detail: 'Required platform models could not be loaded after several attempts. Your current platforms remain active. Try again later.',
                tone: 'danger', icon: '⚠'
            });
            return false;
        }
    };

    // Slot map used when loading bundle GLBs — maps bundle tile slot names to asset keys
    const BUNDLE_SLOT_MAP = {
        platform:        'platform',
        platform2:       'platform2',
        coinPlatform:    'platformtriplecoin',
        powerupPlatform: 'platformpowerup',
    };

// The boot screen loads only what is needed to enter the menu. Gameplay,
// storefront artwork, and their audio are fetched when the player enters those
// sections, so first-time visitors do not download the whole game up front.
const _menuSkinId = saveData.equipped?.ball_skin || saveData.equippedSkin || 'voidball';
const _menuSkinDef = (typeof SKINS !== 'undefined') ? SKINS.getBallSkin(_menuSkinId) : null;
const menuAssetMap = {
    skyboxTex:    { type: 'texture',   url: ASSET_URLS.skybox },
    menu_platform:{ type: 'container', url: ASSET_URLS.menu_platform },
    menu_hover:   { type: 'container', url: ASSET_URLS.menu_hover },
    // Reuse the exact models shown flying past the player during gameplay.
    spaceship:    { type: 'container', url: ASSET_URLS.spaceship },
    asteroid:     { type: 'container', url: ASSET_URLS.asteroid },
    spacestation: { type: 'container', url: ASSET_URLS.spacestation },
    planet:       { type: 'container', url: ASSET_URLS.planet },
};
if (_menuSkinDef?.model) menuAssetMap.menu_ball_skin = { type: 'container', url: _menuSkinDef.model };
if (_menuSkinDef?.ringModel) menuAssetMap.menu_ball_ring = { type: 'container', url: _menuSkinDef.ringModel };

// Menu-only artwork. Shop thumbnails and gameplay HUD icons are deferred.
const coreMenuImageUrls = [
    ASSET_URLS.logo,
    ASSET_URLS.tex_coin,
    ASSET_URLS.tex_fragment,
    ASSET_URLS.bg_menu,
    ASSET_URLS.bg_updateboard,
].filter(Boolean);
const gameplayImageUrls = Object.entries(ASSET_URLS)
    .filter(([key]) => key.startsWith('icon_'))
    .map(([, url]) => url);
const inventoryPreviewImageUrls = Object.entries(ASSET_URLS)
    .filter(([key]) => key.startsWith('preview_'))
    .map(([, url]) => url);
const battlePassPreviewImageUrls = [
    ASSET_URLS.preview_bp_coin,
    ASSET_URLS.preview_bp_fragment,
    ASSET_URLS.preview_song_ffa,
    ASSET_URLS.preview_song_menu,
    ASSET_URLS.preview_song_first,
].filter(Boolean);

let _openingCatalogSection = false;
function openCatalogSection(title, subtitle, imageUrls, openPanel) {
    if (isSessionTerminating() || _openingCatalogSection) return;
    const epoch = Number(window.__VOIDHOP_SCREEN_EPOCH__ || 0);
    _openingCatalogSection = true;
    LoadingScreen.runSection(title, subtitle, report =>
        VoidHopResourceCache.preloadImages(imageUrls, progress => report(progress, 'LOADING ITEM ARTWORK'))
    ).then(() => {
        if (!isSessionTerminating() && epoch === Number(window.__VOIDHOP_SCREEN_EPOCH__ || 0) && typeof openPanel === 'function') openPanel();
    }).catch(error => {
        if (isSessionTerminating() || epoch !== Number(window.__VOIDHOP_SCREEN_EPOCH__ || 0) || error?.name === 'AbortError') return;
        console.warn(`[VoidHop] Could not prepare ${title.toLowerCase()}; screen was not opened:`, error);
        if (window.VoidUI?.toast) VoidUI.toast('Could not load this screen', {
            detail: 'Required files failed after several attempts. Check your connection and try again later.',
            tone: 'danger', icon: '⚠'
        });
    }).finally(() => {
        _openingCatalogSection = false;
    });
}

const selectedMenuSongId = saveData.equipped?.menu_song || 'voidhopmenusong1';
const selectedMenuSong = (typeof SKINS !== 'undefined') ? SKINS.getMenuSong(selectedMenuSongId) : null;
const menuAudioIds = [...new Set(['button_hover', 'button_press', 'menu', selectedMenuSong?.audioKey || 'menu'])];

const GAME_AUDIO_BASE_IDS = [
    'game', 'move', 'double_jump', 'boost', 'boost_ready', 'void_velocity_up',
    'game_leave', 'game_enter', 'game_lose', 'coin_collect', 'powerup_collect',
    'reel_1', 'reel_2', 'reel_3', 'reel_4', 'reel_end', 'powerup_ended',
    'voidwings_save', 'lunar_drift_ambience', 'hyperdrive_ambience',
    'coin_heaven_enter', 'coin_heaven_leave', 'rift_step_jump', 'giant_tiles_growth',
    'coin_frenzy_spawn', 'new_high_score', 'skip_1', 'skip_2', 'skip_3',
    'skip_4', 'skip_5', 'skip_ultra', 'slamstart_default',
];

function getGameAudioIds(runSaveData) {
    const ids = GAME_AUDIO_BASE_IDS.slice();
    const skinId = runSaveData?.equipped?.ball_skin || runSaveData?.equippedSkin || 'voidball';
    const landPrefixBySkin = {
        voidball: 'void', beachball: 'beach', soccer: 'soccer', corn_ball: 'corn',
        void_collectors_ball: 'void', quantum_sphere: 'void', saturn_ball: 'saturn',
    };
    const prefix = landPrefixBySkin[skinId] || 'void';
    ids.push(`${prefix}_land_soft`, `${prefix}_land_hard`);
    return [...new Set(ids)];
}

function buildGameAssetMap(runSaveData) {
    const map = {
        ball:              { type: 'container', url: ASSET_URLS.ball_voidball },
        coin:              { type: 'container', url: ASSET_URLS.coin },
        fragment:          { type: 'container', url: ASSET_URLS.fragment },
        powerupbox:        { type: 'container', url: ASSET_URLS.powerupbox },
        spaceship:         { type: 'container', url: ASSET_URLS.spaceship },
        asteroid:          { type: 'container', url: ASSET_URLS.asteroid },
        spacestation:      { type: 'container', url: ASSET_URLS.spacestation },
        planet:            { type: 'container', url: ASSET_URLS.planet },
        skyboxTex:         { type: 'texture',   url: ASSET_URLS.skybox },
        stardust_platform: { type: 'container', url: ASSET_URLS.coinheaven },
    };

    const skinId = runSaveData?.equipped?.ball_skin || runSaveData?.equippedSkin || 'voidball';
    const skin = (typeof SKINS !== 'undefined') ? SKINS.getBallSkin(skinId) : null;
    if (skin?.model) map.player_skin = { type: 'container', url: skin.model };
    if (skin?.ringModel) map.player_skin_ring = { type: 'container', url: skin.ringModel };

    const bundleId = runSaveData?.equipped?.platform_bundle || 'voidtilebundle';
    const bundle = (typeof SKINS !== 'undefined') && (SKINS.getTileBundle(bundleId) || SKINS.getTileBundle('voidtilebundle'));
    const slotMap = {
        platform: 'platform',
        platform2: 'platform2',
        coinPlatform: 'platformtriplecoin',
        powerupPlatform: 'platformpowerup',
    };
    if (bundle?.tiles) {
        Object.entries(bundle.tiles).forEach(([slot, tile]) => {
            const key = slotMap[slot];
            if (key && tile?.tileUrl) map[key] = { type: 'container', url: tile.tileUrl };
        });
    }
    return map;
}

    // ---- Load menu assets only ----
    const loader = new AssetLoader(app);
    showLoading();

let _modelPreloadProgress = 0;
let _imagePreloadProgress = 0;
let _audioPreloadProgress = 0;
let _modelPreloadDone = false;
let _imagePreloadDone = false;
let _audioPreloadDone = false;
let _initialLoadFinished = false;

function updateInitialLoadUI() {
    if (isSessionTerminating()) return;
    const progress = Math.min(1,
        _modelPreloadProgress * 0.58 +
        _imagePreloadProgress * 0.24 +
        _audioPreloadProgress * 0.18
    );
    const bar = document.getElementById('loading-bar-fill');
    if (bar) bar.style.width = (progress * 100) + '%';
    const wrap = document.querySelector('#loading-screen .loading-bar-wrap');
    if (wrap) wrap.setAttribute('aria-valuenow', String(Math.round(progress * 100)));
    const percent = document.getElementById('loading-percent');
    if (percent) percent.textContent = Math.round(progress * 100) + '%';
    const status = document.getElementById('loading-status');
    if (status) {
        if (progress < 0.45) status.textContent = 'LOADING MENU MODELS';
        else if (progress < 0.82) status.textContent = 'PREPARING MENU ARTWORK';
        else if (progress < 1) status.textContent = 'PREPARING MENU AUDIO';
        else status.textContent = 'READY';
    }
}

function finishInitialLoadWhenReady() {
    if (isSessionTerminating() || _initialLoadFinished || !_modelPreloadDone || !_imagePreloadDone || !_audioPreloadDone) return;
    _initialLoadFinished = true;
    _modelPreloadProgress = 1;
    _imagePreloadProgress = 1;
    _audioPreloadProgress = 1;
    updateInitialLoadUI();
    hideLoading(); // button inside here calls showMenu() when clicked
}

async function runInitialAssetPreload() {
    if (isSessionTerminating() || _initialPreloadInFlight || _initialLoadFinished) return;
    const epoch = Number(window.__VOIDHOP_SCREEN_EPOCH__ || 0);
    _initialPreloadInFlight = true;
    _modelPreloadDone = false;
    _imagePreloadDone = false;
    _audioPreloadDone = false;
    _modelPreloadProgress = 0;
    _imagePreloadProgress = 0;
    _audioPreloadProgress = 0;
    const loadingTip = document.getElementById('loading-tip');
    if (loadingTip) loadingTip.textContent = 'LOADING REQUIRED MENU ASSETS';
    updateInitialLoadUI();

    const modelTask = loader.load(menuAssetMap, null, progress => {
        _modelPreloadProgress = progress;
        updateInitialLoadUI();
    }).then(loadedAssets => {
        assets = loadedAssets;
        _modelPreloadDone = true;
        updateInitialLoadUI();
        return loadedAssets;
    });

    const imageTask = VoidHopResourceCache.preloadImages(coreMenuImageUrls, progress => {
        _imagePreloadProgress = progress;
        updateInitialLoadUI();
    }).then(result => {
        _imagePreloadDone = true;
        updateInitialLoadUI();
        return result;
    });

    const audioTask = audio.preload(menuAudioIds, progress => {
        _audioPreloadProgress = progress;
        updateInitialLoadUI();
    }).then(result => {
        _audioPreloadDone = true;
        updateInitialLoadUI();
        return result;
    });

    try {
        const results = await Promise.allSettled([modelTask, imageTask, audioTask]);
        if (isSessionTerminating() || epoch !== Number(window.__VOIDHOP_SCREEN_EPOCH__ || 0)) return;
        const failures = results.filter(result => result.status === 'rejected').map(result => result.reason);
        if (failures.length) {
            const error = new Error(
                `${failures.length} required startup asset group(s) could not be loaded. Check your connection and try again later.`
            );
            error.failures = failures;
            throw error;
        }
        finishInitialLoadWhenReady();
    } catch (error) {
        if (!isSessionTerminating() && epoch === Number(window.__VOIDHOP_SCREEN_EPOCH__ || 0) && error?.name !== 'AbortError') {
            console.error('[VoidHop] Required startup assets failed; the menu is being blocked:', error);
            LoadingScreen.showFailure(error, runInitialAssetPreload);
        }
    } finally {
        _initialPreloadInFlight = false;
    }
}

let _initialPreloadInFlight = false;
runInitialAssetPreload();

function _fadeToBlack(onBlack) {
    if (isSessionTerminating()) return;
    let overlay = document.getElementById('screen-fade-overlay');
    if (!overlay) {
        overlay = document.createElement('div');
        overlay.id = 'screen-fade-overlay';
        overlay.className = 'vh-screen-fade';
        document.body.appendChild(overlay);
    }
    overlay.style.pointerEvents = 'auto';
    requestAnimationFrame(() => { overlay.style.opacity = '1'; });
    setTimeout(() => {
        if (isSessionTerminating()) { overlay.remove(); return; }
        onBlack();
        _fadeFromBlack();
    }, 250);
}

function _fadeFromBlack() {
    const overlay = document.getElementById('screen-fade-overlay');
    if (!overlay) return;
    requestAnimationFrame(() => {
        overlay.style.opacity = '0';
        setTimeout(() => { overlay.style.pointerEvents = 'none'; }, 250);
    });
}



function showDifficultyPicker() {
    if (isSessionTerminating()) return;
    DifficultyPicker.show(saveData, audio, () => {
        if (isSessionTerminating()) return;
        if (currentMenu && currentMenu._el) currentMenu._el.classList.add('fade-out');
        _fadeToBlack(() => startGame());
    });
}

function showLoading() { LoadingScreen.show(); }
function hideLoading() {
    if (isSessionTerminating()) return;
    LoadingScreen.hide(async () => {
        if (isSessionTerminating()) return;
        audio._unlocked = true;
        // Only menu audio is part of the boot preload. Other sounds are loaded
        // by the game section or lazily on first use.
        const session = Auth.getSession();
        if (session) {
            // Already logged in — pull latest save from DB and skip the screen
            try {
                const dbSave = await VoidHopDB.pullSave();
                if (isSessionTerminating()) return;
                if (dbSave && Object.keys(dbSave).length) {
                    SaveData.updateFromRemote(saveData, dbSave);
                    await audio.prepareMenuMusic?.(saveData);
                    // Server profiles may contain older high scores/stats that
                    // qualify for achievements not yet written to either list.
                    AchievementSystem?.processProfile?.(saveData);
                }
                void syncPendingRunRewards();
            } catch(e) {
                console.warn('Auto-login DB pull failed, using local save:', e);
            }
            showMenu();
        } else {
            showAuthScreen();
        }
    });
}

// Shared by first load, logout, and account deletion. Keeping this in the app
// controller means AccountSettings can return to sign-in without reloading the
// page or rebuilding PlayCanvas assets.
function showAuthScreen(sessionNotice = '') {
    AuthScreen.show(saveData, async (mergedSaveData) => {
        if (isSessionTerminating()) {
            window.__VOIDHOP_SESSION_TERMINATING__ = false;
            window.__VOIDHOP_REAUTH_REQUIRED__ = false;
            window.__VOIDHOP_SESSION_NOTICE__ = '';
            window.__VOIDHOP_SCREEN_EPOCH__ = Number(window.__VOIDHOP_SCREEN_EPOCH__ || 0) + 1;
            audio.resumeFromShutdown?.();
            app.start();
            startVersionPolicyPolling();
        }
        SaveData.updateFromRemote(saveData, mergedSaveData);
        AchievementSystem?.processProfile?.(saveData);
        void syncPendingRunRewards();
        showMenu();
    }, sessionNotice);
}
window._voidhopApp.showAuthScreen = showAuthScreen;

// A replaced session is a hard app shutdown, not just a return to the menu.
function shutdownForExpiredSession(event) {
    if (isSessionTerminating()) return;
    window.__VOIDHOP_SESSION_TERMINATING__ = true;
    window.__VOIDHOP_SCREEN_EPOCH__ = Number(window.__VOIDHOP_SCREEN_EPOCH__ || 0) + 1;
    window.__VOIDHOP_REAUTH_REQUIRED__ = true;
    window.__VOIDHOP_SESSION_NOTICE__ = event?.detail?.message ||
        'Your account was signed in from another browser or device. If this was not you, change your password.';

    stopVersionPolicyPolling();
    _openingCatalogSection = false;
    _bundleApplySerial++;

    // Stop rendering/simulation first; then close screen-owned systems.
    try { app.stop(); } catch (error) {}
    try { LoadingScreen.cancelAll?.(); } catch (error) {}
    try { window.NotificationsUI?.stopMenuPolling?.(); } catch (error) {}
    try { PauseMenu?.hide?.(); } catch (error) {}
    try { Shop.closeAll(); } catch (error) {}
    try { SkinViewer.closeFullscreen(); } catch (error) {}

    try { currentGame?.cleanup?.(); } catch (error) { console.warn('[VoidHop] Game shutdown cleanup failed:', error); }
    currentGame = null;
    try { currentMenu?.cleanup?.(); } catch (error) { console.warn('[VoidHop] Menu shutdown cleanup failed:', error); }
    currentMenu = null;

    try { VoidHopResourceCache?.cancelPendingLoads?.(app); } catch (error) {}
    try { audio.shutdown?.(); } catch (error) { console.warn('[VoidHop] Audio shutdown failed:', error); }
    try { VoidUI?.closeAllPanels?.(); } catch (error) {}
    try { VoidUI?.dismissAllToasts?.(); } catch (error) {}
    try { cleanupScene(); } catch (error) {}

    window._voidhopApp.context = 'auth';
    window._voidhopApp.currentGame = null;
    window._voidhopApp.startGame = null;
    window._voidhopApp.showMenu = null;
    window._voidhopApp.reloadScene = null;

    document.body.classList.remove('vh-run-paused', 'vh-run-paused--hidden');
    document.body.style.animationPlayState = '';
    document.querySelectorAll(
        '#loading-screen, #vh-section-loading, #screen-fade-overlay, #sv-fullscreen-overlay, ' +
        '#shop-overlay, #vh-toast-host, #pu-reel-overlay, .score-popup, .screen-flash-overlay'
    ).forEach(element => element.remove());
    versionNotice.style.display = 'none';

    const notice = window.__VOIDHOP_SESSION_NOTICE__;
    window.__VOIDHOP_SESSION_NOTICE__ = '';
    showAuthScreen(notice);
}
window.addEventListener('voidhopSessionExpired', shutdownForExpiredSession);

function showMenu() {
    if (isSessionTerminating()) return;
    // A previous screen/session transition may have stopped the shared audio
    // manager. Re-enable it only after confirming this is not a hard session
    // shutdown; showMenu is a normal app entry point.
    audio.resumeFromShutdown?.();

    // Cleanup previous scene
    if (currentGame) {
        currentGame.cleanup();
        currentGame = null;
    }
    if (currentMenu) {
        currentMenu.cleanup();
        currentMenu = null;
    }
    cleanupScene();

        if (window.__VOIDHOP_REAUTH_REQUIRED__) {
            window.__VOIDHOP_REAUTH_REQUIRED__ = false;
            audio.stopMusic();
            const sessionNotice = window.__VOIDHOP_SESSION_NOTICE__ || '';
            window.__VOIDHOP_SESSION_NOTICE__ = '';
            showAuthScreen(sessionNotice);
            return;
        }

        currentMenu = new Menu(app, audio, saveData,
            /* onPlay */ () => { showDifficultyPicker(); },
            /* onShop */ () => {
                const shop = new Shop(app, saveData,
// After
            () => {
                if (currentMenu) currentMenu.refreshCoins();
                if (currentMenu) currentMenu.refreshBall();
            },
    () => { if (currentMenu) currentMenu.refreshBall(); }
);
                shop.show().catch(error => {
                    console.error('[VoidHop] Could not open the shop:', error);
                    if (window.VoidUI?.toast) VoidUI.toast('Could not open the shop', {
                        detail: error?.message || 'Please try again.', tone: 'danger', icon: '⚠'
                    });
                });
            },
            /* onOptions */ () => {
                const opts = new Options(saveData, () => {}, audio, 'menu');
                opts.show();
            }
        );
        currentMenu.show(assets);
        renderClientVersionNotice();

        if (window.BattlePass) BattlePass.showPendingRewards();

        window._voidhopApp.showMenu = showMenu;
        window._voidhopApp.startGame = startGame;
        window._voidhopApp.reloadScene = showMenu; // in menu context, reload = show menu

        window._voidhopApp.context = 'menu';
window._voidhopApp.currentGame = null;

        // Inventory and Void Pass artwork is loaded only when those panels open.
        // The selected platform bundle and other run assets load behind the game
        // progress screen when the player starts a run.
        if (currentMenu._el) {
            const bpBtn = currentMenu._el.querySelector('#m-battlepass');
            if (bpBtn) {
                bpBtn.onclick = () => openCatalogSection(
                    'OPENING VOID PASS',
                    'PREPARING REWARD PREVIEWS',
                    battlePassPreviewImageUrls,
                    () => { if (window.BattlePass) BattlePass.showPanel(saveData); }
                );
            }

            const invBtn = currentMenu._el.querySelector('#m-inventory');
            if (invBtn) {
                invBtn.onclick = () => openCatalogSection(
                    'OPENING INVENTORY',
                    'PREPARING OWNED ITEM ARTWORK',
                    inventoryPreviewImageUrls,
                    () => {
                        if (window.InventorySystem) {
                            InventorySystem.showPanel(saveData, equippedId => {
                                if (currentMenu && currentMenu.refreshBall) currentMenu.refreshBall();
                                // Persist the equipment change without blocking the menu interaction.
                                VoidHopDB.pushSave(saveData).then(syncResult => {
                                    if (syncResult?.ok) VoidHopDB.markSaved();
                                    else console.warn('[VoidHop] Equipment change is active for this session; cloud saving requires a connection:', syncResult?.error);
                                });
                            }, null, async equippedId => {
                                const ballSkin = typeof SKINS !== 'undefined' ? SKINS.getBallSkin(equippedId) : null;
                                if (ballSkin?.model) await VoidHopResourceCache.loadPcAsset(app, 'container', ballSkin.model);
                                if (ballSkin?.ringModel) await VoidHopResourceCache.loadPcAsset(app, 'container', ballSkin.ringModel);
                                const menuSong = typeof SKINS !== 'undefined' ? SKINS.getMenuSong(equippedId) : null;
                                if (menuSong?.audioKey) await audio.preload([menuSong.audioKey]);
                                return true;
                            });
                        }
                    }
                );
            }
        }
    }




let _startGamePromise = null;
async function startGame() {
    if (isSessionTerminating()) return { ok: false, cancelled: true };
    // Keep the shared audio manager alive across repeated runs.
    audio.resumeFromShutdown?.();
    if (_startGamePromise) return _startGamePromise;
    if (!versionPolicyState && navigator.onLine !== false) await refreshClientVersionPolicy();
    if (isSessionTerminating()) return { ok: false, cancelled: true };
    renderClientVersionNotice();
    if (window.__VOIDHOP_VERSION_BLOCKED__) {
        if (window.VoidUI?.toast) VoidUI.toast('Update required', {
            detail: 'Reload VoidHop to the latest build before starting another cloud run.',
            tone: 'warning', icon: '⚠'
        });
        renderClientVersionNotice();
        return { ok: false, updateRequired: true };
    }

    const startPromise = (async () => {
        // Snapshot the active profile before waiting for downloads. This keeps
        // the selected difficulty/equipment stable for the run being prepared.
        const freshSave = SaveData.snapshot(saveData);
        const runSaveData = SaveData.markTransient(SaveData.snapshot(freshSave));
        const gameAssetMap = buildGameAssetMap(runSaveData);
        const gameAudioIds = getGameAudioIds(runSaveData);

        try {
            await LoadingScreen.runSection(
                'LOADING GAME',
                'GIVE IT A BIT',
                async report => {
                    let modelProgress = 0;
                    let imageProgress = 0;
                    let audioProgress = 0;
                    const update = status => report(
                        modelProgress * 0.62 + audioProgress * 0.28 + imageProgress * 0.10,
                        status
                    );

                    const modelTask = loader.load(gameAssetMap, null, progress => {
                        modelProgress = progress;
                        update('LOADING 3D GAME ASSETS');
                    }).then(loadedAssets => {
                        Object.assign(assets, loadedAssets || {});
                        return loadedAssets;
                    });

                    const audioTask = audio.preload(gameAudioIds, progress => {
                        audioProgress = progress;
                        update('PREPARING GAME AUDIO');
                    });

                    const imageTask = VoidHopResourceCache.preloadImages(gameplayImageUrls, progress => {
                        imageProgress = progress;
                        update('LOADING GAME UI ARTWORK');
                    });

                    const results = await Promise.allSettled([modelTask, audioTask, imageTask]);
                    const failures = results.filter(result => result.status === 'rejected').map(result => result.reason);
                    if (failures.length) {
                        const error = new Error(
                            `${failures.length} required game asset group(s) could not be loaded. Please try again later.`
                        );
                        error.failures = failures;
                        throw error;
                    }
                    report(1, 'GAME ASSETS READY');
                }
            );
        } catch (error) {
            if (isSessionTerminating() || error?.name === 'AbortError') return { ok: false, cancelled: true };
            console.error('[VoidHop] Could not prepare the game section:', error);
            if (window.VoidUI?.toast) VoidUI.toast('Could not load the game assets', {
                detail: 'Required game files could not be loaded after several attempts. The run was not started. Check your connection and try again later.',
                tone: 'danger', icon: '⚠'
            });
            showMenu();
            return;
        }

        if (isSessionTerminating()) return { ok: false, cancelled: true };

        // A run must never start while a shop/model-preview renderer is alive.
        try { Shop.closeAll(); } catch (e) { console.warn('[VoidHop] Could not close shop preview:', e); }
        try { SkinViewer.closeFullscreen(); } catch (e) {}
        document.getElementById('sv-fullscreen-overlay')?.remove();
        document.getElementById('shop-overlay')?.remove();
        if (currentMenu) { currentMenu.cleanup(); currentMenu = null; }
        if (currentGame) { currentGame.cleanup(); currentGame = null; }
        cleanupScene();
        audio.cleanupMenuAnalyzer();
        audio.stopMusic();

        try {
            currentGame = new Game(app, audio, ui, runSaveData, assets, runSaveData.lowDetail, (serverData) => {
                saveData.coins = serverData.coins;
                saveData.xp = serverData.xp;
                saveData.level = serverData.level;
                SaveData.save(saveData);
            });

            window._voidhopApp.context = 'game';
            window._voidhopApp.currentGame = currentGame;

            const diff = VOIDHOP.DIFFICULTIES[runSaveData.difficulty] || VOIDHOP.DIFFICULTIES.medium;
            currentGame._tileWidth = diff.tileW;
            currentGame._tileDepth = diff.tileD;

            if (assets['skyboxTex']) currentGame._skyboxTexAsset = assets['skyboxTex'];

            currentGame.init();
            renderClientVersionNotice();

            if (assets['coin']) currentGame.coinManager.setCoinAsset(assets['coin']);
            if (assets['platform']) currentGame.tileManager.setPlatformAsset(assets['platform'], assets['platform2'] || assets['platform']);
            if (assets['platformtriplecoin'] || assets['platformpowerup']) {
                currentGame.tileManager.setBonusTileAssets(assets['platformtriplecoin'], assets['platformpowerup']);
            }

            if (assets['powerupbox']) currentGame.powerupManager.setPowerupBoxAsset(assets['powerupbox']);
            if (assets['spaceship']) currentGame.effects.setSpaceshipAsset(assets['spaceship']);
            if (assets['asteroid']) currentGame.effects.setAsteroidAsset(assets['asteroid']);
            if (assets['spacestation']) currentGame.effects.setSpaceStationAsset(assets['spacestation']);
            if (assets['planet']) currentGame.effects.setPlanetAsset(assets['planet']);
            if (assets['stardust_platform']) currentGame.setStardustPlatformAsset(assets['stardust_platform']);

            currentGame.spawnInitialTiles();

            window._voidhopApp.startGame = startGame;
            window._voidhopApp.showMenu = showMenu;
            window._voidhopApp.reloadScene = startGame;
            window._voidhopApp.reloadGameScene = function() {
                if (refreshCurrentGameGraphics()) ui.buildHUD(saveData);
            };
        } catch (error) {
            if (isSessionTerminating()) return { ok: false, cancelled: true };
            console.error('[VoidHop] Game initialization failed:', error);
            try { currentGame?.cleanup(); } catch (e) {}
            currentGame = null;
            showMenu();
            if (window.VoidUI?.toast) VoidUI.toast('Could not start the run', {
                detail: error?.message || 'Please try again.', tone: 'danger', icon: '⚠'
            });
        }
    })();

    _startGamePromise = startPromise;
    try { return await startPromise; }
    finally { if (_startGamePromise === startPromise) _startGamePromise = null; }
}

// Apply account-level visual preferences to the active run without replacing
// its run-local score, coins, timers, achievement preview, or quest progress.
function refreshCurrentGameGraphics() {
    if (!currentGame || !currentGame.alive) return false;

    const runData = currentGame.saveData;
    runData.graphics = Object.assign({}, saveData.graphics || {});
    ['cameraHeight', 'cameraFov', 'camYFollow', 'camXFollow', 'camAngle', 'lowDetail'].forEach(key => {
        if (saveData[key] !== undefined) runData[key] = saveData[key];
    });

    currentGame.graphics = runData.graphics;
    currentGame.lowDetail = runData.lowDetail ?? currentGame.lowDetail;
    currentGame.applyGraphicsSettings();
    return true;
}

function markSaveDirty() {
    if (typeof navigator === 'undefined' || navigator.onLine !== false) {
        localStorage.setItem('voidhop_saveDirty', '1');
    } else {
        localStorage.removeItem('voidhop_saveDirty');
    }
    const btn = document.getElementById('m-save');
    if (btn) btn.classList.add('menu-btn--save-dirty');
}
window.markSaveDirty = markSaveDirty;

window.addEventListener('beforeunload', () => {
    localStorage.removeItem('voidhop_saveDirty');
});

    function cleanupScene() {
        // Remove orphaned entities from pc root (keep app root clean)
        const toRemove = [];
        app.root.children.forEach(child => {
            if (child.name !== 'Viewport' && child !== app.root) {
                toRemove.push(child);
            }
        });
        toRemove.forEach(e => {
            try { e.destroy(); } catch(err) {}
        });
    }


if (!window._voidhopListenersRegistered) {
    window._voidhopListenersRegistered = true;

    VoidHopEvents.on('navigate', (dest) => {
        if (dest === 'menu') showMenu();
        if (dest === 'game') startGame();
    });

VoidHopEvents.on('reloadHUD', () => {
    if (ui._hud) ui.buildHUD(saveData);

    // The game runs from a snapshot, so copy the committed HUD layout back into
    // it before refreshing the active powerup panel (which lives outside #hud).
    const runData = currentGame?.saveData;
    if (runData) {
        runData.hudLayouts = SaveData.getHudLayouts(saveData);
        runData.hudLayout = Object.fromEntries(Object.entries(runData.hudLayouts.pc).map(([k, v]) => [k, { ...v }]));
    }
    currentGame?.powerupManager?._hud?.applyLayout?.();
});
    VoidHopEvents.on('reloadGameScene', () => {
        // Apply visuals only; the Options screen separately emits reloadHUD.
        refreshCurrentGameGraphics();
    });
}

VoidHopEvents.on('reloadMenuScene', () => {
    if (currentMenu) currentMenu.applyGraphicsSettings();
});

// Game runs on a disposable profile snapshot. Never copy its client-calculated
// coins, XP, levels, quests, unlocks, badges or Battle Pass preview into the
// durable profile. Only ticketed run records are forwarded for server validation;
// the server response is the only source of saved progression.
let _runRewardSyncPromise = null;
let _runRewardSyncRequested = false;
async function syncPendingRunRewards() {
    if (!Auth.getSession()) return { ok: false, error: 'Not signed in.' };
    if (!Array.isArray(saveData.pendingRuns) || !saveData.pendingRuns.length) return { ok: true, skipped: true };
    if (saveData.pendingRuns.some(run => run?.ticketPending === true)) {
        return { ok: false, pending: true, error: 'The secure run ticket is still being issued.' };
    }
    if (VoidHopDB?.pruneUnverifiedPendingRuns) VoidHopDB.pruneUnverifiedPendingRuns(saveData);
    if (!saveData.pendingRuns.length) { SaveData.saveNow(saveData); return { ok: true, skipped: true }; }
    if (_runRewardSyncPromise) {
        _runRewardSyncRequested = true;
        return _runRewardSyncPromise;
    }
    _runRewardSyncPromise = (async () => {
        try {
            const result = await VoidHopDB.pushSave(saveData);
            if (result?.ok) {
                VoidHopDB.markSaved();
                SaveData.saveNow(saveData);
                return { ok: true };
            }
            console.warn('[VoidHop] Run rewards remain safely queued for the next sync:', result?.error || 'Unknown sync error');
            return {
                ok: false,
                error: result?.error || 'Run reward synchronization failed.',
                serverDebug: result?.serverDebug || null,
            };
        } catch (error) {
            console.warn('[VoidHop] Run reward sync failed; the run stays only in the current session until sync succeeds:', error);
            return { ok: false, error: error?.message || 'Run reward synchronization failed.' };
        }
    })();
    let syncResult;
    try { syncResult = await _runRewardSyncPromise; }
    finally {
        _runRewardSyncPromise = null;
        if (_runRewardSyncRequested) {
            _runRewardSyncRequested = false;
            if (saveData.pendingRuns?.length) void syncPendingRunRewards();
        }
    }
    return syncResult || { ok: false, error: 'Run reward synchronization did not complete.' };
}

window.__VOIDHOP_SYNC_PENDING_RUNS__ = syncPendingRunRewards;

let _cloudReconnectRefreshPromise = null;
window.addEventListener('voidhopNetworkRestored', () => {
    if (!Auth.getSession() || _cloudReconnectRefreshPromise) return;
    _cloudReconnectRefreshPromise = (async () => {
        // First submit any run that already had a server-issued ticket before
        // the connection dropped. Never manufacture tickets for offline runs.
        await syncPendingRunRewards();
        try {
            const cloud = await VoidHopDB.pullSave();
            if (!cloud) return;
            const progressionFields = [
                'coins', 'fragments', 'xp', 'level', 'totalRuns', 'totalTiles',
                'highScore', 'highScores', 'stats', 'bpLevel', 'bpClaimed',
                'ownedBalls', 'ownedTileBundles', 'ownedSongs', 'ownedBadges',
                'unlockedBadges', 'quests', 'coinlessHighScoreEasy'
            ];
            progressionFields.forEach(key => {
                if (Object.prototype.hasOwnProperty.call(cloud, key)) {
                    const value = cloud[key];
                    saveData[key] = Array.isArray(value) ? value.slice()
                        : value && typeof value === 'object' ? JSON.parse(JSON.stringify(value)) : value;
                }
            });
            SaveData.saveNow(saveData);
            AchievementSystem?.processProfile?.(saveData);
            if (currentMenu) {
                currentMenu.refreshStats?.();
                currentMenu.refreshCoins?.();
                currentMenu.refreshBall?.();
            }
        } catch (error) {
            console.warn('[VoidHop] Cloud refresh after reconnect failed:', error);
        }
    })().finally(() => { _cloudReconnectRefreshPromise = null; });
});

window.addEventListener('voidhopRunTicketReady', (e) => {
    const { localRunKey, runId, failed } = e.detail || {};
    if (localRunKey && Array.isArray(saveData.pendingRuns)) {
        const pending = saveData.pendingRuns.find(run => run?.localRunKey === localRunKey);
        if (pending) {
            if (runId) {
                pending.runId = runId;
                pending.runTicketId = runId;
                pending.ticketPending = false;
                const note = document.querySelector('.vh-run-save-note');
                if (note) note.remove();
                SaveData.saveNow(saveData);
            } else if (failed) {
                // The server definitively refused/failed to issue a ticket.
                // Discard the placeholder so it cannot block future saves.
                saveData.pendingRuns = saveData.pendingRuns.filter(run => run?.localRunKey !== localRunKey);
                const note = document.querySelector('.vh-run-save-note');
                if (note) note.textContent = 'LOCAL RUN ONLY — no server ticket was issued, so this run will not count toward cloud coins, XP, quests, badges or Battle Pass progress.';
                SaveData.saveNow(saveData);
            }
        }
    }
    setTimeout(() => { void syncPendingRunRewards(); }, 0);
});

window.addEventListener('runEnded', (e) => {
    const snap = e.detail?.saveDataSnapshot;
    if (!snap) return;

    const incomingRuns = Array.isArray(snap.pendingRuns) ? snap.pendingRuns.filter(run => {
        if (!run || typeof run.localRunKey !== 'string' || !run.localRunKey) return false;
        if (run.ticketPending === true) return true; // request started online; await its result
        return typeof run.runId === 'string' && run.runTicketId === run.runId &&
            /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(run.runId);
    }) : [];

    if (!Array.isArray(saveData.pendingRuns)) saveData.pendingRuns = [];
    const knownRunKeys = new Set(saveData.pendingRuns.map(run => run?.localRunKey).filter(Boolean));
    incomingRuns.forEach(run => {
        if (!knownRunKeys.has(run.localRunKey)) {
            saveData.pendingRuns.push(run);
            knownRunKeys.add(run.localRunKey);
        }
    });

    // The run snapshot contains client-side preview values (including badge
    // unlocks). Copy ONLY its verified run tickets into the durable profile.
    // Coins, counters, and badge ownership are applied later from the
    // save-rewards response, never from this untrusted local preview.
    SaveData.saveNow(saveData);

    if (currentMenu) {
        currentMenu.refreshStats?.();
        currentMenu.refreshCoins?.();
    }
    setTimeout(() => { void syncPendingRunRewards(); }, 0);
});

// Live badge awards update the current session immediately. They are only
// written to the local profile cache while online and become cloud-owned after
// the server validates the relevant reward/run.
window.addEventListener('voidhopBadgesUnlocked', (e) => {
    if (currentGame?.started && currentGame?.alive) return; // active-run preview; server validates it
    const ids = e.detail?.badgeIds || [];
    if (!ids.length) return;
    if (!Array.isArray(saveData.unlockedBadges)) saveData.unlockedBadges = [];
    if (!Array.isArray(saveData.ownedBadges)) saveData.ownedBadges = [];
    ids.forEach(id => {
        if (!saveData.unlockedBadges.includes(id)) saveData.unlockedBadges.push(id);
        if (!saveData.ownedBadges.includes(id)) saveData.ownedBadges.push(id);
    });
    // Merge just the trophy IDs into the latest stored profile rather than
    // writing stale menu stats over the active run's local progress.
    const stored = SaveData.load();
    stored.unlockedBadges = [...new Set([...(stored.unlockedBadges || []), ...ids])];
    stored.ownedBadges = [...new Set([...(stored.ownedBadges || []), ...ids])];
    // Keep the menu/profile object current too, including live lifetime counters
    // that were saved alongside the newly earned badge.
    Object.assign(saveData, stored);
    SaveData.saveNow(stored);
});
// questXpClaimed and pendingQuestXP are no longer used — XP is handled
// entirely by RunEnd.commitPreview (local) and save-rewards (real persist).


    // Handle context loss
    canvas.addEventListener('webglcontextlost', (e) => {
        e.preventDefault();
        console.warn('WebGL context lost');
    });

    canvas.addEventListener('webglcontextrestored', () => {
        console.log('WebGL context restored');
    });
}

if (document.readyState === 'complete') {
    bootVoidHopApplication();
} else {
    window.addEventListener('load', bootVoidHopApplication, { once: true });
}
