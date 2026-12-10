// game.js — Game orchestrator
// Heavy logic lives in: gameScene.js, gameLoop.js, coinHeaven.js

// One deterministic random stream per run. Every gameplay-affecting random
// choice receives this function so a displayed seed can recreate the same
// tile lanes, bonus placements, coin cadence, and power-up rolls.
function createVoidHopRunRandom(seed) {
    let state = (Number(seed) >>> 0) || 1;
    return function () {
        state = (state + 0x6d2b79f5) >>> 0;
        let value = Math.imul(state ^ (state >>> 15), 1 | state);
        value ^= value + Math.imul(value ^ (value >>> 7), 61 | value);
        return ((value ^ (value >>> 14)) >>> 0) / 0x100000000;
    };
}

function createVoidHopRunSeed() {
    try {
        if (window.crypto?.getRandomValues) {
            const values = new Uint32Array(1);
            window.crypto.getRandomValues(values);
            return (values[0] % 2147483646) + 1;
        }
    } catch (error) { /* Fall back for restricted browser contexts. */ }
    return (Math.floor(Math.random() * 2147483646) + 1);
}

class Game {
    constructor(app, audio, ui, saveData, assets, lowDetail, onRunCommit) {
        this.app       = app;
        this.audio     = audio;
        this.ui        = ui;
        this.saveData  = saveData;
        this.assets    = assets;
        this._runSeed  = createVoidHopRunSeed();
        this._random   = createVoidHopRunRandom(this._runSeed);
        this.lowDetail = lowDetail;
        this.graphics  = saveData?.graphics || {
            fog: true, platformLight: true, skybox: true, particles: true,
            stars: true, rimLight: true, edgeGlow: true, cameraFrame: true, models: true,
        };

        // AchievementSystem.onRunStart has been REMOVED — it existed only to
        // snapshot state for a rollback system that no longer exists (nothing
        // is mutated locally except the disposable local preview).

        // Run state
        this.score       = 0;
        this.coins       = 0;
        this.tilesLanded = 0;
        this.startTime   = 0;
        this.elapsed     = 0;
        this.speed       = VOIDHOP.SPEED.BASE;
        this.alive       = false;
        this.started     = false;
        // The best score before this run began. The celebration fires the
        // moment the live score first passes it instead of waiting for death.
        this._runHighScoreBaseline = Math.max(0, Number(this.saveData?.highScore) || 0);
        this._runDiffHighScoreBaseline = Math.max(0, Number(this.saveData?.highScores?.[this.saveData?.difficulty || 'medium']) || 0);
        this._newHighScoreCelebrated = false;
        // Coinless achievement progress belongs to one run, not the profile.
        this.saveData._coinlessInvalidated = false;
        // Special-powerup triggers are run-scoped; never carry an uncompleted
        // activation from an interrupted/previous attempt into this run.
        this.saveData._pendingSpecialTriggers = [];

        // Per-run stat counters
        this._runJumps      = 0;
        this._runBoosts     = 0;
        this._runPowerups   = 0;
        this._runSkipXp     = 0;
        this._maxSpeedThisRun = 0;
        this._earnedBadgeIdsThisRun = [];

        // Tile tracking
        this._lastTileLandedIndex = null;
        this._lastLandedTileIndex = -1;
        this._tilesPassed         = 0;

        // Scene refs
        this._camera    = null;
        this._skybox    = null;
        this._lights    = [];
        this._stars     = [];
this._entities = new EntityPool();

        // Subsystems (set in init)
        this.effects        = null;
        this.tileManager    = null;
        this.coinManager    = null;
        this.player         = null;
        this.powerupManager = null;

        // Multipliers / active effects
        this._speedMult            = 1.0;
        this._scoreMultiplier      = 1;
        this._coinMultiplier       = 1;
        this._coinSpawnMult        = 1;
        this._coinFrenzyActive     = false;
        this._coinFrenzyCount      = 0;
        this._tileSizeScale        = 1.0;
        this._tileSizeTarget       = 1.0;
        this._hyperdriveMult       = 1.0;
        this._hyperdriveTarget     = 1.0;
        this._hyperdriveRampTime   = 0;
        this._hyperdriveRampDuration = 0.5;

        // Coin heaven state
        this._coinHeavenActive    = false;
        this._coinHeavenEntity    = null;
        this._coinHeavenSpeedMult = 1.0;

        this._updateBound = this._update.bind(this);
        
    }

