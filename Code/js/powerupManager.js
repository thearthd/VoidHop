// ── PowerupManager ───────────────────────────────────────────────────────────
// Handles powerup definitions, spawn timing, collection, active-effect
// tracking/update, and delegates visuals to PowerupTilePool and PowerupHUD.
//
// Dependencies (must be loaded first):
//   powerupHUD.js      → PowerupHUD
//   powerupTilePool.js → PowerupTilePool

class PowerupManager {
    static DEFINITIONS = {
        void_wings: {
            name: 'Void Wings', color: '#a855f7', duration: 20, emoji: '🪽',
            weight: 10, icon: ASSET_URLS.icon_void_wings,
        },
        lunar_drift: {
            name: 'Lunar Drift', color: '#38bdf8', duration: 8, emoji: '🌙',
            weight: 13, icon: ASSET_URLS.icon_lunar_drift,
        },
        coin_heaven: {
            name: 'Stardust Ascent', color: '#fbbf24', duration: 0, emoji: '⭐',
            weight: 5, icon: ASSET_URLS.icon_coin_heaven,
        },
        rift_step: {
            name: 'Rift Step', color: '#34d399', duration: 15, emoji: '👣',
            weight: 13, icon: ASSET_URLS.icon_rift_step,
        },
        hyperdrive: {
            name: 'Hyperdrive', color: '#f43f5e', duration: 7, emoji: '⚡',
            weight: 11, icon: ASSET_URLS.icon_hyperdrive,
        },
        big_tiles: {
            name: 'Giant Tiles', color: '#fb923c', duration: 15, emoji: '🟧',
            weight: 13, icon: ASSET_URLS.icon_big_tiles,
        },
        coin_frenzy: {
            name: 'Coin Frenzy', color: '#facc15', duration: 10, emoji: '🪙',
            weight: 10, icon: ASSET_URLS.icon_coin_frenzy,
        },
        score_surge: {
            name: 'Score Surge', color: '#c084fc', duration: 20, emoji: '✖️',
            weight: 15, icon: ASSET_URLS.icon_score_surge,
        },
    };

    static KEYS = Object.keys(PowerupManager.DEFINITIONS);

    constructor(app, effects, audio, lowDetail, saveData, random = Math.random) {
        this._random = typeof random === 'function' ? random : Math.random;
        this.app       = app;
        this.effects   = effects;
        this.audio     = audio;
        this.lowDetail = lowDetail;
        this.saveData  = saveData || {};
        this.graphics  = null; // assigned by Game after construction

        this.active = [];

        this._tilesSinceLastPowerup = 0;
        this._nextPowerupIn = this._rollNextInterval();
        this._lastRolledPowerup = null; // avoid granting the same power-up twice in a row

        // Callbacks set by Game
        this.onSpeedMult   = null;
        this.onGravityMult = null;
        this.onVoidWings   = null;
        this.onDoubleJump  = null;
        this.onCoinHeaven  = null;
        // (onPowerupPopup, onPowerupCollected, onHyperdriveRamp, onLunarDriftActivate,
        //  onHyperdriveActivate, onBigTiles, onCoinFrenzy, onScoreSurge, onHyperdriveCoin
        //  are also read via optional-chaining below and set externally by Game, same as before)

        this._tilePool = new PowerupTilePool(app, this);
        this._hud      = new PowerupHUD(this.saveData);
    }

    // ─── Tile injection ────────────────────────────────────────────────────────

    _rollNextInterval() {
        return 20 + Math.floor(this._random() * 11); // 20–30
    }

    checkPowerupSpawn(tileIndex) {
        this._tilesSinceLastPowerup++;
        if (this._tilesSinceLastPowerup >= this._nextPowerupIn) {
            this._tilesSinceLastPowerup = 0;
            this._nextPowerupIn = this._rollNextInterval();
            return this._rollPowerupType();
        }
        return null;
    }

    _rollPowerupType() {
        const defs = PowerupManager.DEFINITIONS;
        let keys = PowerupManager.KEYS.filter(k => {
            if (k === 'void_wings' && (this._voidWingsCharges || 0) >= 3) return false;
            return true;
        });
        // Do not hand out the same power-up on back-to-back pickups. The filter
        // is skipped if it would leave no options at all.
        if (keys.length > 1 && this._lastRolledPowerup) {
            const withoutLast = keys.filter(k => k !== this._lastRolledPowerup);
            if (withoutLast.length) keys = withoutLast;
        }
        let total = keys.reduce((s, k) => s + defs[k].weight, 0);
        let r = this._random() * total;
        let chosen = keys[0];
        for (const k of keys) {
            r -= defs[k].weight;
            if (r <= 0) { chosen = k; break; }
        }
        this._lastRolledPowerup = chosen;
        return chosen;
    }

    // ─── Visual delegation ──────────────────────────────────────────────────────

