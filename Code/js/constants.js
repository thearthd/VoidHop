// VoidHop Constants & Configuration
const VOIDHOP = {
    VERSION: '1.0.0',
    BUILD_VERSION: 59, // Server-enforced client build; increment on every production rollout.

RARITY: {
    common:    { label: 'Common',    color: '#aaaaaa', glow: 'rgba(170,170,170,0.4)', border: 'rgba(170,170,170,0.4)' },
    uncommon:  { label: 'Uncommon',  color: '#44ff88', glow: 'rgba(68,255,136,0.4)',  border: 'rgba(68,255,136,0.4)'  },
    rare:      { label: 'Rare',      color: '#4488ff', glow: 'rgba(68,136,255,0.4)',  border: 'rgba(68,136,255,0.4)'  },
    epic:      { label: 'Epic',      color: '#aa44ff', glow: 'rgba(170,68,255,0.4)',  border: 'rgba(170,68,255,0.4)'  },
    legendary: { label: 'Legendary', color: '#ffcc00', glow: 'rgba(255,204,0,0.4)',   border: 'rgba(255,204,0,0.4)'   },
    void:      { label: 'Void',      color: '#ff44cc', glow: 'rgba(255,68,204,0.4)',  border: 'rgba(255,68,204,0.4)'  },
},

    // Lane positions (X axis)
    LANES: [-5.0, -2.5, 0, 2.5, 5.0],
    LANE_COUNT: 5,
    REGULAR_LANE_MIN: 1,
    REGULAR_LANE_MAX: 3,
    TALL_LANES: [0, 4],

// Tile settings
    TILE: {
        WIDTH: 3.0,
        HEIGHT: 0.3,
        DEPTH: 3.0,
SPAWN_Z: -60,   // 5 tiles ahead at spacing 4.5
DESPAWN_Z: 6,
VISIBLE_COUNT: 8,
POOL_SIZE: 18, // Covers active travel distance at base speed plus spawn/visual safety buffer.
        SPACING: 1.0,       // Z distance between tiles at SPEED.BASE
        MIN_SPACING: 0.0,
        MAX_SPACING: 1000.0,
        MAX_SPACING_RATIO: 1000.0,  // effectively no cap — spacing tracks speed 1:1 (clamped by MAX_SPACING)
        Y_POS: -1.5,
        MIN_Y_VARIATION: -2,        // base lowest offset at SPEED.BASE
        MAX_Y_VARIATION: 2,         // base highest offset at SPEED.BASE
        Y_VARIATION_SPEED_SCALE: 0.2, // extra +/- range added per unit of speed above BASE
        MAX_Y_VARIATION_RANGE: 4.0,    // hard cap on total range so it never gets absurd
    },

    // Coin settings
    COIN: {
        POOL_SIZE: 1000,
        HOVER_HEIGHT: 0.8,
        SPIN_SPEED: 180,
        COLLECT_RADIUS: 1.2,
    },

    // Player settings
PLAYER: {
    START_X: 0,
    START_Y: 2,
    START_Z: 0,
    BOUNCE_HEIGHT: 10,
    DOUBLE_JUMP_HEIGHT: 2.5,
    BOOST_HEIGHT: 30.0,
    BOOST_COOLDOWN: 10,
    SLAM_GRAVITY: 35,
    FALL_DEATH_Y: -8,
    LANE_SWITCH_SPEED: 20,
    BOUNCE_DURATION: 0.45,
    HITBOX_WIDTH: 0.6,
    HITBOX_HEIGHT: 0.6,
    HITBOX_DEPTH: 0.6,
},

    // Speed scaling
    SPEED: {
        BASE: 15.0,
        INCREMENT: 2,
        MILESTONE: 20,           // tiles per speed increase
        MAX: 100,
    },

DIFFICULTIES: {
    easy:   { label: 'Easy',   tileW: 5.3, tileD: 5.3, freeCoinEvery: null, speedIncrement: 1,  desc: '3×3 tile size | 1x score multiplier | 1x speed increment' },
    medium: { label: 'Medium', tileW: 3.3, tileD: 3.3, freeCoinEvery: 500,  speedIncrement: 2,  desc: '2×2 tile size | 1 free coin every 500 score | 1.5x score multiplier | 2x speed increment'  },
    hard:   { label: 'Hard',   tileW: 1.3, tileD: 1.3, freeCoinEvery: 100,  speedIncrement: 3, desc: '1×1 tile size | 1 free coin every 100 score | 2x score multiplier | 3x speed increment'  },
},
    // Scoring
    SCORE: {
        PER_TILE: 10,
        MILESTONE_BONUS: 250,
        MILESTONE_TILES: 10,     // score bonus interval; speed uses SPEED.MILESTONE (20)
    },
    
    SKIP: {
        BASE_COIN: 0.5,        // coins for the smallest scored skip (skipping 1 tile)
        COIN_STEP: 1,         // extra coins added per additional tile skipped
        BASE_SCORE: 50,       // score for the smallest scored skip
        SCORE_STEP: 40,       // extra score added per additional tile skipped
        MAX_TRACKED: 6,       // cap for label/escalation purposes (x6 Skip!! etc.)
        LABELS: ['Skip', 'Double Skip', 'Triple Skip', 'Quad Skip', 'Penta Skip', 'ULTRA SKIP'],
    },
    
    TALL_TILE: {
        MIN_GAP: 10,          // tiles between tall-tile spawns (inclusive random range)
        MAX_GAP: 20,
        HEIGHT: 5.0,           // adjustable vertical offset above normal tile Y_POS
        COIN_COUNT: 3,
    CHANCE_PER_TILE: 0.25,
    },
    
POWERUP_TILE: {
    MIN_GAP: 20,
    MAX_GAP: 30,
    CHANCE_PER_TILE: 0.25,
},
    // Camera / hit shake effects
    SHAKE: {
        LAND_AMOUNT: 0.05,
        LAND_DURATION: 0.12,
        SKIP_AMOUNT: 0.12,
        SKIP_DURATION: 0.22,
        BIG_SKIP_AMOUNT: 0.22,
        BIG_SKIP_DURATION: 0.32,
        SLAM_AMOUNT: 0.3,
        SLAM_DURATION: 0.35,
        DEATH_AMOUNT: 0.4,
        DEATH_DURATION: 0.5,
    },

    // Coin spawning
    COIN_SPAWN: {
        MIN_GAP: 5,
        MAX_GAP: 10,
        CLUSTER_MIN_GAP: 20,
        CLUSTER_MAX_GAP: 30,
        CLUSTER_COUNT: 1,
    },

CAMERA: {
    OFFSET_X: 0,
    OFFSET_Y: 6,
    OFFSET_Z: 9,
    FOV: 60,
    LOOK_AHEAD: -3,
    CAM_Y_FOLLOW: 1,   // ← add this
    CAM_ANGLE: -18,
},

    // Visual
    COLORS: {
        VOID_PURPLE: new pc.Color(0.4, 0.0, 0.8),
        NEON_CYAN: new pc.Color(0.0, 0.9, 1.0),
        NEON_MAGENTA: new pc.Color(1.0, 0.0, 0.8),
        WHITE: new pc.Color(1, 1, 1),
        TILE_BASE: new pc.Color(0.08, 0.04, 0.18),
        TILE_GLOW: new pc.Color(0.5, 0.1, 1.0),
        COIN_COLOR: new pc.Color(1.0, 0.85, 0.0),
        BACKGROUND: new pc.Color(0.01, 0.0, 0.04),
    },

    // Particles
    PARTICLES: {
        BOUNCE_COUNT: 12,
        BOOST_COUNT: 20,
        SLAM_COUNT: 25,
        TRAIL_COUNT: 8,
        COIN_COLLECT_COUNT: 15,
        LOW_DETAIL_MULTIPLIER: 0.3,
    },

    // Game states
    STATE: {
        MENU: 'menu',
        PLAYING: 'playing',
        DEAD: 'dead',
        SHOP: 'shop',
        OPTIONS: 'options',
    },


    
};