    init() {
        this._setupLighting();
        this._setupCamera();
        this._setupSkybox();
        this._applyBloom();
        if (this.graphics.stars) this._setupStars();

        // Effects
        this.effects = new Effects(this.app);
        this.effects.saveData = this.saveData;
        this.effects.graphics = this.graphics;
        this.effects.setLowDetail(this.lowDetail);
        this.effects.setParticlesEnabled(this.graphics.particles);
        this.effects.setModelsEnabled(this.graphics.models);
        if (!this.graphics.models) {
            this.effects._activeShips.forEach(s => { try { s.entity.destroy(); } catch(e){} });
            this.effects._activeShips = [];
        }

        // Coin manager
        this.coinManager = new CoinManager(this.app, this.effects, this.audio, this.lowDetail, this._random);
        this.coinManager.graphics = this.graphics;
        Object.defineProperty(this.coinManager, '_coinSpawnMult',    { get: () => this._coinSpawnMult });
        Object.defineProperty(this.coinManager, '_coinFrenzyActive', { get: () => this._coinFrenzyActive });
        Object.defineProperty(this.coinManager, '_coinFrenzyCount',  { get: () => this._coinFrenzyCount });

        // Tile manager
        this.tileManager = new TileManager(this.app, this.effects, this.audio, this._random);
        this.tileManager.graphics = this.graphics;

        // Powerup manager + callbacks
        this.powerupManager = new PowerupManager(this.app, this.effects, this.audio, this.lowDetail, this.saveData, this._random);
        // PowerupManager writes collection, activation, consume, and end events
        // into this run's log/review timeline through this reference.
        this.powerupManager._game = this;
        this.powerupManager.graphics = this.graphics;
        this.tileManager._powerupManager = this.powerupManager;
        this._wirePowerupCallbacks();

        // Player
        this._initPlayer();

        this.ui.buildHUD(this.saveData);
        this.alive   = true;
        this.started = true;
        this.startTime = Date.now();
        this.audio.playGameMusic();


        // The seed is created in the constructor, before any gameplay subsystem
// consumes randomness. Keep it stable for the complete run.
this._runLog = {
    seed:       this._runSeed,
    difficulty: this.saveData.difficulty || 'medium',
    startTime:  this.startTime,
    skips:      [],       // { tile: N, count: N } per skip
    powerups:   [],       // { tile: N, id: string } per powerup collected
    coinsFromTiles: 0,    // normal + cluster coins collected
    coinsFromSkips: 0,
    coinsFromMilestones: 0,
    coinsFromHyperdrive: 0,
    coinsFromFrenzy: 0,
    coinsFromCoinHeaven: 0,
    scoreEvents: [], // exact points awarded by each landing, skip, and score milestone
    scoreEventsTruncated: false,
};

// Manual-review telemetry: active-run gameplay controls only. Nothing is sent
// automatically; the record is discarded unless the player explicitly opts in.
this._reviewEvidence = { version: 2, events: [], samples: [], actions: [], truncated: false };
this._reviewLastSampleSecond = -1;
this._reviewHeldKeys = new Set();
this._reviewLastTargetLane = Number.isInteger(this.player?.targetLane) ? this.player.targetLane : 1;
this._reviewAllowedCodes = new Set([
    'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space',
    'ShiftLeft', 'ShiftRight', 'KeyA', 'KeyD', 'KeyS', 'KeyW', 'KeyR',
    ...Object.values(this.saveData?.controls || {}).filter(v => typeof v === 'string'),
    ...Object.values(window._voidhopControls || {}).filter(v => typeof v === 'string')
]);
this._reviewKeyDown = e => this._recordReviewKey(e, 'down');
this._reviewKeyUp = e => this._recordReviewKey(e, 'up');
window.addEventListener('keydown', this._reviewKeyDown, true);
window.addEventListener('keyup', this._reviewKeyUp, true);

// The server issues a one-use run ticket. A client-generated run ID is never
// accepted for rewards. If the ticket response arrives after death, main.js
// attaches it to the queued result by localRunKey and retries synchronization.
this._runTicketId = null;
this._runTicketResolved = !this.saveData.hasSeenTutorial || !Auth.isLoggedIn() || (typeof navigator !== 'undefined' && navigator.onLine === false);
this._pendingRunResultRef = null;
if (this.saveData.hasSeenTutorial && Auth.isLoggedIn() && this._runTicketResolved === false && VoidHopDB?.startRun) {
    this._runTicketPromise = VoidHopDB.startRun(this._runLog.difficulty).then(result => {
        this._runTicketResolved = true;
        if (result?.ok && result.runId) {
            this._runTicketId = result.runId;
            this._runServerStartedAt = result.startedAt || null;
            const pending = this._pendingRunResultRef;
            if (pending) {
                pending.runId = result.runId;
                pending.runTicketId = result.runId;
                pending.ticketPending = false;
                pending.serverStartedAt = result.startedAt;
                window.dispatchEvent(new CustomEvent('voidhopRunTicketReady', {
                    detail: { localRunKey: pending.localRunKey, runId: result.runId }
                }));
            }
        } else {
            console.warn('[VoidHop] Could not obtain a secure run ticket; this run will not be credited to cloud progression.', result?.error || 'Unknown error');
            if (this._pendingRunResultRef) {
                this._pendingRunResultRef.ticketPending = false;
                window.dispatchEvent(new CustomEvent('voidhopRunTicketReady', {
                    detail: { localRunKey: this._pendingRunResultRef.localRunKey, failed: true }
                }));
            }
        }
        return result;
    }).catch(error => {
        this._runTicketResolved = true;
        console.warn('[VoidHop] Secure run ticket request failed:', error);
        if (this._pendingRunResultRef) {
            this._pendingRunResultRef.ticketPending = false;
            window.dispatchEvent(new CustomEvent('voidhopRunTicketReady', {
                detail: { localRunKey: this._pendingRunResultRef.localRunKey, failed: true }
            }));
        }
        return { ok: false, error: 'Ticket request failed.' };
    });
}

        this.tutorial = null;
        this._tutorialPending = !this.saveData.hasSeenTutorial;
        this._registerInputListeners();
        this.app.on('update', this._updateBound);
    }

