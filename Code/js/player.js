// Player - Ball controller with arc-based bounce physics
class Player {
constructor(app, effects, audio, ballAsset, skinModelUrl, skinFallbackColor, skinId) {
        this.app = app;
        this.effects = effects;
        this.audio = audio;
        this.lowDetail = false;
        this._skinFallbackColor = skinFallbackColor || null;
        this._skinId = skinId || 'default';
        this._ballAsset = ballAsset || null;
        this._skinBuildToken = 0;

        // State
        this.lane = 2;
        this.targetLane = 2;
        this.currentX = VOIDHOP.LANES[2];

        this.y = VOIDHOP.PLAYER.START_Y;
        this.vy = 0;
        this.z = VOIDHOP.PLAYER.START_Z;

        this.alive = true;
        this.hasDoubleJumped = false;
        this.isSlamming = false;
        this.isGrounded = false;
        this.isFalling = false;   // missed tile, falling to death

        this.boostCooldown = 0;

        // Input
        this._keys = {};
        this._prevKeys = {};
        this._mobileActions = new Set();
        this._rescueQTEActive = false;
        this._rescueQTERemaining = 0;
        this._rescueQTEUsedThisFall = false;
        this.onRescueQTE = null;

        // Visual
        this.scaleY = 1;
        this.scaleXZ = 1;
        this._rotAngle = 0;

        // Trail
        this._trailPoints = [];
        this._trailTimer = 0;
        this._trailEntities = [];

        // Callbacks
        this.onLanded = null;   // (tile) => void
        this.onDied = null;     // () => void

        this.entity = null;
        this._buildEntity(ballAsset, skinModelUrl);
       // this._buildTrail();
        this._bindInput();
        
        this._frozen = false;
    }

_buildEntity(ballAsset, skinModelUrl) {
    const buildToken = ++this._skinBuildToken;
    this.entity = new pc.Entity('player');
    const playerEntity = this.entity;
    this.app.root.addChild(this.entity);

    const skinDef = (typeof SKINS !== 'undefined') ? SKINS.getBallSkin(this._skinId) : null;
    const ringModelUrl = skinDef ? skinDef.ringModel : null;

    if (skinModelUrl) {
        this._addFallbackSphere();
        const attach = (skinAsset) => {
            if (!skinAsset?.resource || !this.entity || this.entity !== playerEntity || buildToken !== this._skinBuildToken) return;
            try {
                if (playerEntity.render) playerEntity.removeComponent('render');
                const model = skinAsset.resource.instantiateRenderEntity();
                model.setLocalScale(0.55, 0.55, 0.55);
                playerEntity.addChild(model);
                this._modelEntity = model;
                if (ringModelUrl) this._attachRing(ringModelUrl);
            } catch (e) {
                console.warn('Skin GLB failed to instantiate, using fallback:', e);
                if (!playerEntity.render) this._addFallbackSphere();
            }
        };

        const cachedSkinAsset = VoidHopResourceCache.getPcAsset(this.app, 'container', skinModelUrl);
        if (cachedSkinAsset?.resource) {
            attach(cachedSkinAsset); // already preloaded: attach synchronously, no fallback flash
        } else {
            VoidHopResourceCache.loadPcAsset(this.app, 'container', skinModelUrl)
                .then(attach)
                .catch(err => console.warn('[Player] Ball skin could not be loaded:', err));
        }
    } else if (this._skinFallbackColor) {
        this._addFallbackSphere();
    } else if (ballAsset && ballAsset.resource) {
        try {
            const model = ballAsset.resource.instantiateRenderEntity();
            model.setLocalScale(0.55, 0.55, 0.55);
            this.entity.addChild(model);
            this._modelEntity = model;
        } catch(e) {
            console.warn('Ball GLB failed to instantiate, using fallback:', e);
            this._addFallbackSphere();
        }
    } else {
        this._addFallbackSphere();
    }

    this.entity.setPosition(this.currentX, this.y, this.z);

    const pl = new pc.Entity('pl');
    pl.addComponent('light', {
        type: 'point',
        color: new pc.Color(1, 1, 1.0),
        intensity: this.lowDetail ? 0 : 3,
        range: 4,
        castShadows: false,
    });
    this.app.root.addChild(pl);
    this._lightEntity = pl;

    const plBack = new pc.Entity('pl_back');
    plBack.addComponent('light', {
        type: 'point',
        color: new pc.Color(1, 1, 1.0),
        intensity: this.lowDetail ? 0 : 3,
        range: 4,
        castShadows: false,
    });
    this.app.root.addChild(plBack);
    this._lightEntityBack = plBack;
}

/** Apply an equipped ball skin immediately without restarting the run. */
setSkin(skinId) {
    const requestedId = String(skinId || 'voidball');
    const id = (typeof SKINS !== 'undefined' && SKINS.normalizeId) ? SKINS.normalizeId(requestedId) : requestedId;
    const skinDef = (typeof SKINS !== 'undefined') ? SKINS.getBallSkin(id) : null;
    if (!skinDef) return false;

    this._skinId = id;
    this._skinFallbackColor = (id !== 'voidball' && !skinDef.model) ? id : null;

    // Invalidate callbacks from any model load that belonged to the old skin.
    this._skinBuildToken++;
    if (this._ringEntity) { try { this._ringEntity.destroy(); } catch (e) {} this._ringEntity = null; }
    if (this._modelEntity) { try { this._modelEntity.destroy(); } catch (e) {} this._modelEntity = null; }
    if (this._lightEntity) { try { this._lightEntity.destroy(); } catch (e) {} this._lightEntity = null; }
    if (this._lightEntityBack) { try { this._lightEntityBack.destroy(); } catch (e) {} this._lightEntityBack = null; }
    if (this.entity) { try { this.entity.destroy(); } catch (e) {} this.entity = null; }

    this._buildEntity(this._ballAsset, skinDef.model || null);
    if (this.lowDetail) {
        if (this._lightEntity && this._lightEntity.light) this._lightEntity.light.intensity = 0;
        if (this._lightEntityBack && this._lightEntityBack.light) this._lightEntityBack.light.intensity = 0;
    }
    return true;
}

_attachRing(ringModelUrl) {
    const buildToken = this._skinBuildToken;
    const playerEntity = this.entity;
    VoidHopResourceCache.loadPcAsset(this.app, 'container', ringModelUrl).then(ringAsset => {
        if (!ringAsset?.resource || !this.entity || this.entity !== playerEntity || buildToken !== this._skinBuildToken) return;
        try {
            const ring = ringAsset.resource.instantiateRenderEntity();
            ring.setLocalScale(0.55, 0.55, 0.55);
            ring.setLocalPosition(0, 0, 0);
            this.app.root.addChild(ring); // sibling so it doesn't inherit ball rotation
            this._ringEntity = ring;
            this._ringAngle = 0;
            this._ringTiltY = (Math.random() * 40) - 20;
        } catch (e) {
            console.warn('Ring GLB failed to instantiate:', e);
        }
    }).catch(err => console.warn('[Player] Ball ring could not be loaded:', err));
}