    attachPowerupBox(tileEntity) { this._tilePool.attachPowerupBox(tileEntity); }
    setPlatformAsset(asset)      { this._tilePool.setPlatformAsset(asset); }
    setPowerupBoxAsset(asset)    { this._tilePool.setPowerupBoxAsset(asset); }
    refreshModelVisuals()        { this._tilePool.refreshModelVisuals(); }

    // The reel lives on PowerupHUD; expose the small pause/resume surface the
    // game used to expect from this manager so pausing genuinely freezes it.
    get _reelCancelled() { return this._hud?._reelCancelled || null; }
    get _reelElapsedOnPause() { return this._hud?._reelElapsedOnPause || 0; }

    _showPowerupReel(id, onDone, startElapsedMs = 0, isResume = false) {
        this._hud.showReel(
            this.audio, id, onDone, startElapsedMs, isResume,
            (name, color) => { if (this.onPowerupPopup) this.onPowerupPopup(name, color); }
        );
    }

    // ─── Collection ─────────────────────────────────────────────────────────────

    _collect(p, pos) {
        if (p.collected) return;
        p.collected = true;

        if (this._game?._runLog) {
            this._game._runLog.powerups.push({ tile: p.seqPos, id: p.powerupId, t: Math.round((this._game.elapsed || 0) * 1000), at: Date.now() });
            this._game._recordReviewAction?.('powerup_collect', {
                tile: Number.isInteger(p.seqPos) ? p.seqPos : -1,
                lane: Number.isInteger(p.lane) ? p.lane : -1,
                id: p.powerupId,
            });
        }

        const def = PowerupManager.DEFINITIONS[p.powerupId];

        if (this.saveData) {
            if (!this.saveData.stats) this.saveData.stats = {};
            this.saveData.stats.totalPowerups = (this.saveData.stats.totalPowerups || 0) + 1;
        }
        if (this.onPowerupCollected) this.onPowerupCollected();

        this._tilePool._hidePowerupBox(p);
        this.audio.playPowerupCollect();

        const id = p.powerupId;

        const reviewMeta = {
            tile: Number.isInteger(p.seqPos) ? p.seqPos : -1,
            collectedAt: Date.now(),
        };
        this._pendingPowerup = { id, def, ...reviewMeta };
        this._showPowerupReel(
            id,
            () => { this._pendingPowerup = null; this._activate(id, def, reviewMeta); },
            0, false
        );
    }

    // ─── Activation ─────────────────────────────────────────────────────────────

    _activate(id, def, reviewMeta = null) {
        this._game?._recordReviewAction?.('powerup_activate', {
            id,
            tile: Number.isInteger(reviewMeta?.tile) ? reviewMeta.tile : -1,
            duration: Number.isFinite(def?.duration) ? def.duration : 0,
            collectedAt: Number.isSafeInteger(reviewMeta?.collectedAt) ? reviewMeta.collectedAt : undefined,
        });
        if (id === 'void_wings') {
            this._activateVoidWings(def);
            this._renderHUD();
            return;
        }

        this.active.push({ id, timeLeft: def.duration, duration: def.duration });
        const count = this.active.filter(a => a.id === id).length;

switch (id) {
    case 'lunar_drift':
        if (this.onGravityMult) this.onGravityMult(0.35);
        this.audio.startAmbience('lunar_drift_ambience', () => this.active.some(a => a.id === 'lunar_drift'));
        if (this.onLunarDriftActivate) this.onLunarDriftActivate();
        break;
    case 'rift_step':
        if (this.onDoubleJump) this.onDoubleJump(true);
        break;
    case 'hyperdrive':
        if (this.onHyperdriveRamp) this.onHyperdriveRamp(1.0 + 0.35 * count);
        this.audio.startAmbience('hyperdrive_ambience', () => this.active.some(a => a.id === 'hyperdrive'));
        if (this.onHyperdriveActivate) this.onHyperdriveActivate();
        break;
    case 'coin_heaven':
        if (this.onCoinHeaven) this.onCoinHeaven();
        this.audio.playCoinHeavenEnter();
        break;
    case 'big_tiles':
        if (this.onBigTiles) this.onBigTiles(count);
        this.audio.playGiantTilesGrowth();
        break;
    case 'coin_frenzy':
        if (this.onCoinFrenzy) this.onCoinFrenzy(count);
        this.audio.playCoinFrenzySpawn();
        break;
    case 'score_surge':
        if (this.onScoreSurge) this.onScoreSurge(count);
        break;
}

        this._renderHUD();
    }