    _recordReviewAction(type, details = {}) {
        if (!this._reviewEvidence || !this.alive || !this.started || this._paused || this.tutorial?._active) return;
        const actions = this._reviewEvidence.actions;
        if (actions.length >= 5000) { this._reviewEvidence.truncated = true; return; }
        const allowed = new Set(['jump', 'boost', 'tile_land', 'coin_pickup', 'free_coin', 'skip', 'hyperdrive_coin', 'powerup_collect', 'powerup_activate', 'powerup_consume', 'powerup_end', 'lane_change']);
        if (!allowed.has(type)) return;
        const now = Date.now();
        const position = this.player?.getPosition?.();
        const round = value => Number.isFinite(Number(value)) ? Math.round(Number(value) * 100) / 100 : undefined;
        const context = type === 'tile_land' ? {} : {
            playerLane: Number.isInteger(this.player?.lane) ? this.player.lane : -1,
            x: round(position?.x), y: round(position?.y), z: round(position?.z),
            score: Math.max(0, Math.floor(this.score || 0)),
            coins: Math.max(0, Math.floor(this.coins || 0)),
            tilesLanded: Math.max(0, Math.floor(this.tilesLanded || 0)),
            speed: round(this.speed),
        };
        actions.push({ type, t: Math.max(0, Math.round((this.elapsed || 0) * 1000)), at: now, ...context, ...details });
    }

