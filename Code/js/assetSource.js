// Single source for remote game assets.
// Update ONLY this commit when publishing new asset bundles.
(function () {
    'use strict';

    const OWNER = 'thearthd';
    const REPOSITORY = 'VoidHop';
    const COMMIT = 'e09daf1';
    const CDN_BASE = `https://cdn.jsdelivr.net/gh/${OWNER}/${REPOSITORY}@${COMMIT}/`;
    const RAW_BASE = `https://raw.githubusercontent.com/${OWNER}/${REPOSITORY}/${COMMIT}/`;

    self.__VOIDHOP_ASSET_COMMIT__ = COMMIT;
    // jsDelivr is the primary host. GitHub Raw is used only when the primary
    // request fails, so successful asset traffic stays on the CDN.
    self.__VOIDHOP_CDN_BASE__ = CDN_BASE;
    self.__VOIDHOP_RAW_BASE__ = RAW_BASE;

    // Convert either a jsDelivr URL or the service-worker's same-origin
    // /__vh_assets__/ URL into the matching direct GitHub Raw file URL.
    // This helper is shared by the page and the service worker.
    self.__VOIDHOP_GET_RAW_ASSET_URL__ = function (input) {
        if (!input) return null;

        let parsed;
        try {
            const base = self.location && self.location.href ? self.location.href : CDN_BASE;
            parsed = new URL(String(input), base);
        } catch (_) {
            return null;
        }

        let path = '';
        try {
            const cdnBase = new URL(CDN_BASE);
            if (parsed.origin === cdnBase.origin && parsed.pathname.startsWith(cdnBase.pathname)) {
                path = parsed.pathname.slice(cdnBase.pathname.length);
            } else {
                const marker = '/__vh_assets__/';
                const markerIndex = parsed.pathname.indexOf(marker);
                if (markerIndex >= 0) path = parsed.pathname.slice(markerIndex + marker.length);
                else {
                    const rawBase = new URL(RAW_BASE);
                    if (parsed.origin === rawBase.origin && parsed.pathname.startsWith(rawBase.pathname)) {
                        return parsed.href;
                    }
                    return null;
                }
            }
        } catch (_) {
            return null;
        }

        const pathOnly = path.split('?')[0].split('#')[0];
        if (!pathOnly || pathOnly.startsWith('/') || pathOnly.includes('\\')) return null;
        const segments = pathOnly.split('/');
        if (segments.some(segment => {
            if (!segment) return true;
            try {
                const decoded = decodeURIComponent(segment);
                return decoded === '.' || decoded === '..' || decoded.includes('\\');
            } catch (_) {
                return true;
            }
        })) return null;

        return RAW_BASE + path + parsed.search;
    };

    // The favicon is an ordinary link rather than an Image object, so give it
    // the same one-time direct-file fallback as the game's other images.
    try {
        if (typeof document !== 'undefined') {
            const icon = document.getElementById('vh-favicon') || document.querySelector('link[rel="icon"]');
            if (icon) {
                icon.href = CDN_BASE + 'Textures/General/favicon-32x32.png';
                icon.addEventListener('error', function () {
                    if (icon.dataset && icon.dataset.vhRawFallbackTried) return;
                    if (icon.dataset) icon.dataset.vhRawFallbackTried = '1';
                    const fallback = self.__VOIDHOP_GET_RAW_ASSET_URL__(icon.href);
                    if (fallback) icon.href = fallback;
                }, { once: true });
            }

            // Covers menu/UI <img> elements that use ASSET_URLS directly rather
            // than the explicit preloader. The preloader itself has its own
            // retry/fallback handling in assetLoader.js.
            document.addEventListener('error', function (event) {
                const image = event.target;
                if (!image || image.tagName !== 'IMG') return;
                if (image.dataset && image.dataset.vhRawFallbackTried) return;
                const fallback = self.__VOIDHOP_GET_RAW_ASSET_URL__(image.currentSrc || image.src);
                if (!fallback) return;
                if (image.dataset) image.dataset.vhRawFallbackTried = '1';
                image.src = fallback;
            }, true);
        }
    } catch (_) {}
})();