    _addFallbackSphere() {
        this.entity.addComponent('render', { type: 'sphere', castShadows: false, receiveShadows: false });
        const skinColors = {
            default: [new pc.Color(0.7, 0.1, 1.0), new pc.Color(0.3, 0.0, 0.7)],
            beachball:    [new pc.Color(0.0, 1.0, 0.8), new pc.Color(0.0, 0.5, 0.8)],
            galaxy:  [new pc.Color(0.8, 0.8, 1.0), new pc.Color(0.1, 0.0, 0.4)],
            phantom: [new pc.Color(0.5, 0.5, 0.6), new pc.Color(0.1, 0.1, 0.15)],
            inferno: [new pc.Color(1.0, 0.5, 0.0), new pc.Color(0.8, 0.1, 0.0)],
            crystal: [new pc.Color(0.6, 0.9, 1.0), new pc.Color(0.0, 0.5, 0.8)],
            quantum_sphere: [new pc.Color(0.25, 0.55, 1.0), new pc.Color(0.08, 0.18, 0.75)],
        };
        const c = skinColors[this._skinFallbackColor] || skinColors.default;
        const mat = new pc.StandardMaterial();
        mat.diffuse = c[0];
        mat.emissive = c[1];
        mat.emissiveIntensity = 0.9;
        mat.metalness = 0.7; mat.gloss = 0.9;
        mat.useMetalness = true; mat.update();
        this.entity.render.meshInstances[0].material = mat;
    }