    _recordReviewKey(event, action) {
        if (!this._reviewEvidence || !this.alive || !this.started || this._paused || this.tutorial?._active) return;
        if (!event || !this._reviewAllowedCodes?.has(event.code)) return;
        if (event.repeat || event.isComposing) return;
        const target = event.target;
        if (target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName || ''))) return;
        const now = Date.now();
        const t = Math.max(0, Math.min(6 * 60 * 60 * 1000, now - this.startTime));
        const events = this._reviewEvidence.events;
        if (events.length >= 1800) { this._reviewEvidence.truncated = true; return; }
        // [elapsed milliseconds, UTC epoch milliseconds, key code, down/up]
        events.push([Math.round(t), now, event.code, action === 'down' ? 1 : 0]);
        if (action === 'down') this._reviewHeldKeys?.add(event.code);
        else this._reviewHeldKeys?.delete(event.code);
    }

    _recordReviewSample() {
        if (!this._reviewEvidence || !this.alive || this._paused || this.tutorial?._active) return;
        const second = Math.floor(this.elapsed || 0);
        if (second <= this._reviewLastSampleSecond) return;
        if (this._reviewEvidence.samples.length >= 360) {
            this._reviewEvidence.truncated = true;
            return;
        }
        this._reviewLastSampleSecond = second;
        const p = this.player?.getPosition?.();
        if (!p) return;
        const round = n => Math.round((Number(n) || 0) * 100) / 100;
        this._reviewEvidence.samples.push([
            second * 1000, Date.now(), round(p.x), round(p.y), round(p.z),
            Math.max(0, Math.floor(this.score || 0)), Math.max(0, Math.floor(this.coins || 0)),
            Math.max(0, Math.floor(this.tilesLanded || 0)), round(this.speed),
            [...(this._reviewHeldKeys || [])].slice(0, 12).sort()
        ]);
    }

    _getReviewEvidence() {
        return this._reviewEvidence ? {
            version: this._reviewEvidence.version,
            capturedAt: Date.now(),
            events: this._reviewEvidence.events.slice(0, 1800),
            samples: this._reviewEvidence.samples.slice(0, 360),
            actions: this._reviewEvidence.actions.slice(0, 5000),
            truncated: !!this._reviewEvidence.truncated,
            skips: (this._runLog?.skips || []).slice(0, 2000),
            powerups: (this._runLog?.powerups || []).slice(0, 500),
        } : null;
    }

    // ── Powerup callbacks ────────────────────────────────────────────────────
    _wirePowerupCallbacks() {
        const pm = this.powerupManager;

        pm.onPowerupCollected = () => { this._runPowerups++; };

        pm.onHyperdriveActivate = () => {
            if (window.AchievementSystem) {
                const spd = Math.round(this.speed - VOIDHOP.SPEED.BASE + 1);
                pm.onHyperdriveEnd = () => {
                    if (window.AchievementSystem) {
                        const spd = Math.round(this.speed - VOIDHOP.SPEED.BASE + 1);
                        if (spd >= 100) AchievementSystem.queueSpecialTrigger(this.saveData, 'hyper_vv100');
                        else if (spd >= 50) AchievementSystem.queueSpecialTrigger(this.saveData, 'hyper_vv50');
                    }
                };
            }
        };
        pm.onLunarDriftActivate = () => {
            if (window.AchievementSystem) {
                const spd = Math.round(this.speed - VOIDHOP.SPEED.BASE + 1);
                pm.onLunarDriftEnd = () => {
                    if (window.AchievementSystem) {
                        const spd = Math.round(this.speed - VOIDHOP.SPEED.BASE + 1);
                        if (spd >= 100) AchievementSystem.queueSpecialTrigger(this.saveData, 'lunar_vv100');
                        else if (spd >= 50) AchievementSystem.queueSpecialTrigger(this.saveData, 'lunar_vv50');
                    }
                };
            }
        };

        pm.onSpeedMult   = null; // replaced by hyperdrive ramp
        pm.onGravityMult = (mult) => { if (this.player) this.player._gravityMult = mult; };
        pm.onVoidWings   = () => {};
        pm.onDoubleJump  = (enabled) => {
            if (this.player) {
                this.player._powerupDoubleJump = enabled;
                this.player._powerupDoubleJumpUsed = false;
            }
        };
        pm.onCoinHeaven     = () => { this._triggerCoinHeaven(); };
pm.onHyperdriveCoin = () => { this.coins++; this._runLog.coinsFromHyperdrive++; this._recordReviewAction('hyperdrive_coin', { amount: 1 }); };
        pm.onBigTiles       = (count) => { this._tileSizeTarget = count > 0 ? 1.0 + count : 1.0; };
        pm.onScoreSurge     = (count) => { this._scoreMultiplier = count > 0 ? 1 + count : 1; };
        pm.onHyperdriveRamp = (target) => { this._hyperdriveTarget = target; this._hyperdriveRampTime = 0; };

        pm.onCoinFrenzy = (count) => {
            const previousCount = Math.max(0, Math.floor(Number(this._coinFrenzyCount) || 0));
            const nextCount = Math.max(0, Math.floor(Number(count) || 0));
            this._coinFrenzyCount  = nextCount;
            this._coinFrenzyActive = nextCount > 0;

            if (nextCount === 0 && this.coinManager) {
                this.coinManager.despawnFrenzyCoins();
            } else if (nextCount > previousCount && this.coinManager && this.tileManager) {
                // Each newly collected Frenzy adds one more coin to every
                // currently-live platform. An expiring stack must not spawn
                // additional coins merely because another stack remains.
                const addedStacks = nextCount - previousCount;
                for (const tile of this.tileManager.activeTiles)
                    this.coinManager.spawnFrenzyCoinOnTile(tile, addedStacks);
            }
        };
        pm.onPowerupPopup = (name, color) => {
            if (this.effects && this.player)
                this.effects.scorePopup(this.player.getPosition(), name + '!', color, true);
        };
    }

    // ── Player init ──────────────────────────────────────────────────────────
    _initPlayer() {
        const ballAsset      = this.assets?.['ball'] ?? null;
const equippedId = this.saveData?.equipped?.ball_skin || this.saveData?.equippedSkin || 'voidball';
        const equippedSkinDef = typeof SKINS !== 'undefined' ? SKINS.getBallSkin(equippedId) : null;
        const skinModelUrl   = equippedSkinDef?.model ?? null;
        const skinFallbackColor = (equippedSkinDef && equippedId !== 'voidball' && !equippedSkinDef.model)
            ? equippedId : null;

        this.player = new Player(this.app, this.effects, this.audio, ballAsset, skinModelUrl, skinFallbackColor, equippedId);
        this.player.lowDetail = this.lowDetail;
        // Player is constructed before the game applies its detail preset; sync its lights now.
        if (this.player._lightEntity?.light) this.player._lightEntity.light.intensity = this.lowDetail ? 0 : 3;
        if (this.player._lightEntityBack?.light) this.player._lightEntityBack.light.intensity = this.lowDetail ? 0 : 3;

        this.player.onJump  = () => {
            this._runJumps++;
            this._recordReviewAction('jump');
            if (!this.saveData.stats) this.saveData.stats = {};
            this.saveData.stats.totalJumps = (this.saveData.stats.totalJumps || 0) + 1;
        };
        this.player.onBoost = () => {
            this._runBoosts++;
            this._recordReviewAction('boost');
            if (!this.saveData.stats) this.saveData.stats = {};
            this.saveData.stats.totalBoosts = (this.saveData.stats.totalBoosts || 0) + 1;
        };

        this.player.onMobilePause = () => this._pause('manual');
        this.player.mobileControls = (typeof MobileControls !== 'undefined')
            ? new MobileControls(this.player, this.saveData)
            : null;
        this.player.onRescueQTE = (active, remaining) => {
            if (!this.ui) return;
            if (active) this.ui.showBoostRescueQTE?.(remaining, this.saveData?.mobile?.boostMode);
            else this.ui.hideBoostRescueQTE?.();
        };

        Object.defineProperty(this.player, '_coinHeavenLandable', {
            get: () => this._coinHeavenLandable || null,
            configurable: true,
        });

        // Void Wings: consume powerup, play save audio, float player back up
        this.player._voidWingsSave = () => {
            if (!this.powerupManager?.voidWingsArmed) return false;
            this.powerupManager.consumeVoidWings();
            this.audio.playVoidwingsSave();
            this.effects.scorePopup(this.player.getPosition(), '🪽 SAVED!', '#a825f7', true);
            this._coinHeavenTransition({
                toY: VOIDHOP.TILE.Y_POS + 2,
                flashColor: 'rgba(168, 85, 247, 0.92)',
                holdTime: 0.16,
                floatTime: 0.55,
                onComplete: () => {
                    this.player.isFalling = false;
                    this.player.isSlamming = false;
                    this.player.isGrounded = false;
                    this.player.hasDoubleJumped = false;
                    this.player.vy = VOIDHOP.PLAYER.BOUNCE_HEIGHT;
                }
            });
            return true;
        };
    }

    // ── Input listeners ──────────────────────────────────────────────────────
    _registerInputListeners() {
        this._onKeyDown = (e) => {
            if (e.code === 'Escape') {
                e.preventDefault();
                if (this.tutorial?._active) return;
                const infoPanel = document.getElementById('info-menu-overlay');
                if (infoPanel) { infoPanel.remove(); return; }
                if (document.getElementById('options-overlay')) {
                    this._activeOptions?.hide();
                } else {
                    this._paused ? this._resume() : this._pause('manual');
                }
            }
        };
        window.addEventListener('keydown', this._onKeyDown);

        this._onVisibilityChange = () => {
            if (this.tutorial?._active) return;
            if (document.hidden && this.alive && !this._paused) this._pause('background');
        };
        document.addEventListener('visibilitychange', this._onVisibilityChange);

        this._onBlur = () => {
            if (this.tutorial?._active) return;
            if (this.alive && !this._paused) this._pause('background');
        };
        window.addEventListener('blur', this._onBlur);
    }

    // ── Public API ───────────────────────────────────────────────────────────
    spawnInitialTiles() {
        this.tileManager.spawnStartTiles(2);
        if (this._tutorialPending) {
            this.tutorial = new Tutorial(this.app, this.player, this.tileManager, this.saveData, () => {
                this.audio.playGameLeave();
                const live = window._voidhopApp.saveData;
                live.hasSeenTutorial = true;
                SaveData.save(live);

                // Same as above — no run occurred, nothing to sync or reset.
                this.cleanup();
                VoidHopEvents.emit('navigate', 'menu');
            });
            this.tutorial.start();
        }
        setTimeout(() => { this.player?.doInitialBounce(); }, 200);
    }

    _pause(reason = 'manual') {
        if (!this.alive || this._paused) return;
        this._paused = true;
        if (this.effects) this.effects._paused = true;

        if (this.powerupManager?._reelCancelled) this.powerupManager._reelCancelled();
        const reel = document.getElementById('pu-reel-overlay');
        if (reel) reel.style.visibility = 'hidden';

        // A pause cue is fine for an intentional pause, but never start a new
        // sound because the user switched tabs, minimized, or backgrounded the app.
        this.audio.pauseAll();
        this.audio.playPauseMusic();
        if (reason === 'manual' && !document.hidden) this.audio.playGameLeave();

        document.body.style.animationPlayState = 'paused';
        document.querySelectorAll('.score-popup, .screen-flash-overlay').forEach(el => {
            el.style.animationPlayState = 'paused';
        });

        const openOptions = () => {
            PauseMenu.hide();
            const opts = new Options(window._voidhopApp.saveData ?? this.saveData, () => {
                this._activeOptions = null;
                showPauseMenu();
            }, this.audio, 'game');
            this._activeOptions = opts;
            opts.show();
        };

        const showPauseMenu = () => {
            PauseMenu.show(
                () => this._resume(),
                () => { this.audio.playGameLeave(); this.cleanup(); VoidHopEvents.emit('navigate', 'menu'); },
                openOptions,
                () => showInfoPanel(),
                this.saveData,
                (() => {
                    const getLive = () => ({ score: this.score || 0, powerups: this._runPowerups || 0, coins: this.coins || 0, tiles: this.tilesLanded || 0, difficulty: this.saveData.difficulty || 'medium', speed: (this.speed - VOIDHOP.SPEED.BASE + 1) || 0 });
                    return { ...getLive(), _getLive: getLive };
                })()
            );
        };
        showPauseMenu();
    }

    _resume() {
        if (!this._paused) return;
        this._paused = false;
        this._justResumed = true;
        if (this.effects) this.effects._paused = false;

        const reel = document.getElementById('pu-reel-overlay');
        if (reel) reel.remove();

        if (this.tileManager) {
            // Pausing freezes simulation time. Preserve fractional spawn
            // distance and queued sequence entries so resume cannot shift or
            // bunch the deterministic tile stream.
            this.tileManager._resyncSpawnQueueAfterPause();
        }

        if (this.powerupManager?._pendingPowerup) {
            const { id, def, tile, collectedAt } = this.powerupManager._pendingPowerup;
            const reviewMeta = { tile, collectedAt };
            const elapsed = this.powerupManager._reelElapsedOnPause || 0;
            if (elapsed < 3800) {
                this.powerupManager._showPowerupReel(id, () => {
                    this.powerupManager._pendingPowerup = null;
                    this.powerupManager._activate(id, def, reviewMeta);
                }, elapsed, true);
            } else {
                this.powerupManager._pendingPowerup = null;
                this.powerupManager._activate(id, def, reviewMeta);
            }
        }

        PauseMenu.hide();
        document.body.style.animationPlayState = '';
        document.querySelectorAll('.score-popup, .screen-flash-overlay').forEach(el => {
            el.style.animationPlayState = '';
        });
        this.audio._stop('pause');
        this.audio.resumeAll();
    }

    cleanup() {
        this.alive   = false;
        this._paused = false;
        if (this._reviewKeyDown) window.removeEventListener('keydown', this._reviewKeyDown, true);
        if (this._reviewKeyUp) window.removeEventListener('keyup', this._reviewKeyUp, true);
        this._reviewEvidence = null;

        if (this.tutorial) { this.tutorial.cleanup(); this.tutorial = null; }
        if (this._skyboxUpdateFn) { this.app.off('update', this._skyboxUpdateFn); this._skyboxUpdateFn = null; }
        this.app.off('update', this._updateBound);
        if (this._coinHeavenTick) { this.app.off('update', this._coinHeavenTick); this._coinHeavenTick = null; }
        if (this._activeTransitionTick) { this.app.off('update', this._activeTransitionTick); this._activeTransitionTick = null; }

        if (this._onKeyDown)          window.removeEventListener('keydown', this._onKeyDown);
        if (this._onVisibilityChange) document.removeEventListener('visibilitychange', this._onVisibilityChange);
        if (this._onBlur)             window.removeEventListener('blur', this._onBlur);

        document.getElementById('pause-menu')?.remove();

        if (this.tileManager)    this.tileManager.reset();
        if (this.powerupManager) { this.powerupManager.cleanup(); this.powerupManager = null; }
        if (this.coinManager)    this.coinManager.reset();
        if (this.effects)        this.effects.cleanupAll();
        if (this.player)         this.player.cleanup();

        this._entities = [];
        this._lights   = [];
        this._stars    = [];

        this._endCoinHeaven(null);
        this.ui.removeHUD();
        this.ui.hideLoseScreen();

        this.tileManager?.pool.forEach(t => { try { t.entity.destroy(); } catch(e){} });
        if (this.tileManager) this.tileManager.pool = [];

        this.coinManager?.pool.forEach(c => { try { c.entity.destroy(); } catch(e){} });
        if (this.coinManager) this.coinManager.pool = [];

        this.effects?._pool.forEach(p => { try { p.entity.destroy(); } catch(e){} });
        if (this.effects) this.effects._pool = [];

        this.tileManager = null;
        this.coinManager = null;
        this.effects     = null;
        this.player      = null;
        this._camera     = null;
        if (this._cameraFrame) { this._cameraFrame.destroy(); this._cameraFrame = null; }
    }
}

// Mix in logic from split files
Object.assign(Game.prototype, GameSceneMixin);
Object.assign(Game.prototype, GameLoopMixin);
Object.assign(Game.prototype, CoinHeavenMixin);