    _activateVoidWings(def) {
        this._voidWingsCharges = Math.min((this._voidWingsCharges || 0) + 1, 3);
        this._voidWingsArmed = true;

        this.active.push({ id: 'void_wings', timeLeft: def.duration, duration: def.duration, charges: 1 });

        if (this.onVoidWings) this.onVoidWings(true);
    }

_deactivate(entry) {
    const id = entry.id;
    const remaining = this.active.filter(a => a.id === id).length - 1;
    this._game?._recordReviewAction?.('powerup_end', {
        id,
        duration: Number.isFinite(entry.duration) ? entry.duration : 0,
        remainingInstances: Math.max(0, remaining),
        reason: 'duration_elapsed',
    });

    if (id !== 'void_wings' && id !== 'coin_heaven' && remaining <= 0) {
        this.audio.playPowerupEnded();
    }

    switch (id) {
        case 'void_wings':
            this._voidWingsCharges = Math.max(0, (this._voidWingsCharges || 0) - 1);
            if (this._voidWingsCharges <= 0) {
                this._voidWingsArmed = false;
                if (this.onVoidWings) this.onVoidWings(false);
            }
            break;
        case 'lunar_drift':
            if (remaining <= 0 && this.onGravityMult) this.onGravityMult(1.0);
            if (remaining <= 0) {
                this.audio.stopAmbience('lunar_drift_ambience');
                if (this.onLunarDriftEnd) this.onLunarDriftEnd();
            }
            break;
        case 'rift_step':
            if (remaining <= 0 && this.onDoubleJump) this.onDoubleJump(false);
            break;
        case 'hyperdrive':
            if (this.onHyperdriveRamp) this.onHyperdriveRamp(remaining > 0 ? 1.0 + 0.35 * remaining : 1.0);
            if (remaining <= 0) {
                this.audio.stopAmbience('hyperdrive_ambience');
                if (this.onHyperdriveEnd) this.onHyperdriveEnd();
            }
            break;
        case 'big_tiles':
            if (this.onBigTiles) this.onBigTiles(remaining);
            break;
        case 'coin_frenzy':
            if (this.onCoinFrenzy) this.onCoinFrenzy(remaining);
            break;
        case 'score_surge':
            if (this.onScoreSurge) this.onScoreSurge(remaining);
            break;
    }
}
    
    consumeVoidWings() {
        const chargesBefore = Math.max(0, this._voidWingsCharges || 0);
        this._game?._recordReviewAction?.('powerup_consume', { id: 'void_wings', chargesBefore, chargesAfter: Math.max(0, chargesBefore - 1) });
        this._voidWingsCharges = Math.max(0, (this._voidWingsCharges || 0) - 1);

        const entries = this.active
            .map((e, i) => ({ e, i }))
            .filter(({ e }) => e.id === 'void_wings')
            .sort((a, b) => a.e.timeLeft - b.e.timeLeft);

        if (entries.length) {
            this.active.splice(entries[0].i, 1);
        }

        if (this._voidWingsCharges <= 0) {
            this._voidWingsArmed = false;
            this.active = this.active.filter(a => a.id !== 'void_wings');
        }

        this._renderHUD();
    }

    get voidWingsArmed() { return (this._voidWingsCharges || 0) > 0; }

    // ─── Update ───────────────────────────────────────────────────────────────

    update(dt, speed) {
        let changed = false;
        for (let i = this.active.length - 1; i >= 0; i--) {
            const a = this.active[i];
            if (a.timeLeft === Infinity) continue;
            a.timeLeft -= dt;
            if (a.timeLeft <= 0) {
                this._deactivate(a);
                this.active.splice(i, 1);
                changed = true;
            }
        }
        if (changed) this._renderHUD();

        const hyperCount = this.active.filter(a => a.id === 'hyperdrive').length;
        if (hyperCount > 0) {
            const hyperInterval = 0.5 / Math.pow(2, hyperCount - 1);
            this._hyperCoinTimer = (this._hyperCoinTimer || 0) + Math.max(0, Number(dt) || 0);
            // Catch up on long frames instead of silently dropping coin ticks.
            // The interval remains 0.5 / 2^(active Hyperdrives - 1).
            let emitted = 0;
            while (this._hyperCoinTimer + 1e-9 >= hyperInterval && emitted < 128) {
                this._hyperCoinTimer -= hyperInterval;
                if (this.onHyperdriveCoin) this.onHyperdriveCoin();
                emitted++;
            }
            if (emitted >= 128) this._hyperCoinTimer %= hyperInterval;
        } else {
            this._hyperCoinTimer = 0;
        }

        this._hud.updateTimers(this.active);
    }

    _hyperdriveActive() { return this.active.some(a => a.id === 'hyperdrive'); }

    _renderHUD() { this._hud.render(this.active); }

    // ─── Reset ────────────────────────────────────────────────────────────────

    reset() {
        for (let i = this._tilePool._activePowerupTiles.length - 1; i >= 0; i--) {
            this._tilePool.recycle(this._tilePool._activePowerupTiles[i]);
        }
        this._tilePool._activePowerupTiles = [];

        this.active = [];
        this._voidWingsArmed = false;
        this._voidWingsCharges = 0;
        this._tilesSinceLastPowerup = 0;
        this._nextPowerupIn = this._rollNextInterval();
        this._renderHUD();
    }

    cleanup() {
        this._hud.cleanup();
        this.reset();
        this._tilePool.destroy();
    }
}