    _buildTrail() {
        for (let i = 0; i < 12; i++) {
            const e = new pc.Entity('trail_' + i);
            e.addComponent('render', { type: 'sphere', castShadows: false, receiveShadows: false });
            const mat = new pc.StandardMaterial();
            mat.emissive = new pc.Color(0.4, 0.0, 0.8);
            mat.emissiveIntensity = 1.5;
            mat.blendType = pc.BLEND_ADDITIVE;
            mat.depthWrite = false; mat.useLighting = false; mat.update();
            e.render.meshInstances[0].material = mat;
            const s = 0.06 * (1 - i / 12);
            e.setLocalScale(s, s, s);
            e.enabled = false;
            this.app.root.addChild(e);
            this._trailEntities.push({ entity: e, mat });
        }
    }

    _bindInput() {
        this._onKeyDown = (e) => { this._keys[e.code] = true; };
        this._onKeyUp = (e) => { this._keys[e.code] = false; };
        window.addEventListener('keydown', this._onKeyDown);
        window.addEventListener('keyup', this._onKeyUp);
    }

    unbindInput() {
        window.removeEventListener('keydown', this._onKeyDown);
        window.removeEventListener('keyup', this._onKeyUp);
    }

    _pressed(code) {
        return this._keys[code] && !this._prevKeys[code];
    }

queueMobileAction(action) {
    if (['left', 'right', 'jump', 'boost', 'slam'].includes(action)) this._mobileActions.add(action);
}

_consumeMobileAction(action) {
    if (!this._mobileActions?.has(action)) return false;
    this._mobileActions.delete(action);
    return true;
}

processInput(dt) {
    if (!this.alive || this._inputLocked) return;
    const ctrl = window._voidhopControls || {};
    const left = this._pressed(ctrl.left || 'ArrowLeft') || this._pressed('KeyA') || this._consumeMobileAction('left');
    const right = this._pressed(ctrl.right || 'ArrowRight') || this._pressed('KeyD') || this._consumeMobileAction('right');
    const jump = this._pressed(ctrl.jump || 'Space') || this._consumeMobileAction('jump');
    const boost = this._pressed(ctrl.boost || 'ShiftLeft') || this._pressed('ShiftRight') || this._consumeMobileAction('boost');
    const slam = this._pressed(ctrl.slam || 'KeyS') || this._consumeMobileAction('slam');

    // During the emergency window, only BOOST is accepted. All normal movement
    // inputs remain suppressed until the rescue succeeds or the timer expires.
    if (this._rescueQTEActive) {
        if (boost) this._rescueFromDeathQTE();
        Object.assign(this._prevKeys, this._keys);
        this._mobileActions.clear();
        return;
    }

    if (left) {
        this.targetLane = Math.max(0, this.targetLane - 1);
        this.audio.playMove();
    }
    if (right) {
        this.targetLane = Math.min(VOIDHOP.LANE_COUNT - 1, this.targetLane + 1);
        this.audio.playMove();
    }

    if (jump && !this.isGrounded && !this.isFalling) {
        // Wait for a slam landing check before applying a jump, otherwise the
        // vertical velocity can mask a valid platform collision.
        if (this.isSlamming) {
            this._queuedJumpAfterSlam = true;
        } else if (!this.hasDoubleJumped) {
            this._doDoubleJump();
            this._jumpsUsed = (this._jumpsUsed || 0) + 1;
        } else if (this._powerupDoubleJump && !this._powerupDoubleJumpUsed) {
            this._powerupDoubleJumpUsed = true;
            this._doDoubleJump();
            this._jumpsUsed = (this._jumpsUsed || 0) + 1;
            this.audio.playRiftStepJump();
        }
    }
    if (boost && this.boostCooldown <= 0 && !this.isGrounded) {
        this._doBoost();
        this._boostsUsed = (this._boostsUsed || 0) + 1;
    }
    if (slam && !this.isGrounded && !this.isSlamming) this._doSlam();

    Object.assign(this._prevKeys, this._keys);
    this._mobileActions.clear();
}

_rescueFromDeathQTE() {
    if (!this._rescueQTEActive || !this.alive || this.boostCooldown > 0) return false;
    this._rescueQTEActive = false;
    this._rescueQTERemaining = 0;
    this._rescueQTEUsedThisFall = true;
    this.isFalling = false;
    this.isSlamming = false;
    this.isGrounded = false;
    this.y = Math.max(this.y, VOIDHOP.PLAYER.FALL_DEATH_Y + 3.5);
    this.vy = 0;
    this.onRescueQTE?.(false, 0);
    this._doBoost();
    this._boostsUsed = (this._boostsUsed || 0) + 1;
    return true;
}

_doDoubleJump() {
    this.hasDoubleJumped = true;
    this.isSlamming = false;
    this.vy = 10.5;
    this.audio.playDoubleJump();
    this.effects.doubleJump(this.entity.getPosition());
    if (this.onJump) this.onJump();
}

_doBoost() {
    this.boostCooldown = VOIDHOP.PLAYER.BOOST_COOLDOWN;
    this.isSlamming = false;
    this.isFalling = false;
    this.vy = 12;
    this.hasDoubleJumped = false;
    this.audio.playBoost();
    this.effects.boost(this.entity.getPosition());
    if (this.onBoost) this.onBoost();
}

_doSlam() {
        this.isSlamming = true;
        this.vy = -20;
        this.audio.playSlamStart();
    }
    
_isVoidball() {
    return this._skinId === 'default';
}

