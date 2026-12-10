// VoidHop bootstrap. Loads the game after the service worker takes control so
// the PlayCanvas engine and remote game assets can be cached for offline play.
(function () {
    'use strict';

    window.__VOIDHOP_CLOUD_REACHABLE__ = false;
    const currentScript = document.currentScript;
    const appBase = currentScript?.src
        ? new URL('../', currentScript.src)
        : new URL('./', document.baseURI);
    const CDN_BASE = window.__VOIDHOP_CDN_BASE__;
    const ENGINE_CDN = 'https://code.playcanvas.com/playcanvas-stable.min.js';
    const GAME_SCRIPTS = [
        'assetLoader.js', 'constants.js', 'entityManager.js', 'sceneUtils.js',
        'infoPanel.js', 'skins.js', 'skinViewer.js', 'audioManager.js', 'effects.js',
        'ui.js', 'voidUI.js', 'tile.js', 'tileSequencer.js',
        'tileManager.js', 'coinManager.js', 'mobileControls.js', 'player.js', 'powerupHUD.js',
        'powerupTilePool.js', 'powerupManager.js', 'gameScene.js', 'gameLoop.js',
        'coinHeaven.js', 'runEnd.js', 'game.js', 'menu.js', 'shop.js', 'options.js',
        'inventory.js', 'achievements.js', 'battlepass.js', 'quests.js',
        'loadingScreen.js', 'difficultyPicker.js', 'auth.js', 'accountSettings.js',
        'voidhopDB.js', 'notifications.js', 'authScreen.js', 'leaderboards.js', 'pauseMenu.js', 'tutorial.js', 'main.js'
    ];

    let statusEl = null;
    let cloudWarningShown = false;
    function clearStatus() {
        if (statusEl) statusEl.classList.remove('is-visible', 'vh-connectivity-status--warning', 'vh-connectivity-status--error');
        cloudWarningShown = false;
    }

    function status(message, kind = 'warning', autoHideMs = 6500) {
        if (!document.body) return;
        if (!statusEl) {
            statusEl = document.createElement('div');
            statusEl.id = 'voidhop-connectivity-status';
            statusEl.className = 'vh-connectivity-status';
            statusEl.setAttribute('role', 'status');
            statusEl.setAttribute('aria-live', 'polite');
            document.body.appendChild(statusEl);
        }
        statusEl.textContent = message;
        statusEl.classList.remove('vh-connectivity-status--warning', 'vh-connectivity-status--error');
        statusEl.classList.add(kind === 'error' ? 'vh-connectivity-status--error' : 'vh-connectivity-status--warning', 'is-visible');
        if (autoHideMs) setTimeout(() => {
            if (statusEl && statusEl.textContent === message) statusEl.classList.remove('is-visible');
        }, autoHideMs);
    }

    function showCloudUnavailable() {
        // Show one short warning per outage. Never pin a banner to the HUD.
        if (cloudWarningShown) return;
        cloudWarningShown = true;
        status('Cloud unavailable. Saves, purchases, and online rewards are paused; you can keep playing.', 'warning', 6500);
    }

    async function registerOfflineWorker() {
        if (!('serviceWorker' in navigator) || !window.isSecureContext) return false;
        try {
            const swUrl = new URL('sw.js', appBase);
            const scopePath = new URL('./', appBase).pathname;
            await navigator.serviceWorker.register(swUrl.href, {
                scope: scopePath,
                updateViaCache: 'none'
            });
            // Do not let a broken cache install prevent the online game from
            // starting. If install/activation stalls, fall back to normal CDN
            // loading for this visit and show the offline-cache warning.
            let readyTimer = null;
            const readyRegistration = await Promise.race([
                navigator.serviceWorker.ready,
                new Promise(resolve => { readyTimer = setTimeout(() => resolve(null), 15000); })
            ]);
            if (readyTimer) clearTimeout(readyTimer);
            if (!readyRegistration) return false;

            if (!navigator.serviceWorker.controller) {
                await new Promise(resolve => {
                    let done = false;
                    const finish = () => {
                        if (done) return;
                        done = true;
                        clearTimeout(timer);
                        navigator.serviceWorker.removeEventListener('controllerchange', finish);
                        resolve();
                    };
                    const timer = setTimeout(finish, 8000);
                    navigator.serviceWorker.addEventListener('controllerchange', finish, { once: true });
                });
            }
            return !!navigator.serviceWorker.controller;
        } catch (error) {
            console.warn('[VoidHop] Offline cache could not be initialized:', error);
            return false;
        }
    }

    function loadScript(src) {
        return new Promise((resolve, reject) => {
            const script = document.createElement('script');
            script.async = false;
            script.src = src;
            script.onload = () => resolve(src);
            script.onerror = () => {
                script.remove();
                reject(new Error('Could not load ' + src));
            };
            document.body.appendChild(script);
        });
    }

    function showFatalLoadError(error) {
        console.error('[VoidHop] Startup failed:', error);
        const panel = document.createElement('div');
        panel.className = 'vh-startup-fatal';
        const card = document.createElement('div');
        card.className = 'vh-startup-fatal__card';
        const title = document.createElement('h1');
        title.textContent = 'VOIDHOP COULD NOT LOAD';
        const message = document.createElement('p');
        message.textContent = navigator.onLine
            ? 'A required game file could not be loaded. Refresh the page or check the hosting link.'
            : 'This link has not cached all required game files yet. Connect to the internet, open this link once, and wait for the game to finish loading before playing offline.';
        const detail = document.createElement('small');
        detail.textContent = String(error?.message || error || 'Unknown startup error');
        const button = document.createElement('button');
        button.textContent = 'RELOAD';
        button.className = 'vh-btn vh-btn--primary vh-startup-fatal__button';
        button.addEventListener('click', () => location.reload());
        card.append(title, message, detail, button);
        panel.appendChild(card);
        document.body.appendChild(panel);
    }

    window.addEventListener('offline', () => {
        window.__VOIDHOP_CLOUD_REACHABLE__ = false;
        showCloudUnavailable();
    });

    let cloudProbeInFlight = false;
    async function verifyCloudConnection() {
        if (cloudProbeInFlight) return window.__VOIDHOP_CLOUD_REACHABLE__ === true;
        const check = window.__VOIDHOP_CHECK_CLOUD__;
        if (typeof check !== 'function') {
            window.__VOIDHOP_CLOUD_REACHABLE__ = false;
            return false;
        }
        cloudProbeInFlight = true;
        try {
            const reachable = await check();
            if (reachable) clearStatus();
            return reachable;
        } finally { cloudProbeInFlight = false; }
    }

    window.addEventListener('online', async () => {
        // Do not enable local saves or trigger cloud sync just because the OS
        // says a network interface is up; verify the actual cloud service.
        window.__VOIDHOP_CLOUD_REACHABLE__ = false;
        const reachable = await verifyCloudConnection();
        if (!reachable) {
            showCloudUnavailable();
            return;
        }
        clearStatus();
        window.dispatchEvent(new Event('voidhopNetworkRestored'));
    });

    (async function start() {
        const controlled = await registerOfflineWorker();
        window.__VOIDHOP_ASSET_BASE__ = controlled
            ? new URL('__vh_assets__/', appBase).href
            : CDN_BASE;
        window.__VOIDHOP_OFFLINE_CACHE_SUPPORTED__ = controlled;

        const engineUrl = controlled
            ? new URL('__vh_vendor__/playcanvas-stable.min.js', appBase).href
            : ENGINE_CDN;
        try {
            await loadScript(engineUrl);
        } catch (error) {
            // A direct CDN fallback is only useful while connected; it is not
            // advertised as an offline solution.
            if (controlled && navigator.onLine) {
                console.warn('[VoidHop] Cached engine route failed; trying the official CDN once.', error);
                await loadScript(ENGINE_CDN);
            } else {
                throw error;
            }
        }

        for (const file of GAME_SCRIPTS) {
            await loadScript(new URL('js/' + file, appBase).href);
            if (file === 'voidhopDB.js') {
                // Verify actual internet/cloud reachability before main.js can
                // initialize SaveData or allow any durable profile writes.
                const reachable = await verifyCloudConnection();
                if (!reachable) {
                    showCloudUnavailable();
                }
            }
        }

        if (window.__VOIDHOP_CLOUD_REACHABLE__ !== true) {
            showCloudUnavailable();
        }

        // Catch network loss where the browser never fires `offline` (for
        // example, Wi-Fi connected without upstream internet). A failed probe
        // closes the save gate; recovery reopens it and triggers queued sync.
        let lastCloudReachable = window.__VOIDHOP_CLOUD_REACHABLE__ === true;
        setInterval(async () => {
            if (!navigator.onLine) {
                window.__VOIDHOP_CLOUD_REACHABLE__ = false;
                lastCloudReachable = false;
                showCloudUnavailable();
                return;
            }
            const reachable = await verifyCloudConnection();
            if (reachable && !lastCloudReachable) {
                clearStatus();
                window.dispatchEvent(new Event('voidhopNetworkRestored'));
            } else if (!reachable) {
                showCloudUnavailable();
            }
            lastCloudReachable = reachable;
        }, 20000);
    })().catch(showFatalLoadError);
})();
