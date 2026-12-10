/* VoidHop offline cache. Each hosting origin keeps its own independent cache. */
'use strict';

const CACHE_VERSION = 'voidhop-offline-v63-restored-spectrum-dual-audio-analysis';
const SHELL_CACHE = CACHE_VERSION + '-shell';
const FILE_CACHE = CACHE_VERSION + '-files';
const ASSET_CACHE = CACHE_VERSION + '-remote-assets';
importScripts('./js/assetSource.js');
const CDN_BASE = self.__VOIDHOP_CDN_BASE__;
const RAW_BASE = self.__VOIDHOP_RAW_BASE__;
const ENGINE_URL = 'https://code.playcanvas.com/playcanvas-stable.min.js';
const SHELL_FILES = [
    './', './index.html', './sw.js', './js/assetSource.js', './js/bootstrap.js',
    './css/style.css', './css/voidUI.css',
    './js/assetLoader.js', './js/constants.js', './js/entityManager.js',
    './js/sceneUtils.js', './js/infoPanel.js', './js/skins.js', './js/skinViewer.js',
    './js/audioManager.js', './js/effects.js', './js/ui.js',
    './js/voidUI.js', './js/tile.js', './js/tileSequencer.js', './js/tileManager.js',
    './js/coinManager.js', './js/mobileControls.js', './js/player.js', './js/powerupHUD.js', './js/powerupTilePool.js',
    './js/powerupManager.js', './js/gameScene.js', './js/gameLoop.js', './js/coinHeaven.js',
    './js/runEnd.js', './js/game.js', './js/menu.js', './js/shop.js', './js/options.js',
    './js/inventory.js', './js/achievements.js', './js/battlepass.js', './js/quests.js',
    './js/loadingScreen.js', './js/difficultyPicker.js', './js/auth.js',
    './js/accountSettings.js', './js/voidhopDB.js', './js/notifications.js', './js/authScreen.js', './js/leaderboards.js',
    './js/main.js', './js/pauseMenu.js', './js/tutorial.js'
];

const SCOPE_URL = new URL(self.registration.scope);
const ASSET_PREFIX = new URL('__vh_assets__/', SCOPE_URL);
const VENDOR_PREFIX = new URL('__vh_vendor__/', SCOPE_URL);

self.addEventListener('install', event => {
    event.waitUntil((async () => {
        const cache = await caches.open(SHELL_CACHE);
        // Static shell assets must be cached before this worker activates.
        // Bypass the browser HTTP cache here; otherwise a new worker can end up
        // caching stale files from the previous deployment.
        await Promise.all(SHELL_FILES.map(async path => {
            const url = new URL(path, SCOPE_URL).href;
            const response = await fetch(url, { cache: 'reload' });
            if (!response.ok) throw new Error(`Failed to cache ${path}: ${response.status}`);
            await cache.put(url, response);
        }));
        await self.skipWaiting();
    })());
});

self.addEventListener('activate', event => {
    event.waitUntil((async () => {
        const keep = new Set([SHELL_CACHE, FILE_CACHE, ASSET_CACHE]);
        const names = await caches.keys();
        await Promise.all(names.filter(name => name.startsWith('voidhop-offline-') && !keep.has(name))
            .map(name => caches.delete(name)));
        await self.clients.claim();
    })());
});

function safeAssetPath(url, prefix) {
    if (url.origin !== prefix.origin || !url.pathname.startsWith(prefix.pathname)) return null;
    const path = url.pathname.slice(prefix.pathname.length);
    if (!path || path.includes('\\') || path.split('/').some(part => part === '.' || part === '..')) return null;
    return path;
}

async function cacheSuccessfulRemoteResponse(cache, request, response) {
    if (response && response.ok && response.type !== 'opaque' && response.type !== 'error') {
        try { await cache.put(request, response.clone()); } catch (e) {
            console.warn('[VoidHop SW] Could not cache remote asset:', request.url, e);
        }
    }
}