    doInitialBounce() {
        this.isGrounded = false;
        this.vy = 9.5;
    }

    // Main update - called each frame
    // Returns: tile entity if just landed, null otherwise
update(dt, tileManager, realDt = dt) {
    if (!this.alive) return null;

    dt = Math.min(dt, 0.05);
    realDt = Math.max(0, Math.min(Number(realDt) || dt, 0.1));

    if (this._rescueQTEActive) {
        const nowMs = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
        this._rescueQTERemaining = Math.max(0, (this._rescueQTEDeadline - nowMs) / 1000);
        this.onRescueQTE?.(true, this._rescueQTERemaining);
        if (this._rescueQTERemaining <= 0.001) {
            this._rescueQTEActive = false;
            this.onRescueQTE?.(false, 0);
            this._die(true);
        }
        return null;
    }

if (this._frozen) {
    if (this.entity) {
        this.entity.setPosition(this.currentX, this.y, this.z);
        
        this._rotAngle += 120 * dt;
        this.entity.setEulerAngles(this._rotAngle * 0.8, this._rotAngle, this._rotAngle * 0.4);
        this.entity.setLocalScale(1, 1, 1);

        if (this._ringEntity) {
            const p = this.entity.getPosition();
            this._ringEntity.setPosition(p.x, p.y, p.z);
            this._ringAngle = (this._ringAngle || 0) + 180 * dt;
            this._ringSway = (this._ringSway || 0) + dt;
            this._ringEntity.setEulerAngles(0, this._ringAngle, Math.sin(this._ringSway * 2) * 20);
        }
    }
    this._updateTrail(dt);
    return null;
}

if (this.boostCooldown > 0) {
    this.boostCooldown -= dt;
    if (this.boostCooldown <= 0) this.audio.playBoostReady();
}

        // Smooth X lane movement
        const targetX = VOIDHOP.LANES[this.targetLane];
        this.currentX += (targetX - this.currentX) * Math.min(1, dt * 8);
        this.lane = this.targetLane;

// WITH THIS:
        // Gravity
        const gravMult = this._gravityMult || 1.0;
        const gravity = this.isSlamming ? 55 : 22 * gravMult;
        this.vy -= gravity * dt;

        let landedTile = null;

        // Sub-step Y movement to prevent tunneling through thin tiles at high slam speed
        if (this.vy < 0 && !this.isFalling) {
            const STEP = 0.6; // smaller than landing window (0.8 units)
            let remaining = Math.abs(this.vy * dt);
            while (remaining > 0 && !landedTile) {
                const step = Math.min(remaining, STEP);
                this.y -= step;
                remaining -= step;

                // Landing check per sub-step
                let tile = tileManager ? tileManager.findTileForPlayer(this.currentX, this.z) : null;

                // Also check coin heaven platform if active
                if (!tile && this._coinHeavenLandable && this._coinHeavenLandable.entity && this._coinHeavenLandable.entity.enabled) {
                    const chPlat = this._coinHeavenLandable;
                    const platPos = chPlat.entity.getPosition();
                    const onX = Math.abs(this.currentX - platPos.x) < 7;
                    const onZ = this.z <= platPos.z + 150 && this.z >= platPos.z - 150;
                    if (onX && onZ) tile = chPlat;
                }

                if (tile) {
                    const tileTopY = tile.entity.getPosition().y + VOIDHOP.TILE.HEIGHT / 2;
                    const yLower = tile._isCoinHeaven ? -3.0 : (this.isSlamming ? -1.6 : -0.8);

                    if (this.y <= tileTopY + 0.55 && this.y >= tileTopY + yLower) {
this._land(tileTopY, tile.isSlamming, tile);
                        landedTile = tile;
                    }
                }
            }
        } else {
            // Moving up or stationary — no tunneling risk, single step is fine
            this.y += this.vy * dt;
        }


// If a jump was pressed mid-slam, apply it now that this frame's
        // landing check has resolved — but only if we didn't actually land.
        if (this._queuedJumpAfterSlam) {
            this._queuedJumpAfterSlam = false;
            if (!landedTile && !this.hasDoubleJumped) {
                this._doDoubleJump();
            }
        }
        // Landing check when vy is exactly 0 (just bounced, edge case)
        if (!landedTile && this.vy === 0 && !this.isFalling) {
            let tile = tileManager ? tileManager.findTileForPlayer(this.currentX, this.z) : null;
            if (tile) {
                const tileTopY = tile.entity.getPosition().y + VOIDHOP.TILE.HEIGHT / 2;
                if (this.y <= tileTopY + 0.55 && this.y >= tileTopY - 0.8) {
                    this._land(tileTopY, tile.isSlamming);
                    landedTile = tile;
                }
            }
        }

        // Missed tile - start falling
        if (!this.isGrounded && this.vy < -5 && !this.isFalling) {
            // Check if there's any tile we could possibly reach
            const nearTile = tileManager ? tileManager.findTileForPlayer(this.currentX, this.z) : null;
            if (!nearTile && this.y < VOIDHOP.TILE.Y_POS - 5) {
                this._startFalling();
            }
        }
        
        // Coin heaven floor clamp — if the player tunnels below the platform during
        // coin heaven (e.g. slam bug), snap them back up instead of letting them die
        if (this._coinHeavenLandable && this._coinHeavenLandable.entity && this._coinHeavenLandable.entity.enabled) {
            const platPos = this._coinHeavenLandable.entity.getPosition();
            const platFloor = platPos.y - VOIDHOP.TILE.HEIGHT / 2 - 1.0;
            if (this.y < platFloor) {
                const tileTopY = platPos.y + VOIDHOP.TILE.HEIGHT / 2;
                this.y = tileTopY + 0.55;
                this.vy = 0;
                this.isSlamming = false;
                this.isFalling = false;
                this.isGrounded = true;
            }
        }

        // Death boundary

        // Death boundary
        if (this.y < VOIDHOP.PLAYER.FALL_DEATH_Y) {
            this._die();
            return null;
        }

        if (this.isGrounded) {
            this.isGrounded = false;
const speedScale = tileManager
    ? 1 + ((tileManager.speed - 15) / 15) * 0.2
    : 1;
    
    this.vy = VOIDHOP.PLAYER.BOUNCE_HEIGHT * speedScale;
            this.effects.bounce(new pc.Vec3(this.currentX, this.y, this.z));
        }

        // Update entity position
        if (this.entity) {
            this.entity.setPosition(this.currentX, this.y, this.z);
        if (this._lightEntity) {
        const p = this.entity.getPosition();
        this._lightEntity.setLocalPosition(p.x + 0.4, p.y + 0.6, p.z - 0.4);
    }
    
    if (this._lightEntityBack) {
        const p = this.entity.getPosition();
        this._lightEntityBack.setLocalPosition(p.x - 0.4, p.y - 0.6, p.z + 0.4);
    }

if (this._ringEntity) {
    const p = this.entity.getPosition();
    this._ringEntity.setPosition(p.x, p.y, p.z);
    this._ringAngle = (this._ringAngle || 0) + 180 * dt;
    this._ringSway = (this._ringSway || 0) + dt;
    this._ringEntity.setEulerAngles(0, this._ringAngle, Math.sin(this._ringSway * 2) * 20);
}
            // Rotation
            this._rotAngle += 200 * dt;
            this.entity.setEulerAngles(this._rotAngle * 0.8, this._rotAngle, this._rotAngle * 0.4);

this.entity.setLocalScale(1, 1, 1);
        }

        // Trail
        this._updateTrail(dt);

        return landedTile;
    }
    