const VoidHopEvents = (() => {
    const _listeners = {};
    return {
        on(event, fn)  {
            if (!_listeners[event]) _listeners[event] = [];
            _listeners[event].push(fn);
        },
        off(event, fn) {
            if (!_listeners[event]) return;
            _listeners[event] = _listeners[event].filter(f => f !== fn);
        },
        emit(event, ...args) {
            (_listeners[event] || []).forEach(fn => fn(...args));
        },
    };
})();

const SaveData = {
    KEY: 'voidhop_save',
    CURRENT_VERSION: 9,

    defaults() {
        return {
            coins: 0,
            highScore: 0,
            highScores: { easy: 0, medium: 0, hard: 0 },
            coinlessHighScoreEasy: 0,
            lowDetail: false,
            totalTiles: 0,
            totalRuns: 0,
            hasSeenTutorial: false,
            difficulty: 'medium',
            graphics: {
                fog: true,
                platformLight: true,
                skybox: true,
                particles: true,
                stars: true,
                rimLight: true,
                edgeGlow: true,
                cameraFrame: true,
                models: true,
                showFps: false,
                menuSpectrum: true,
                spectrumBars: 32,
                spectrumIntensity: 6,
                spectrumOpacity: 0.1,
                spectrumXOffset: 0,
                spectrumSpacing: 0.65,
                spectrumBarWidth: 0.5,
                spectrumFps: 60,
                menuCameraZoomSpeed: 16,
                menuCameraZoomIntensity: 0.5,
                menuCameraZoomMax: 2.7,
                menuCameraBounce: true,
            },
            controls: {
                left: 'ArrowLeft',
                right: 'ArrowRight',
                jump: 'Space',
                boost: 'ShiftLeft',
                slam: 'KeyS',
            },
            cameraHeight: VOIDHOP.CAMERA.OFFSET_Y,
            cameraFov: VOIDHOP.CAMERA.FOV,
            camYFollow: VOIDHOP.CAMERA.CAM_Y_FOLLOW,
            camXFollow: 0.3,
            camAngle: VOIDHOP.CAMERA.CAM_ANGLE,

            equippedSkin: 'voidball',
            ownedBalls: ['voidball'],
            ownedTileBundles: ['voidtilebundle'],
            ownedBadges: [],

            bpLevel: 0,
            bpClaimed: [],

            fragments: 0,
            ownedSongs: ['voidhopmenusong1'],

            equipped: {
                ball_skin: 'voidball',
                platform_bundle: 'voidtilebundle',
                menu_song: 'voidhopmenusong1',
            },

            xp: 0,
            level: 1,
            quests: null,
            unlockedBadges: [],

            stats: {
                totalPowerups: 0,
                lifetimeCoins: 0,
                totalBoosts: 0,
                totalJumps: 0,
                maxSpeed: 0,
            },

            hudLayout: {
                scoreHud: { x: 0.06, y: 0.08 },
                coinHud: { x: 0.50, y: 0.06 },
                boost: { x: 0.50, y: 0.92 },
                voidMult: { x: 0.50, y: 0.80 },
                popup: { x: 0.50, y: 0.50 },
                powerupReel: { x: 0.50, y: 0.18 },
                powerupCountdown: { x: 0.06, y: 0.75 },
            },
            hudLayouts: {
                pc: {
                    scoreHud: { x: 0.06, y: 0.08 }, coinHud: { x: 0.50, y: 0.06 },
                    boost: { x: 0.50, y: 0.92 }, voidMult: { x: 0.50, y: 0.80 },
                    popup: { x: 0.50, y: 0.50 }, powerupReel: { x: 0.50, y: 0.18 },
                    powerupCountdown: { x: 0.06, y: 0.75 },
                },
                mobile: {
                    scoreHud: { x: 0.185, y: 0.07 }, coinHud: { x: 0.60, y: 0.068 },
                    boost: { x: 0.50, y: 0.91 }, voidMult: { x: 0.50, y: 0.15 },
                    popup: { x: 0.50, y: 0.48 }, powerupReel: { x: 0.50, y: 0.23 },
                    powerupCountdown: { x: 0.07, y: 0.72 },
                    mobileBoost: { x: 0.86, y: 0.82 },
                    pauseButton: { x: 0.91, y: 0.065 },
                },
            },
            mobile: {
                enabled: true,
                boostMode: 'button',
                boostX: 0.86,
                boostY: 0.82,
            },
        };
    },

    getHudLayouts(saveData) {
        const defaults = this.defaults();
        const src = this._isPlainObject(saveData?.hudLayouts) ? saveData.hudLayouts : {};
        const legacy = this._isPlainObject(saveData?.hudLayout) ? saveData.hudLayout : defaults.hudLayout;
        const merge = (base, incoming) => {
            const out = {};
            Object.keys(base).forEach(key => out[key] = Object.assign({}, base[key], this._isPlainObject(incoming?.[key]) ? incoming[key] : {}));
            return out;
        };
        const mobile = merge(defaults.hudLayouts.mobile, src.mobile);
        if (!this._isPlainObject(src.mobile?.mobileBoost) && this._isPlainObject(saveData?.mobile)) {
            const oldX = Number(saveData.mobile.boostX);
            const oldY = Number(saveData.mobile.boostY);
            if (Number.isFinite(oldX)) mobile.mobileBoost.x = Math.max(0.08, Math.min(0.92, oldX));
            if (Number.isFinite(oldY)) mobile.mobileBoost.y = Math.max(0.08, Math.min(0.92, oldY));
        }
        return {
            pc: merge(defaults.hudLayouts.pc, this._isPlainObject(src.pc) ? src.pc : legacy),
            mobile,
        };
    },

    getActiveHudLayout(saveData, forcedMode = null) {
        const layouts = this.getHudLayouts(saveData);
        const mode = forcedMode || ((window.matchMedia?.('(pointer: coarse)').matches || navigator.maxTouchPoints > 0) ? 'mobile' : 'pc');
        return layouts[mode === 'mobile' ? 'mobile' : 'pc'];
    },

    _migrations: [
        {
            version: 5,
            apply(result, parsed) {
                const legacy = parsed.ownedSkins || [];
                if (legacy.length) {
                    result.ownedBalls = result.ownedBalls || [];
                    legacy.forEach(id => {
                        if (!result.ownedBalls.includes(id)) result.ownedBalls.push(id);
                    });
                }
                delete result.ownedSkins;
            },
        },
        {
            version: 8,
            apply(result) {
                // Earlier menu-camera zoom builds stored 10 / 3 as their
                // defaults. Upgrade only those exact defaults; preserve any
                // values the player intentionally customized.
                const graphics = result.graphics || (result.graphics = {});
                if (Number(graphics.menuCameraZoomSpeed) === 10) graphics.menuCameraZoomSpeed = 16;
                if (Number(graphics.menuCameraZoomIntensity) === 3) graphics.menuCameraZoomIntensity = 5;
            },
        },
    ],

    _dirty: false,
    _flushTimer: null,
    _pendingData: null,
    _transientData: new WeakSet(),

    // Gameplay works against a disposable profile snapshot. It may contain
    // local reward previews, so it must never be persisted directly. Only a
    // server-confirmed reward response is copied into the durable profile.
    markTransient(data) {
        if (data && typeof data === 'object') this._transientData.add(data);
        return data;
    },

    _isTransient(data) {
        return !!data && typeof data === 'object' && this._transientData.has(data);
    },

    // Offline play is supported, but offline gameplay/profile changes are
    // session-only. Keep the last successfully cached profile read-only until
    // connectivity returns; never write a local offline progression snapshot.
    _isOffline() {
        if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
        // Fail closed until the bootstrap has verified the actual Supabase
        // endpoint. navigator.onLine can be true on Wi-Fi with no internet.
        return typeof window === 'undefined' || window.__VOIDHOP_CLOUD_REACHABLE__ !== true;
    },

    _clone(obj) {
        return JSON.parse(JSON.stringify(obj ?? {}));
    },

    _isPlainObject(v) {
        return !!v && typeof v === 'object' && !Array.isArray(v);
    },

    _fillDefaults(target, defaults) {
        if (!this._isPlainObject(target)) target = {};
        for (const key of Object.keys(defaults)) {
            const dv = defaults[key];
            const tv = target[key];

            if (Array.isArray(dv)) {
                if (!Array.isArray(tv)) target[key] = this._clone(dv);
            } else if (this._isPlainObject(dv)) {
                target[key] = this._fillDefaults(this._isPlainObject(tv) ? tv : {}, dv);
            } else if (tv === undefined) {
                target[key] = dv;
            }
        }
        return target;
    },

    _deepMerge(target, source) {
        if (!this._isPlainObject(target) || !this._isPlainObject(source)) return target;
        for (const key of Object.keys(source)) {
            const sv = source[key];
            if (Array.isArray(sv)) {
                target[key] = this._clone(sv);
            } else if (this._isPlainObject(sv)) {
                if (!this._isPlainObject(target[key])) target[key] = {};
                this._deepMerge(target[key], sv);
            } else if (sv !== undefined) {
                target[key] = sv;
            }
        }
        return target;
    },

_cleanList(value, fallback = []) {
        if (!Array.isArray(value)) return this._clone(fallback);
        return [...new Set(value.filter(v => typeof v === 'string'))];
    },

    // Canonical IDs for Battle Pass cosmetics and rewards. Keep old aliases
    // readable so saved items and cloud rewards migrate without being lost.
    _cosmeticIdAliases: {
        bp_ball_10: 'corn_ball',
        bp_ball_30: 'quantum_sphere',
        bp_ball_40: 'void_collectors_ball',
        bp_ball_50: 'saturn_ball',
        bundle_bp_20: 'trampoline_bundle',
        bundle_bp_40: 'rift_bundle',
        bp_25: 'battle_veteran_badge',
        bp_50: 'saturn_orbit_badge',
    },

    canonicalizeCosmeticId(id) {
        if (typeof id !== 'string') return id;
        const aliases = this._cosmeticIdAliases;
        if (aliases[id]) return aliases[id];
        const separator = id.indexOf('__');
        if (separator > 0) {
            const base = id.slice(0, separator);
            if (aliases[base]) return aliases[base] + id.slice(separator);
        }
        return id;
    },

    canonicalizeCosmeticList(list) {
        return [...new Set((Array.isArray(list) ? list : [])
            .filter(id => typeof id === 'string')
            .map(id => this.canonicalizeCosmeticId(id)))];
    },

    // Server responses are authoritative for newly granted items, but older
    // profiles can omit the starter cosmetics entirely. Union the arrays and
    // re-seed defaults so a reward save cannot make owned items disappear.
    mergeOwnership(data, source) {
        if (!this._isPlainObject(data)) return data;
        const src = this._isPlainObject(source) ? source : {};
        ['ownedBalls', 'ownedTileBundles', 'ownedSongs', 'ownedBadges', 'unlockedBadges'].forEach(key => {
            const local = Array.isArray(data[key]) ? data[key] : [];
            const remote = Array.isArray(src[key]) ? src[key] : [];
            data[key] = this.canonicalizeCosmeticList([...local, ...remote]);
        });
        const localClaims = Array.isArray(data.bpClaimed) ? data.bpClaimed : [];
        const remoteClaims = Array.isArray(src.bpClaimed) ? src.bpClaimed : [];
        data.bpClaimed = [...new Set([...localClaims, ...remoteClaims]
            .filter(v => typeof v === 'number' && Number.isFinite(v)))];
        return this.ensureStarterOwnership(data);
    },

    ensureStarterOwnership(data) {
        if (!this._isPlainObject(data)) return data;
        this.addToList(data, 'ownedBalls', 'voidball');
        this.addToList(data, 'ownedTileBundles', 'voidtilebundle');
        this.addToList(data, 'ownedSongs', 'voidhopmenusong1');
        if (!this._isPlainObject(data.equipped)) data.equipped = {};
        data.equipped.ball_skin = data.equipped.ball_skin || 'voidball';
        data.equipped.platform_bundle = data.equipped.platform_bundle || 'voidtilebundle';
        data.equipped.menu_song = data.equipped.menu_song || 'voidhopmenusong1';
        if (!data.ownedBalls.includes(data.equipped.ball_skin)) data.equipped.ball_skin = 'voidball';
        if (!data.ownedTileBundles.includes(data.equipped.platform_bundle)) data.equipped.platform_bundle = 'voidtilebundle';
        if (!data.ownedSongs.includes(data.equipped.menu_song)) data.equipped.menu_song = 'voidhopmenusong1';
        data.equippedSkin = data.equipped.ball_skin;
        return data;
    },

    _cleanNumberList(value, fallback = []) {
        if (!Array.isArray(value)) return this._clone(fallback);
        return [...new Set(value.filter(v => typeof v === 'number' && Number.isFinite(v)))];
    },

    _sanitize(raw) {
        const d = this.defaults();
        const result = this._isPlainObject(raw) ? this._clone(raw) : {};
        this._fillDefaults(result, d);

        result.coins = Math.max(0, Math.min(9999999, Number(result.coins) || 0));
        result.highScore = Math.max(0, Math.min(9999999, Math.floor(Number(result.highScore) || 0)));

        result.highScores = this._isPlainObject(result.highScores) ? result.highScores : this._clone(d.highScores);
        result.highScores.easy = Math.max(0, Math.min(9999999, Math.floor(Number(result.highScores.easy) || 0)));
        result.highScores.medium = Math.max(0, Math.min(9999999, Math.floor(Number(result.highScores.medium) || 0)));
        result.highScores.hard = Math.max(0, Math.min(9999999, Math.floor(Number(result.highScores.hard) || 0)));
        result.coinlessHighScoreEasy = Math.max(0, Math.min(9999999, Math.floor(Number(result.coinlessHighScoreEasy) || 0)));

        result.lowDetail = !!result.lowDetail;
        result.totalTiles = Math.max(0, Math.min(999999999, Math.floor(Number(result.totalTiles) || 0)));
        result.totalRuns = Math.max(0, Math.min(999999999, Math.floor(Number(result.totalRuns) || 0)));
        result.hasSeenTutorial = !!result.hasSeenTutorial;
        result.difficulty = ['easy', 'medium', 'hard'].includes(result.difficulty) ? result.difficulty : d.difficulty;

        result.graphics = this._isPlainObject(result.graphics) ? Object.assign({}, d.graphics, result.graphics) : this._clone(d.graphics);
        result.graphics.fog = !!result.graphics.fog;
        result.graphics.platformLight = !!result.graphics.platformLight;
        result.graphics.skybox = !!result.graphics.skybox;
        result.graphics.particles = !!result.graphics.particles;
        result.graphics.stars = !!result.graphics.stars;
        result.graphics.rimLight = !!result.graphics.rimLight;
        result.graphics.edgeGlow = !!result.graphics.edgeGlow;
        result.graphics.cameraFrame = !!result.graphics.cameraFrame;
        result.graphics.models = !!result.graphics.models;
        result.graphics.showFps = !!result.graphics.showFps;
        result.graphics.menuSpectrum = !!result.graphics.menuSpectrum;
        result.graphics.spectrumBars = Math.max(1, Math.min(256, Math.floor(Number(result.graphics.spectrumBars) || d.graphics.spectrumBars)));
        result.graphics.spectrumIntensity = Math.max(0, Math.min(100, Math.floor(Number(result.graphics.spectrumIntensity) || d.graphics.spectrumIntensity)));
        result.graphics.spectrumOpacity = Math.max(0, Math.min(1, Number(result.graphics.spectrumOpacity) || d.graphics.spectrumOpacity));
        result.graphics.spectrumXOffset = Number(result.graphics.spectrumXOffset) || d.graphics.spectrumXOffset;
        result.graphics.spectrumSpacing = Number(result.graphics.spectrumSpacing) || d.graphics.spectrumSpacing;
        result.graphics.spectrumBarWidth = Number(result.graphics.spectrumBarWidth) || d.graphics.spectrumBarWidth;
        result.graphics.spectrumFps = Math.max(1, Math.min(240, Math.floor(Number(result.graphics.spectrumFps) || d.graphics.spectrumFps)));

        result.controls = this._isPlainObject(result.controls) ? Object.assign({}, d.controls, result.controls) : this._clone(d.controls);
        for (const key of Object.keys(result.controls)) {
            result.controls[key] = typeof result.controls[key] === 'string' ? result.controls[key] : d.controls[key];
        }

        const mobile = this._isPlainObject(result.mobile) ? result.mobile : d.mobile;
        result.mobile = {
            enabled: typeof mobile.enabled === 'boolean' ? mobile.enabled : d.mobile.enabled,
            boostMode: mobile.boostMode === 'doubleTap' ? 'doubleTap' : 'button',
            boostX: Math.max(0.08, Math.min(0.92, Number.isFinite(Number(mobile.boostX)) ? Number(mobile.boostX) : d.mobile.boostX)),
            boostY: Math.max(0.08, Math.min(0.92, Number.isFinite(Number(mobile.boostY)) ? Number(mobile.boostY) : d.mobile.boostY)),
        };

        result.cameraHeight = Number(result.cameraHeight) || d.cameraHeight;
        result.cameraFov = Number(result.cameraFov) || d.cameraFov;
        result.camYFollow = Number.isFinite(Number(result.camYFollow)) ? Number(result.camYFollow) : d.camYFollow;
        result.camXFollow = Number.isFinite(Number(result.camXFollow)) ? Math.max(0, Math.min(1, Number(result.camXFollow))) : d.camXFollow;
        result.camAngle = Number(result.camAngle) || d.camAngle;

        result.equippedSkin = typeof result.equippedSkin === 'string' ? this.canonicalizeCosmeticId(result.equippedSkin) : d.equippedSkin;
        result.ownedBalls = this.canonicalizeCosmeticList(this._cleanList(result.ownedBalls, d.ownedBalls));
        result.ownedTileBundles = this.canonicalizeCosmeticList(this._cleanList(result.ownedTileBundles, d.ownedTileBundles));
        result.ownedBadges = this.canonicalizeCosmeticList(this._cleanList(result.ownedBadges, d.ownedBadges));
        result.bpClaimed = this._cleanNumberList(result.bpClaimed, d.bpClaimed);
        result.ownedSongs = this.canonicalizeCosmeticList(this._cleanList(result.ownedSongs, d.ownedSongs));
        result.unlockedBadges = this.canonicalizeCosmeticList(this._cleanList(result.unlockedBadges, d.unlockedBadges));

        result.bpLevel = Math.max(0, Math.min(9999, Math.floor(Number(result.bpLevel) || 0)));
        result.fragments = Math.max(0, Math.min(9999999, Math.floor(Number(result.fragments) || 0)));
        result.xp = Math.max(0, Math.min(999999999, Math.floor(Number(result.xp) || 0)));
        result.level = Math.max(1, Math.min(9999, Math.floor(Number(result.level) || 1)));

        result.quests = result.quests && typeof result.quests === 'object' ? result.quests : d.quests;
        result.stats = this._isPlainObject(result.stats) ? Object.assign({}, d.stats, result.stats) : this._clone(d.stats);
        result.stats.totalPowerups = Math.max(0, Math.min(999999999, Math.floor(Number(result.stats.totalPowerups) || 0)));
        result.stats.lifetimeCoins = Math.max(0, Math.min(999999999, (Number(result.stats.lifetimeCoins) || 0)));
        result.stats.totalBoosts = Math.max(0, Math.min(999999999, Math.floor(Number(result.stats.totalBoosts) || 0)));
        result.stats.totalJumps = Math.max(0, Math.min(999999999, Math.floor(Number(result.stats.totalJumps) || 0)));
        result.stats.maxSpeed = Number(result.stats.maxSpeed) || 0;

        const cleanHud = (source, fallback) => {
            const merged = {};
            Object.keys(fallback).forEach(slot => {
                const pos = this._isPlainObject(source?.[slot]) ? source[slot] : fallback[slot];
                merged[slot] = {
                    x: Number.isFinite(Number(pos.x)) ? Math.max(-0.25, Math.min(1.25, Number(pos.x))) : fallback[slot].x,
                    y: Number.isFinite(Number(pos.y)) ? Math.max(-0.25, Math.min(1.25, Number(pos.y))) : fallback[slot].y,
                };
            });
            return merged;
        };
        const legacyHud = this._isPlainObject(raw?.hudLayout) ? raw.hudLayout : d.hudLayout;
        const sourceHudLayouts = this._isPlainObject(raw?.hudLayouts) ? raw.hudLayouts : {};
        result.hudLayouts = {
            pc: cleanHud(this._isPlainObject(sourceHudLayouts.pc) ? sourceHudLayouts.pc : legacyHud, d.hudLayouts.pc),
            mobile: cleanHud(sourceHudLayouts.mobile, d.hudLayouts.mobile),
        };
        // Migrate legacy Mobile-tab Boost coordinates into the mobile HUD profile.
        if (!this._isPlainObject(sourceHudLayouts.mobile?.mobileBoost) && this._isPlainObject(raw?.mobile)) {
            const oldBoostX = Number(raw.mobile.boostX);
            const oldBoostY = Number(raw.mobile.boostY);
            if (Number.isFinite(oldBoostX)) result.hudLayouts.mobile.mobileBoost.x = Math.max(0.08, Math.min(0.92, oldBoostX));
            if (Number.isFinite(oldBoostY)) result.hudLayouts.mobile.mobileBoost.y = Math.max(0.08, Math.min(0.92, oldBoostY));
        }
        // Keep the legacy field as a PC alias for older callers and saves.
        result.hudLayout = Object.fromEntries(Object.entries(result.hudLayouts.pc).map(([k, v]) => [k, { ...v }]));
        result.equipped = this._isPlainObject(result.equipped) ? Object.assign({}, d.equipped, result.equipped) : this._clone(d.equipped);
        result.equipped.ball_skin = this.canonicalizeCosmeticId(result.equipped.ball_skin);
        result.equipped.platform_bundle = this.canonicalizeCosmeticId(result.equipped.platform_bundle);
        result.equipped.menu_song = this.canonicalizeCosmeticId(result.equipped.menu_song);
        // Preserve legacy ball selections saved before the equipped.ball_skin slot existed.
        if ((!raw?.equipped || typeof raw.equipped.ball_skin !== 'string') && typeof result.equippedSkin === 'string') {
            result.equipped.ball_skin = result.equippedSkin;
        }

        // Every account always owns the starter cosmetics. This repairs
        // older saves that were created before starter songs/tiles were tracked.
        this.ensureStarterOwnership(result);

        const fromVersion = Math.floor(Number(result.saveVersion) || 0);
        result.saveVersion = this.CURRENT_VERSION;
        return result;
    },

    load() {
        try {
            const raw = localStorage.getItem(this.KEY);
            if (!raw) return this.snapshot(this.defaults());
            const parsed = JSON.parse(raw);
            let result = this._sanitize(parsed);
            const fromVersion = Math.floor(Number(parsed?.saveVersion) || 0);
            this._migrations
                .filter(m => m.version > fromVersion)
                .forEach(m => m.apply(result, parsed));
            result = this._sanitize(result);
            result.saveVersion = this.CURRENT_VERSION;
            return result;
        } catch (e) {
            return this.snapshot(this.defaults());
        }
    },

    snapshot(data) {
        return this._clone(this._sanitize(data));
    },

    update(data, patch) {
        const target = this._isPlainObject(data) ? data : this.defaults();
        this._deepMerge(target, patch || {});
        const clean = this._sanitize(target);

        if (this._isPlainObject(target)) {
            for (const key of Object.keys(target)) delete target[key];
            Object.assign(target, clean);
        }

        this.saveNow(target);
        return target;
    },

    // A cloud profile is authoritative for every progression/economy field.
    // Local pending run records are kept separately because they are submitted
    // to the reward endpoint, never accepted as part of save_data.
    updateFromRemote(data, patch) {
        const remote = this._isPlainObject(patch) ? this._clone(patch) : {};
        const localPending = Array.isArray(data?.pendingRuns) ? this._clone(data.pendingRuns) : [];
        const authoritative = [
            'coins', 'fragments', 'xp', 'level', 'totalRuns', 'totalTiles',
            'highScore', 'highScores', 'stats', 'bpLevel', 'bpClaimed',
            'ownedBalls', 'ownedTileBundles', 'ownedSongs', 'ownedBadges',
            'unlockedBadges', 'quests', 'coinlessHighScoreEasy',
        ];
        authoritative.forEach(key => {
            if (Object.prototype.hasOwnProperty.call(remote, key)) return;
            // Missing server fields are not permission to keep locally edited state.
            const defaults = this.defaults();
            if (Object.prototype.hasOwnProperty.call(defaults, key)) remote[key] = this._clone(defaults[key]);
        });
        if (localPending.length) remote.pendingRuns = localPending;
        const result = this.update(data || this.defaults(), remote);
        return this.ensureStarterOwnership(result);
    },

    save(data) {
        if (this._isOffline() || this._isTransient(data)) {
            clearTimeout(this._flushTimer);
            this._flushTimer = null;
            this._dirty = false;
            this._pendingData = null;
            return;
        }
        this._pendingData = this.snapshot(data);
        this._dirty = true;
        if (!this._flushTimer) {
            this._flushTimer = setTimeout(() => this._flush(), 2000);
        }
    },

    saveNow(data) {
        clearTimeout(this._flushTimer);
        this._flushTimer = null;
        this._dirty = false;
        this._pendingData = null;
        const clean = this.snapshot(data);
        if (this._isOffline() || this._isTransient(data)) return clean;
        try {
            localStorage.setItem(this.KEY, JSON.stringify(clean));
        } catch (e) {}
        return clean;
    },

    _flush() {
        this._flushTimer = null;
        if (!this._dirty || !this._pendingData) return;
        if (this._isOffline()) {
            this._dirty = false;
            this._pendingData = null;
            return;
        }
        this._dirty = false;
        try {
            localStorage.setItem(this.KEY, JSON.stringify(this._pendingData));
        } catch (e) {}
        this._pendingData = null;
    },

    ensureObject(data, key) {
        if (!this._isPlainObject(data[key])) data[key] = {};
        return data[key];
    },

    ensureList(data, key) {
        if (!Array.isArray(data[key])) data[key] = [];
        return data[key];
    },

    addToList(data, key, value) {
        const arr = this.ensureList(data, key);
        if (!arr.includes(value)) arr.push(value);
        return arr;
    },

    setEquipped(data, slot, itemId) {
        const equipped = this.ensureObject(data, 'equipped');
        const canonicalId = this.canonicalizeCosmeticId(itemId);
        equipped[slot] = canonicalId;
        if (slot === 'ball_skin') data.equippedSkin = canonicalId;
        return canonicalId;
    },
};
