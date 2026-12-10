// ── Tile ─────────────────────────────────────────────────────────────────────
// A single pooled tile object. Holds all per-tile state; no rendering logic.

class Tile {
    constructor(entity, bodyRef, ringRef) {
        this.entity    = entity;
        this._bodyRef  = bodyRef;
        this._ringRef  = ringRef;
        this._glbRef   = null;

        // Pool state
        this.active    = false;
        this.lane      = 1;
        this.seqPos = -1;
        this.glowTimer = 0;

        // Coin/powerup flags — set per-spawn, default to nothing
        this.hasCoin   = false;
        this.coinCount = 0;
        this.isPowerup = false;
        this.powerupId = null;
        this.collected = false;

        // Animation state
        this._riseOriginY    = 0;
        this._riseTargetY    = 0;
        this._riseTimer      = undefined;
        this._riseDuration   = 0.35;
        this._bounceTimer    = undefined;
        this._bounceOriginY  = undefined;
        this._bounceTargetY  = undefined;
        this._bounceDuration = undefined;
        this._bounceDepth    = undefined;
        this._recoverTimer   = undefined;
        this._recoverFromY   = undefined;
        this._recoverDuration = 0.35;
        this._didLandBounce  = false;
    }

    activate(lane, z, yPos, laneX, seqPos) {
        this.active  = true;
        this.lane    = lane;
        this.seqPos  = seqPos;
        this.glowTimer  = 0;

        // Reset flags — caller sets these after if needed
        this.hasCoin   = false;
        this.coinCount = 0;
        this.isPowerup = false;
        this.powerupId = null;
        this.collected = false;

        // Rise animation
        this._riseOriginY    = yPos - 4;
        this._riseTargetY    = yPos;
        this._riseTimer      = 0;
        this._riseDuration   = 0.35;
        this._bounceTimer    = undefined;
        this._bounceOriginY  = undefined;
        this._bounceTargetY  = undefined;
        this._bounceDuration = undefined;
        this._bounceDepth    = undefined;
        this._recoverTimer   = undefined;
        this._recoverFromY   = undefined;
        this._recoverDuration = 0.35;
        this._didLandBounce  = false;

        this.entity.enabled = true;
        if (this._glbRef)  this._glbRef.enabled  = true;
        if (this._ringRef) this._ringRef.enabled  = true;

        this.entity.setPosition(laneX, this._riseOriginY, z);
    }

    deactivate() {
        this.active    = false;
        this.hasCoin   = false;
        this.coinCount = 0;
        this.isPowerup = false;
        this.powerupId = null;
        this.collected = false;

        this._riseTimer      = undefined;
        this._bounceTimer    = undefined;
        this._recoverTimer   = undefined;
        this._didLandBounce  = false;

        this.entity.enabled = false;
        if (this._glbRef)  this._glbRef.enabled  = false;
        if (this._ringRef) this._ringRef.enabled  = false;
    }
}