    _logBounce(tile, wasSlam) {
    if (!tile) return;
    const what = tile._isCoinHeaven ? 'coin-heaven platform'
               : tile.specialId ? `special platform (${tile.specialId})`
               : tile.hasCoin ? 'coin platform'
               : 'regular platform';
               /*
    console.log(`[bounce] on ${what}`, {
        lane: tile.lane,
        seqPos: tile.seqPos,
        slam: !!wasSlam,
        time: Date.now()
    });
    */
}

_land(tileTopY, wasSlam, tile) {
    const slamLand = this.isSlamming;
    this._logBounce(tile, slamLand);
    this.isSlamming = false;
    this.isFalling = false;
    this.isGrounded = true;
    this.hasDoubleJumped = false;
    this._powerupDoubleJumpUsed = false;
    this._rescueQTEUsedThisFall = false;
    this.y = tileTopY + 0.55;
    this.vy = 0;

    if (slamLand) {
        this.audio.playLandHard(this._skinId);
    } else {
        this.audio.playLandSoft(this._skinId);
    }

    this.scaleY = slamLand ? 0.35 : 0.6;
    this.scaleXZ = slamLand ? 1.55 : 1.25;
}
_startFalling() {
        if (this.isFalling) return;
        this.isFalling = true;
    }

_die(force = false) {
    if (!this.alive) return;
    if (!force && this._voidWingsSave && this._voidWingsSave()) return;

    // One 500 ms emergency boost opportunity per fall/slam death. Boost must
    // be ready before the death boundary is reached; it is not a free refresh.
    const eligibleForBoostRescue = !force && !this._rescueQTEUsedThisFall &&
        this.boostCooldown <= 0 && (this.isSlamming || this.isFalling);
    if (eligibleForBoostRescue) {
        this._rescueQTEActive = true;
        this._rescueQTERemaining = 0.5;
        const nowMs = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
        this._rescueQTEDeadline = nowMs + 500;
        this.y = VOIDHOP.PLAYER.FALL_DEATH_Y;
        this.vy = 0;
        this.onRescueQTE?.(true, this._rescueQTERemaining);
        return;
    }

    this._rescueQTEActive = false;
    this.onRescueQTE?.(false, 0);
    this.alive = false;
    this._trailEntities.forEach(t => { if (t.entity) t.entity.enabled = false; });
    if (this.onDied) this.onDied();
}

