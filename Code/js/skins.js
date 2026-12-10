// skins.js - VoidHop Centralized Skin Registry
// All skin definitions live here: models, sounds, rarities, fallbacks.
// Other files should reference SKINS.getBallSkin(id) / SKINS.getAllBallSkins() etc.

const SKINS = (() => {

    // ─── Asset Base URLs ──────────────────────────────────────────────────────


    // Older save files and deployed reward endpoints may still return these IDs.
    // Keep them readable at the registry boundary while storing only canonical IDs.
    const LEGACY_ID_ALIASES = Object.freeze({
        bp_ball_10: 'corn_ball',
        bp_ball_30: 'quantum_sphere',
        bp_ball_40: 'void_collectors_ball',
        bp_ball_50: 'saturn_ball',
        bundle_bp_20: 'trampoline_bundle',
        bundle_bp_40: 'rift_bundle',
        bp_25: 'battle_veteran_badge',
        bp_50: 'saturn_orbit_badge',
    });

    function normalizeId(id) {
        if (typeof id !== 'string') return id;
        if (LEGACY_ID_ALIASES[id]) return LEGACY_ID_ALIASES[id];
        const separator = id.indexOf('__');
        if (separator > 0) {
            const base = id.slice(0, separator);
            if (LEGACY_ID_ALIASES[base]) return LEGACY_ID_ALIASES[base] + id.slice(separator);
        }
        return id;
    }

    // ─── LDM (Low-Detail / Primitive) Fallback Models ─────────────────────────
    // Used when a skin has no dedicated GLB. Each entry maps a skin id to a
    // descriptive color key that player.js turns into a coloured sphere.
    // Add a `ldmModel` URL here if you later make a lightweight GLB for that skin.
    const LDM_FALLBACKS = {
        soccer:  { color: 'soccer',  ldmModel: null },
        phantom: { color: 'phantom', ldmModel: null },
        inferno: { color: 'inferno', ldmModel: null },
        crystal: { color: 'crystal', ldmModel: null },
        // Balls without dedicated GLBs yet
        quantum_sphere: { color: 'quantum_sphere', ldmModel: null },
    };

const SHOP_CATALOG = [

    { id: 'beachball',   type: 'ball_skin',   currency: 'coins',     cost: 150  },
    { id: 'soccer',      type: 'ball_skin',   currency: 'coins',     cost: 300  },
    { id: 'voidhopffa',  type: 'menu_song',   currency: 'fragments', cost: 500  },

];


const BALL_SKINS = [
        {
            id: 'voidball', name: 'Void Ball', price: 0, owned: true, rarity: 'common',
            model:     ASSET_URLS.ball_voidball,
            shopImage: ASSET_URLS.preview_voidball,
            sounds: { soft: 'playVoidballLandSoft', hard: 'playVoidballLandHard' },
            desc: 'The original void-forged sphere.',
        },
        {
            id: 'beachball', name: 'Beach Ball', price: 150, owned: false, rarity: 'common',
            model:     ASSET_URLS.ball_beachball,
            shopImage: ASSET_URLS.preview_beachball,
            sounds: { soft: 'playVoidballLandSoft', hard: 'playVoidballLandHard' },
            desc: 'Chill vibes in the void.',
        },
        {
            id: 'soccer', name: 'Soccer Ball', price: 300, owned: false, rarity: 'common',
            model:     ASSET_URLS.ball_soccerball,
            shopImage: ASSET_URLS.preview_soccerball,
            sounds: { soft: 'playVoidballLandSoft', hard: 'playVoidballLandHard' },
            desc: 'A swirling cosmos compressed.',
        },
        // ── Void Pass Balls ──────────────────────────────────────────────────
        {
            id: 'corn_ball', name: 'Corn Ball', price: 0, owned: false,
            rarity: 'rare', source: 'battlepass', unlockTier: 10,
            model:     ASSET_URLS.ball_cornball,
            shopImage: ASSET_URLS.preview_cornball,
            sounds: { soft: 'playLandSoft', hard: 'playLandHard' },
            desc: 'Tuff',
        },
        {
            id: 'quantum_sphere', name: 'Quantum Sphere', price: 0, owned: false,
            rarity: 'epic', source: 'battlepass', unlockTier: 30,
            model: null,
            sounds: { soft: 'playVoidballLandSoft', hard: 'playVoidballLandHard' },
            desc: 'Exists in multiple states at once.',
        },
        {
            id: 'void_collectors_ball', name: 'Void Collectors Ball', price: 0, owned: false,
            rarity: 'legendary', source: 'battlepass', unlockTier: 40,
            model:     ASSET_URLS.ball_voidmasterball,
            shopImage: ASSET_URLS.preview_voidmasterball,
            sounds: { soft: 'playVoidballLandSoft', hard: 'playVoidballLandHard' },
            desc: 'Mastery of the void, manifest.',
        },
        {
            id: 'saturn_ball', name: 'Saturn Ball', price: 0, owned: false,
            rarity: 'legendary', source: 'battlepass', unlockTier: 50,
            model:      ASSET_URLS.ball_saturnball,
            ringModel:  ASSET_URLS.ball_saturnring,
            shopImage:  ASSET_URLS.preview_saturnball,
            sounds: { soft: 'playLandSoft', hard: 'playLandHard' },
            desc: 'Ringed wanderer of the void.',
        },
    ];

// ─── Tile Bundle Definitions ────────────────────────────────────────────────
// Each bundle groups all four platform types that unlock together.
// tiles.platform        → platform_skin      (Platform 1)
// tiles.platform2       → platform2_skin     (Platform 2)
// tiles.coinPlatform    → coin_platform_skin  (3-Coin Platform)
// tiles.powerupPlatform → powerup_platform_skin (Powerup Platform)
//
// tileUrl entries can be null if the model isn't ready yet.
const TILE_BUNDLES = [
    {
        id: 'voidtilebundle', name: 'Void Bundle', rarity: 'common',
        source: 'default', owned: true,
        desc: 'VoidHop Default set.',
        shopImage: ASSET_URLS.preview_tile_void,
        tiles: {
            platform:        { tileUrl: ASSET_URLS.tile_void_platform,   tileColor: null },
            platform2:       { tileUrl: ASSET_URLS.tile_void_platform2,  tileColor: null },
            coinPlatform:    { tileUrl: ASSET_URLS.tile_void_coin,        tileColor: null },
            powerupPlatform: { tileUrl: ASSET_URLS.tile_void_powerup,     tileColor: null },
        },
    },
    {
        id: 'bundle_disco', name: 'Disco Bundle', rarity: 'uncommon',
        source: 'shop', price: 800, owned: false,
        desc: 'Glowing neon edges across every platform.',
        shopImage: ASSET_URLS.preview_tile_disco,
        tiles: {
            platform:        { tileUrl: ASSET_URLS.tile_disco_platform,   tileColor: null },
            platform2:       { tileUrl: ASSET_URLS.tile_disco_platform2,  tileColor: null },
            coinPlatform:    { tileUrl: ASSET_URLS.tile_disco_coin,        tileColor: null },
            powerupPlatform: { tileUrl: ASSET_URLS.tile_disco_powerup,     tileColor: null },
        },
    },
    // ── Void Pass Bundles ───────────────────────────────────────────────────
    {
        id: 'trampoline_bundle', name: 'Trampoline Bundle', rarity: 'uncommon',
        source: 'battlepass', unlockTier: 20, owned: false,
        desc: 'Bouncy trampoline platforms, void-forged.',
        shopImage: ASSET_URLS.preview_tile_trampoline,
        tiles: {
            platform:        { tileUrl: ASSET_URLS.tile_trampoline_platform,   tileColor: null },
            platform2:       { tileUrl: ASSET_URLS.tile_trampoline_platform2,  tileColor: null },
            coinPlatform:    { tileUrl: ASSET_URLS.tile_trampoline_coin,        tileColor: null },
            powerupPlatform: { tileUrl: ASSET_URLS.tile_trampoline_powerup,     tileColor: null },
        },
    },
    {
        id: 'rift_bundle', name: 'Rift Bundle', rarity: 'epic',
        source: 'battlepass', unlockTier: 40, owned: false,
        desc: 'Goldleaf coins and rift-energy powerup tiles.',
        shopImage: null,
        tiles: {
            platform:        { tileUrl: null, tileColor: '#cc8800' },
            platform2:       { tileUrl: null, tileColor: '#cc8800' },
            coinPlatform:    { tileUrl: null, tileColor: '#ffcc00' },
            powerupPlatform: { tileUrl: null, tileColor: '#aa44ff' },
        },
    },
];

// Internal map: bundle slot → the platform type key used by tileManager / inventory equip
const _SLOT_TO_TYPE = {
    platform:        'platform_skin',
    platform2:       'platform2_skin',
    coinPlatform:    'coin_platform_skin',
    powerupPlatform: 'powerup_platform_skin',
};

// Derive a flat PLATFORM_SKINS structure from bundles so tileManager.js and
// inventory equip helpers continue to work without changes.
function _buildPlatformSkins() {
    const map = {
        platform_skin:          [],
        platform2_skin:         [],
        coin_platform_skin:     [],
        powerup_platform_skin:  [],
    };
    TILE_BUNDLES.forEach(bundle => {
        Object.entries(bundle.tiles).forEach(([slot, tile]) => {
            const type = _SLOT_TO_TYPE[slot];
            if (!type) return;
            map[type].push({
                id:        bundle.id + '__' + slot,
                bundleId:  bundle.id,
                name:      bundle.name,
                rarity:    bundle.rarity,
                source:    bundle.source,
                owned:     !!bundle.owned,
                unlockTier: bundle.unlockTier || null,
                desc:      bundle.desc,
                tileUrl:   tile.tileUrl   || null,
                tileColor: tile.tileColor || null,
                shopImage: bundle.shopImage || null,
            });
        });
    });
    return map;
}

// Lazily built once
let _platformSkins = null;
function _getPlatformSkins() {
    if (!_platformSkins) _platformSkins = _buildPlatformSkins();
    return _platformSkins;
}

    // ─── Public API ────────────────────────────────────────────────────────────

    /** All ball skin definitions (including battle pass). */
    function getAllBallSkins() { return BALL_SKINS; }

function getShopBallSkins() {
    return BALL_SKINS.filter(s => s.id !== 'default' && s.id !== 'voidball' && s.source !== 'battlepass');
}

    /** Single ball skin by id. */
    function getBallSkin(id) {
        const normalizedId = normalizeId(id);
        return BALL_SKINS.find(s => s.id === normalizedId) || null;
    }

    /**
     * Resolve the GLB model URL for a ball skin.
     * If the skin has no model, checks LDM_FALLBACKS for a lightweight GLB.
     * Returns null if no model exists at all (caller should use colored sphere).
     */
    function resolveModelUrl(skinId) {
        const normalizedId = normalizeId(skinId);
        const skin = getBallSkin(normalizedId);
        if (!skin) return null;
        if (skin.model) return skin.model;
        const ldm = LDM_FALLBACKS[normalizedId];
        return (ldm && ldm.ldmModel) ? ldm.ldmModel : null;
    }

    /**
     * Resolve the fallback color key for a ball skin that has no GLB.
     * Returns the skin id (used by player.js color map) or null if a GLB exists.
     */
    function resolveFallbackColor(skinId) {
        const normalizedId = normalizeId(skinId);
        const skin = getBallSkin(normalizedId);
        if (!skin) return null;
        if (resolveModelUrl(normalizedId)) return null; // has a real model
        return normalizedId; // player.js will use this as the color key
    }

    /** Get the sound method names for a ball skin id. Falls back to default sounds. */
    function getSounds(skinId) {
        const skin = getBallSkin(skinId);
        if (skin && skin.sounds) return skin.sounds;
        return { soft: 'playVoidballLandSoft', hard: 'playVoidballLandHard' };
    }

/** All tile bundle definitions. */
function getAllTileBundles() { return TILE_BUNDLES; }

/** Single bundle by id. */
function getTileBundle(id) { const normalizedId = normalizeId(id); return TILE_BUNDLES.find(b => b.id === normalizedId) || null; }

/** Bundles available in the shop (not default, not battlepass). */
function getShopTileBundles() {
    return TILE_BUNDLES.filter(b => b.source === 'shop');
}

/** All platform skin arrays keyed by type (derived from bundles — for tileManager compatibility). */
function getAllPlatformSkins() { return _getPlatformSkins(); }

/** Platform skins of a specific type (derived from bundles). */
function getPlatformSkins(type) { return _getPlatformSkins()[type] || []; }

/**
 * Single platform skin by id.
 * Accepts both bundle-slot ids (e.g. 'bundle_void__platform') and bundle ids
 * (returns the first slot's entry for backwards compat).
 */
function getPlatformSkin(id) {
    id = normalizeId(id);
    for (const skins of Object.values(_getPlatformSkins())) {
        const found = skins.find(s => s.id === id);
        if (found) return found;
    }
    return null;
}

function getDefaultOwnedIds() {
    // Not used for ownership logic anymore — real ownership lives in saveData.
    // Kept for any legacy callers; returns just the two starter ids.
    return ['voidball', 'voidtilebundle', 'voidhopmenusong1'];
}

function getDefaultEquipped() {
    return {
        ball_skin:        'voidball',
        platform_bundle:  'voidtilebundle',
        menu_song:        'voidhopmenusong1',
    };
}

    function getPreviewBackground(skinId) {
        const skin = getBallSkin(skinId) || getPlatformSkin(skinId);
        if (skin && skin.shopImage) return `url('${skin.shopImage}')`;
        const gradients = {
            common:    'linear-gradient(135deg, #1a1a2e, #16213e)',
            uncommon:  'linear-gradient(135deg, #0f3460, #1a1a2e)',
            rare:      'linear-gradient(135deg, #4a0080, #1a0030)',
            epic:      'linear-gradient(135deg, #6a0dad, #2d0057)',
            legendary: 'linear-gradient(135deg, #ff6b00, #4a0080)',
            void:      'linear-gradient(135deg, #000000, #1a0030)',
        };
        const rarity = skin ? skin.rarity : 'common';
        return gradients[rarity] || gradients.common;
    }

    function hasImage(skinId) {
        const skin = getBallSkin(skinId) || getPlatformSkin(skinId);
        return !!(skin && skin.shopImage);
    }


const MENU_SONGS = [
    {
        id:       'voidhopmenusong1',
        name:     'VoidHop (Original)',
        rarity:   'common',
        source:   'default',
        owned:    true,
        price:    0,
        audioKey: 'menu',
        image:    ASSET_URLS.preview_song_menu,
        desc:     'The classic VoidHop menu theme.',
    },
    {
        id:       'voidhopffa',
        name:     'VoidFFA is FUN',
        rarity:   'epic',
        source:   'battlepass',
        owned:    false,
        price:    0,
        audioKey: 'menu_ffa',
        image:    ASSET_URLS.preview_song_ffa,
        desc:     'A high-energy menu theme unlocked at Tier 30.',
    },
    {
        id:       'voidhopmenuOG',
        name:     'VoidHop, First Rendition',
        rarity:   'rare',
        source:   'shop',
        owned:    false,
        price:    10,
        currency: 'fragments',
        audioKey: 'menu_og',
        image:    ASSET_URLS.preview_song_first,
        desc:     'The very first VoidHop menu theme, before it all began.',
    },
];

function getAllMenuSongs()  { return MENU_SONGS; }
function getMenuSong(id)   { return MENU_SONGS.find(s => s.id === id) || null; }
function getShopMenuSongs(){ return MENU_SONGS.filter(s => s.source === 'shop'); }


return {
    getAllBallSkins,
    normalizeId,
    LEGACY_ID_ALIASES,
    getShopBallSkins,
    getBallSkin,
    resolveModelUrl,
    resolveFallbackColor,
    getSounds,
    getPreviewBackground,
    hasImage,
    getAllTileBundles,
    getTileBundle,
    getShopTileBundles,
    getAllPlatformSkins,
    getPlatformSkins,
    getPlatformSkin,
    getDefaultOwnedIds,
    getDefaultEquipped,
    LDM_FALLBACKS,
    BALL_SKINS,
    TILE_BUNDLES,
    getAllMenuSongs,
    getMenuSong,
    getShopMenuSongs,
};

})();

window.SKINS = SKINS;