async function fetchAndCacheRemote(request, remoteUrl, cacheName, rawFallbackUrl = null) {
    const cache = await caches.open(cacheName);
    const cached = await cache.match(request);
    if (cached) return cached;

    const fetchOptions = {
        method: 'GET',
        mode: 'cors',
        credentials: 'omit',
        redirect: 'follow',
        cache: 'no-cache'
    };

    let primaryResponse = null;
    let primaryError = null;
    try {
        primaryResponse = await fetch(remoteUrl, fetchOptions);
        if (primaryResponse.ok) {
            await cacheSuccessfulRemoteResponse(cache, request, primaryResponse);
            return primaryResponse;
        }
        console.warn(`[VoidHop SW] Primary asset host returned HTTP ${primaryResponse.status}; trying GitHub Raw:`, request.url);
    } catch (error) {
        primaryError = error;
        console.warn('[VoidHop SW] Primary asset host request failed; trying GitHub Raw:', request.url, error);
    }

    // The fallback is per-file, not a repository/archive download. Successful
    // jsDelivr responses never reach this branch and stay on the primary host.
    let fallbackResponse = null;
    let fallbackError = null;
    if (rawFallbackUrl && rawFallbackUrl !== remoteUrl) {
        try {
            fallbackResponse = await fetch(rawFallbackUrl, fetchOptions);
            if (fallbackResponse.ok) {
                await cacheSuccessfulRemoteResponse(cache, request, fallbackResponse);
                return fallbackResponse;
            }
            console.warn(`[VoidHop SW] GitHub Raw returned HTTP ${fallbackResponse.status}:`, request.url);
        } catch (error) {
            fallbackError = error;
            console.warn('[VoidHop SW] GitHub Raw fallback request failed:', request.url, error);
        }
    }

    // Preserve the most useful HTTP response for the calling loader, which
    // will apply its own retry policy before showing the fatal asset message.
    if (fallbackResponse) return fallbackResponse;
    if (primaryResponse) return primaryResponse;

    const stale = await cache.match(request);
    if (stale) return stale;
    const reason = fallbackError || primaryError || new Error('Both asset hosts failed.');
    return new Response(`VoidHop asset could not be fetched from jsDelivr or GitHub Raw. ${reason.message || reason}`, {
        status: 504,
        headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' }
    });
}

self.addEventListener('fetch', event => {
    const request = event.request;
    if (request.method !== 'GET') return;
    const url = new URL(request.url);

    const assetPath = safeAssetPath(url, ASSET_PREFIX);
    if (assetPath) {
        const primaryUrl = CDN_BASE + assetPath;
        const rawFallbackUrl = (self.__VOIDHOP_GET_RAW_ASSET_URL__ && self.__VOIDHOP_GET_RAW_ASSET_URL__(request.url)) || (RAW_BASE + assetPath);
        event.respondWith(fetchAndCacheRemote(request, primaryUrl, ASSET_CACHE, rawFallbackUrl));
        return;
    }

    const vendorPath = safeAssetPath(url, VENDOR_PREFIX);
    if (vendorPath === 'playcanvas-stable.min.js') {
        event.respondWith(fetchAndCacheRemote(request, ENGINE_URL, ASSET_CACHE));
        return;
    }

    if (url.origin !== self.location.origin) return;

    if (request.mode === 'navigate') {
        event.respondWith((async () => {
            try {
                const response = await fetch(request);
                if (response && response.ok) {
                    const cache = await caches.open(FILE_CACHE);
                    cache.put(request, response.clone()).catch(() => {});
                }
                return response;
            } catch (error) {
                return (await caches.match(request)) ||
                    (await caches.match(new URL('index.html', SCOPE_URL).href)) ||
                    (await caches.match(new URL('./', SCOPE_URL).href)) ||
                    new Response('VoidHop shell is not cached yet. Connect once to prepare this link.', { status: 503 });
            }
        })());
        return;
    }

    // Cache-first for the static app shell. This is safe because each deployment
    // changes CACHE_VERSION when its code changes.
    event.respondWith((async () => {
        const cached = await caches.match(request);
        if (cached) return cached;
        try {
            const response = await fetch(request);
            if (response && response.ok) {
                const cache = await caches.open(FILE_CACHE);
                cache.put(request, response.clone()).catch(() => {});
            }
            return response;
        } catch (error) {
            return new Response('This VoidHop file is not cached yet.', { status: 504 });
        }
    })());
});