    _updateTrail(dt) {
        this._trailTimer += dt;
        if (this._trailTimer > 0.025) {
            this._trailTimer = 0;
            if (this.entity) {
                this._trailPoints.unshift(this.entity.getPosition().clone());
                if (this._trailPoints.length > 12) this._trailPoints.pop();
            }
        }
        for (let i = 0; i < this._trailEntities.length; i++) {
            const te = this._trailEntities[i];
            if (i < this._trailPoints.length) {
                te.entity.setPosition(this._trailPoints[i]);
                te.entity.enabled = !this.lowDetail;
                if (!this.lowDetail) {
                    te.mat.emissiveIntensity = (1 - i / this._trailEntities.length) * 1.5;
                    te.mat.update();
                }
            } else {
                te.entity.enabled = false;
            }
        }
    }

    getPosition() {
        return this.entity ? this.entity.getPosition() : new pc.Vec3();
    }

    cleanup() {
        this.alive = false;
        this.unbindInput();
        this.mobileControls?.destroy?.();
        this.mobileControls = null;
        this.onRescueQTE?.(false, 0);
        this._trailEntities.forEach(te => {
            if (te.entity) { try { te.entity.destroy(); } catch(e){} }
        });
        if (this._ringEntity) {
    try { this._ringEntity.destroy(); } catch(e){}
    this._ringEntity = null;
}
        if (this._lightEntity) { try { this._lightEntity.destroy(); } catch(e){} this._lightEntity = null; }
        if (this._lightEntityBack) { try { this._lightEntityBack.destroy(); } catch(e){} this._lightEntityBack = null; }
        this._trailEntities = [];
        if (this.entity) {
            try { this.entity.destroy(); } catch(e){}
            this.entity = null;
        }
    }
}