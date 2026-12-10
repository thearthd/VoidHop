// ── TileManager ───────────────────────────────────────────────────────────────
// Orchestrates tile spawning, movement, animation, and recycling.
//
// Dependencies (must be loaded first):
//   tile.js          → Tile
//   tileSequencer.js → TileSequencer

class TileManager {
constructor(app, effects, audio, random = Math.random) {
    this._random = typeof random === 'function' ? random : Math.random;
    this.app     = app;
    this.effects = effects;
    this.audio   = audio;

    this.pool        = [];
    this.activeTiles = [];
    this.speed       = VOIDHOP.SPEED.BASE;
    this.lowDetail   = false;
    this.graphics    = null;  // set by Game after construction

    this._tileSizeScale  = 1.0;
    this._nextSpawnZ     = VOIDHOP.TILE.SPAWN_Z;

    this._tileMat        = null;
    this._edgeMat        = null;
    this._spawnDistance  = 0;
    this._pendingSpawns  = [];

    this._platformTripleCoinAsset = null;
    this._platformPowerupAsset    = null;
    this._queueIndex     = 0;
    this._powerupManager = null;  // assigned by Game after init
    this._platformAsset  = null;
    this._platformAsset2 = null;

    this._buildMaterials();
    this._buildPool();

    this._sequencer = new TileSequencer(this._random);
}

    // ── Powerup collection check ──────────────────────────────────────────────

    checkPowerupCollection(playerX, playerY, playerZ, powerupManager) {
        const BOX_SIZE     = 2.0;
        const BOX_Y_OFFSET = VOIDHOP.TILE.HEIGHT / 2 + 1.2;
        const boxHalf      = BOX_SIZE / 2;

        for (const t of this.activeTiles) {
            if (!t.isPowerup || t.collected) continue;

            const pos      = t.entity.getPosition();
            const overlapX = Math.abs(pos.x - playerX) < (VOIDHOP.PLAYER.HITBOX_WIDTH  / 2 + boxHalf);
            const overlapY = Math.abs(pos.y + BOX_Y_OFFSET - playerY) < (VOIDHOP.PLAYER.HITBOX_HEIGHT / 2 + boxHalf);
            const overlapZ = Math.abs(pos.z - playerZ) < (VOIDHOP.PLAYER.HITBOX_DEPTH  / 2 + boxHalf);

            if (overlapX && overlapY && overlapZ) {
                powerupManager._collect(t, pos.clone());
            }
        }
    }



    // ── Public helpers ────────────────────────────────────────────────────────

    setPlatformAsset(asset, asset2) {
        this._platformAsset  = asset;
        this._platformAsset2 = asset2 || asset;
        for (const t of this.pool) this._applyGlbToTile(t.entity);
    }

    setBonusTileAssets(tripleCoinAsset, powerupAsset) {
        this._platformTripleCoinAsset = tripleCoinAsset || null;
        this._platformPowerupAsset    = powerupAsset    || null;
        // Existing tiles can remain alive when cosmetics are changed from the
        // pause inventory. Rebuild their visuals too, not just future spawns.
        for (const tile of this.activeTiles) {
            if (!tile || !tile.entity) continue;
            const asset = tile.isPowerup ? this._platformPowerupAsset
                : (tile.hasCoin ? this._platformTripleCoinAsset : null);
            if (asset) {
                const oldA = this._platformAsset, oldB = this._platformAsset2;
                this._platformAsset = asset; this._platformAsset2 = asset;
                this._applyGlbToTile(tile.entity);
                this._platformAsset = oldA; this._platformAsset2 = oldB;
                tile._glbRef = tile.entity.findByName('tile_glb');
            }
        }
    }

    _rollBonusPowerupId() {
        if (!this._powerupManager) {
            const keys = ['big_tiles', 'coin_frenzy', 'score_surge', 'hyperdrive',
                          'lunar_drift', 'rift_step', 'void_wings', 'coin_heaven'];
            return keys[Math.floor(this._random() * keys.length)];
        }
        return this._powerupManager._rollPowerupType();
    }

    spawnStartTiles(count = 2) {
        const spacing = 18;
        for (let i = 0; i < count; i++) {
            const z = VOIDHOP.PLAYER.START_Z - 13 - spacing * (i + 1);
            this.spawnTile(1, z, { seqPos: i - count });
        }
    }

    // ── Materials ─────────────────────────────────────────────────────────────

    _buildMaterials() {
        this._tileMat = new pc.StandardMaterial();
        this._tileMat.diffuse           = new pc.Color(0.05, 0.02, 0.12);
        this._tileMat.emissive          = new pc.Color(0.15, 0.02, 0.35);
        this._tileMat.emissiveIntensity = 0.4;
        this._tileMat.metalness         = 0.6;
        this._tileMat.gloss             = 0.8;
        this._tileMat.useMetalness      = true;
        this._tileMat.update();

        this._edgeMat = new pc.StandardMaterial();
        this._edgeMat.diffuse           = new pc.Color(0.3, 0.0, 0.7);
        this._edgeMat.emissive          = new pc.Color(0.5, 0.05, 1.0);
        this._edgeMat.emissiveIntensity = 1.5;
        this._edgeMat.useLighting       = false;
        this._edgeMat.blendType         = pc.BLEND_ADDITIVE;
        this._edgeMat.update();
    }

    // ── Pool ──────────────────────────────────────────────────────────────────

    _buildPool() {
        for (let i = 0; i < VOIDHOP.TILE.POOL_SIZE; i++) {
            const entity = this._createTileEntity(i);
            entity.enabled = false;
            const t = new Tile(
                entity,
                entity.findByName('tile_body'),
            );
            this.pool.push(t);
        }
    }

    _getFromPool() {
        for (const t of this.pool) { if (!t.active) return t; }
        return null;
    }

    _isTooCloseToExisting(lane, z, minZGap = VOIDHOP.TILE.DEPTH * 1.1) {
        for (const t of this.pool) {
            if (!t.active) continue;
            const laneDist = Math.abs(t.lane - lane);
            if (laneDist > 1) continue;
            const tz = t.entity.getLocalPosition().z;
            if (Math.abs(tz - z) < minZGap) return true;
        }
        return false;
    }

    // ── Tile entity ───────────────────────────────────────────────────────────

    _createTileEntity(idx) {
        const root = new pc.Entity('tile_' + idx);
        this.app.root.addChild(root);

        const body = new pc.Entity('tile_body');
        body.addComponent('render', {
            type: 'box', castShadows: false, receiveShadows: !this.lowDetail,
        });
        body.render.meshInstances[0].material = this._tileMat.clone();
        body.setLocalScale(VOIDHOP.TILE.WIDTH, VOIDHOP.TILE.HEIGHT, VOIDHOP.TILE.DEPTH);
        root.addChild(body);

        if (this.graphics?.edgeGlow ?? !this.lowDetail) {
            const edgeTop = new pc.Entity('tile_edge');
            edgeTop.addComponent('render', { type: 'box', castShadows: false, receiveShadows: false });
            edgeTop.render.meshInstances[0].material = this._edgeMat.clone();
            edgeTop.setLocalPosition(0, VOIDHOP.TILE.HEIGHT / 2 + 0.015, 0);
            edgeTop.setLocalScale(VOIDHOP.TILE.WIDTH + 0.05, 0.03, VOIDHOP.TILE.DEPTH + 0.05);
            root.addChild(edgeTop);
        }

        const rots = [0, 15, 30, -15, -30];
        root.setLocalEulerAngles(0, rots[Math.floor(this._random() * rots.length)], 0);

        this._applyGlbToTile(root);
        return root;
    }



    _getSpacingForSpeed() { return Math.max(this.speed / 2, 2); }

    _getYVariationRange() {
        const speedAbove = Math.max(0, this.speed - VOIDHOP.SPEED.BASE);
        const extra      = speedAbove * VOIDHOP.TILE.Y_VARIATION_SPEED_SCALE;
        const cap        = VOIDHOP.TILE.MAX_Y_VARIATION_RANGE / 2;
        return {
            min: Math.max(VOIDHOP.TILE.MIN_Y_VARIATION - extra, -cap),
            max: Math.min(VOIDHOP.TILE.MAX_Y_VARIATION + extra,  cap),
        };
    }

    // ── GLB / visual helpers ──────────────────────────────────────────────────

    _applyGlbToTile(rootEntity) {
        if (!rootEntity) return;

        // Edge glow can be toggled after the pool was created, so create or
        // remove the primitive edge on demand instead of only setting enabled.
        const edgeGlowOn = this.graphics?.edgeGlow ?? !this.lowDetail;
        let edge = rootEntity.findByName('tile_edge');
        if (edgeGlowOn && !edge) {
            edge = new pc.Entity('tile_edge');
            edge.addComponent('render', { type: 'box', castShadows: false, receiveShadows: false });
            edge.render.meshInstances[0].material = this._edgeMat.clone();
            edge.setLocalPosition(0, VOIDHOP.TILE.HEIGHT / 2 + 0.015, 0);
            edge.setLocalScale(VOIDHOP.TILE.WIDTH + 0.05, 0.03, VOIDHOP.TILE.DEPTH + 0.05);
            rootEntity.addChild(edge);
        } else if (!edgeGlowOn && edge) {
            try { edge.render?.meshInstances?.[0]?.material?.destroy?.(); } catch (e) {}
            edge.destroy();
            edge = null;
        }

        if (!this.graphics?.models) {
            this._stripGlbFromTile(rootEntity);
            edge = rootEntity.findByName('tile_edge');
            if (edge) edge.enabled = !!edgeGlowOn;
            return;
        }

        const asset = Math.random() < 0.5 ? this._platformAsset : this._platformAsset2;
        const currentGlb = rootEntity.findByName('tile_glb');
        if (!asset) {
            if (edge) edge.enabled = !currentGlb;
            return;
        }

        const body = rootEntity.findByName('tile_body');
        if (body?.render) {
            body.render.meshInstances[0].material.opacity   = 0;
            body.render.meshInstances[0].material.blendType = pc.BLEND_NORMAL;
            body.render.meshInstances[0].material.update();
        }
        if (edge) edge.enabled = false;

        let existing;
        while ((existing = rootEntity.findByName('tile_glb'))) existing.destroy();

        const glbRoot = asset.resource.instantiateRenderEntity();
        glbRoot.name  = 'tile_glb';
        const scale = this._tileSizeScale ?? 1.0;
        glbRoot.setLocalScale(
            (VOIDHOP.TILE.WIDTH / 5) * scale,
            VOIDHOP.TILE.HEIGHT / 0.5,
            (VOIDHOP.TILE.DEPTH / 5) * scale,
        );
        rootEntity.addChild(glbRoot);

        const hasAnim = asset.resource.animations && asset.resource.animations.length > 0;
        if (hasAnim) {
            glbRoot.addComponent('anim', { activate: true });
            glbRoot.anim.assignAnimation('clip', asset.resource.animations[0].resource);
            glbRoot.anim.playing = true;
        }

        // Both static and animated platform lights follow the same setting.
        // This also removes lights that were created before the option changed.
        if (this.graphics?.platformLight) {
            this._attachPlatformLight(rootEntity);
            if (hasAnim && !rootEntity.findByName('tile_anim_light')) {
                const animLight = new pc.Entity('tile_anim_light');
                animLight.addComponent('light', {
                    type: 'point', color: new pc.Color(1, 1, 1),
                    intensity: 6, range: VOIDHOP.TILE.WIDTH * 3, castShadows: false,
                });
                animLight.setLocalPosition(0, -VOIDHOP.TILE.HEIGHT * 2, 0);
                rootEntity.addChild(animLight);
            } else if (!hasAnim) {
                const animLight = rootEntity.findByName('tile_anim_light');
                if (animLight) animLight.destroy();
            }
        } else {
            const light = rootEntity.findByName('platform_light');
            if (light) light.destroy();
            const animLight = rootEntity.findByName('tile_anim_light');
            if (animLight) animLight.destroy();
        }
    }

    _stripGlbFromTile(rootEntity) {
        let existing;
        while ((existing = rootEntity.findByName('tile_glb'))) existing.destroy();

        const light = rootEntity.findByName('platform_light');
        if (light) light.destroy();

        const animLight = rootEntity.findByName('tile_anim_light');
        if (animLight) animLight.destroy();

        const body = rootEntity.findByName('tile_body');
        if (body?.render) {
            body.render.meshInstances[0].material.opacity   = 1;
            body.render.meshInstances[0].material.blendType = pc.BLEND_NONE;
            body.render.meshInstances[0].material.update();
        }
        const edge = rootEntity.findByName('tile_edge');
        if (edge) edge.enabled = true;
    }

    refreshModelVisuals() {
        for (const t of this.pool) {
            this._applyGlbToTile(t.entity);
            t._bodyRef = t.entity.findByName('tile_body');
            t._glbRef  = t.entity.findByName('tile_glb');
        }
    }

    _playGlbAnimation(glbEntity, animName) {
        const animComp = glbEntity.findComponent('anim');
        if (animComp) {
            try { animComp.play(animName ?? animComp.layers[0]?.name); } catch(e) {}
            return;
        }
        const animClassic = glbEntity.findComponent('animation');
        if (animClassic) {
            animClassic.play(animName ?? animClassic.currAnim ?? undefined);
        }
    }

    _attachPlatformLight(rootEntity) {
        let light = rootEntity.findByName('platform_light');
        if (light) { light.enabled = true; return; }
        light = new pc.Entity('platform_light');
        light.addComponent('light', {
            type: 'point', color: new pc.Color(1, 1, 1),
            intensity: 1.4, range: VOIDHOP.TILE.WIDTH * 2.5, castShadows: false,
        });
        light.setLocalPosition(0, VOIDHOP.TILE.HEIGHT / 2 + 1, 0);
        rootEntity.addChild(light);
    }

    // ── Spawn ─────────────────────────────────────────────────────────────────

    spawnTile(lane, z, options = {}) {
        if (this._isTooCloseToExisting(lane, z)) return null;
        const laneX = VOIDHOP.LANES[lane];
        if (laneX === undefined) return null;

        const t = this._getFromPool();
        if (!t) return null;

        const savedA1 = this._platformAsset;
        const savedA2 = this._platformAsset2;
        if (options.asset) {
            this._platformAsset  = options.asset;
            this._platformAsset2 = options.asset;
        }
        this._applyGlbToTile(t.entity);
        this._platformAsset  = savedA1;
        this._platformAsset2 = savedA2;

        t._glbRef = t.entity.findByName('tile_glb');

        const s = this._tileSizeScale ?? 1.0;
        if (t._bodyRef) {
            t._bodyRef.setLocalScale(
                VOIDHOP.TILE.WIDTH  * s,
                VOIDHOP.TILE.HEIGHT,
                VOIDHOP.TILE.DEPTH  * s
            );
        }
        if (t._glbRef) {
            t._glbRef.setLocalScale(
                (VOIDHOP.TILE.WIDTH  / 5) * s,
                VOIDHOP.TILE.HEIGHT / 0.5,
                (VOIDHOP.TILE.DEPTH  / 5) * s
            );
        }

        const rots = [0, 15, 30, -15, -30];
        t.entity.setLocalEulerAngles(0, rots[Math.floor(this._random() * rots.length)] - 90, 0);

        const { min, max } = this._getYVariationRange();
        let yPos = VOIDHOP.TILE.Y_POS + min + this._random() * (max - min);
        if (options.type === 'triplecoin') yPos += 3;

        t.activate(lane, z, yPos, laneX, options.seqPos ?? -1);

        t.hasCoin   = options.hasCoin   ?? false;
        t.coinCount = options.coinCount ?? 0;
        t.isPowerup = options.isPowerup ?? false;
        t.powerupId = options.powerupId ?? null;

        this.activeTiles.push(t);
        return t;
    }

    recycleTile(t, coinManager) {
        if (!t || typeof t.deactivate !== 'function') {
            console.warn('recycleTile: invalid tile object, skipping', t);
            const idx = this.activeTiles.indexOf(t);
            if (idx !== -1) this.activeTiles.splice(idx, 1);
            return;
        }
        if (coinManager) coinManager.despawnCoinsOnTile(t);
        if (t.isPowerup) {
            ['pu_spinbox', 'pu_marker', 'pu_orb_glb', 'pu_light'].forEach(name => {
                const child = t.entity.findByName(name);
                if (child) child.destroy();
            });
        }
        t.deactivate();
        const idx = this.activeTiles.indexOf(t);
        if (idx !== -1) this.activeTiles.splice(idx, 1);
    }

    // ── Land effect ───────────────────────────────────────────────────────────

    onTileLanded(tile) {
        if (tile._didLandBounce) return;
        tile._didLandBounce = true;

        if (tile._bodyRef?.render) {
            const mat = tile._bodyRef.render.meshInstances[0].material;
            tile.glowTimer = 0.4;
            mat.emissive = new pc.Color(0.5, 0.1, 1.0);
            mat.emissiveIntensity = 3.0;
            mat.update();
        }

        tile._bounceTimer    = 0;
        tile._bounceOriginY  = tile.entity.getPosition().y;
        tile._bounceTargetY  = tile._bounceOriginY - 1.0;
        tile._bounceDuration = 0.18;
        tile._recoverTimer   = undefined;
        tile._recoverDuration = 0.35;

        // Landing particles are emitted once by Player at the player's world
        // position. Do not emit a second tile-center burst here.
    }

    // ── Update ────────────────────────────────────────────────────────────────

    update(dt, playerZ, coinManager) {
        dt = Math.min(dt, 0.05);
        const move = this.speed * dt;

        const MAX_STEP = VOIDHOP.TILE.DEPTH * 0.4;
        const zSteps   = Math.max(1, Math.ceil(move / MAX_STEP));
        const stepMove = move / zSteps;

        for (let i = this.activeTiles.length - 1; i >= 0; i--) {
            const t   = this.activeTiles[i];
            const pos = t.entity.getPosition();
            let y = pos.y;

            // Rise animation
            if (t._riseTimer !== undefined) {
                if (t._riseTimer < t._riseDuration) {
                    t._riseTimer += dt;
                    const p     = Math.min(t._riseTimer / t._riseDuration, 1);
                    const eased = 1 - Math.pow(1 - p, 3);
                    y = t._riseOriginY + (t._riseTargetY - t._riseOriginY) * eased;
                } else {
                    y = t._riseTargetY;
                }
            }

            // Bounce down
            if (t._bounceTimer !== undefined && t._bounceTimer < t._bounceDuration) {
                if (t._riseTimer === undefined || t._riseTimer >= t._riseDuration) {
                    t._bounceTimer += dt;
                    const p = Math.min(t._bounceTimer / t._bounceDuration, 1);
                    const eased = 1 - Math.pow(1 - p, 2);
                    const bounceTargetY = t._bounceTargetY !== undefined
                        ? t._bounceTargetY
                        : (t._bounceOriginY - (t._bounceDepth || 1));
                    y = t._bounceOriginY + (bounceTargetY - t._bounceOriginY) * eased;

                    if (p >= 1 && t._recoverTimer === undefined) {
                        t._recoverTimer = 0;
                        t._recoverFromY = y;
                    }
                }
            }
            // Recovery
            else if (t._recoverTimer !== undefined && t._recoverTimer < t._recoverDuration) {
                t._recoverTimer += dt;
                const p     = Math.min(t._recoverTimer / t._recoverDuration, 1);
                const eased = 1 - Math.pow(1 - p, 3);
                y = t._recoverFromY + (t._bounceOriginY - t._recoverFromY) * eased;

                if (p >= 1) {
                    t._bounceTimer  = undefined;
                    t._recoverTimer = undefined;
                }
            }

            for (let s = 0; s < zSteps; s++) pos.z += stepMove;
            t.entity.setPosition(pos.x, y, pos.z);

            // Glow fade on land
            if (t.glowTimer > 0) {
                t.glowTimer -= dt;
                if (t._bodyRef?.render) {
                    const g = Math.max(0, t.glowTimer / 0.4);
                    t._bodyRef.render.meshInstances[0].material.emissiveIntensity = 0.4 + g * 2.6;
                    t._bodyRef.render.meshInstances[0].material.update();
                }
            }

            if (pos.z > VOIDHOP.TILE.DESPAWN_Z) this.recycleTile(t, coinManager);
        }

        // ── Spawn queue ───────────────────────────────────────────────────────

        this._spawnDistance += move;
        let guard = 0;
        while (this._spawnDistance >= this._getSpacingForSpeed() && guard < 64) {
            const spacing = this._getSpacingForSpeed();
            this._spawnDistance -= spacing;
            this._queueIndex++;
            this._pendingSpawns.push({
                info: this._sequencer.getNextSpawnInfo(coinManager, this._queueIndex),
                z:    this._nextSpawnZ,
            });
            this._nextSpawnZ -= spacing;
            guard++;
        }
        if (this._spawnDistance < 0) this._spawnDistance = 0;

        for (const p of this._pendingSpawns) p.z += move;

        for (let pi = 0; pi < this._pendingSpawns.length; pi++) {
            const pending = this._pendingSpawns[pi];
            if (pending.z < VOIDHOP.TILE.SPAWN_Z) continue;

            const type        = pending.info.type;
            if (type === 'gap') { this._pendingSpawns.splice(pi, 1); pi--; continue; }
            const isBonusTile = type === 'triplecoin' || type === 'powerup';
            const spawnZ      = pending.z;

            const powerupId = type === 'powerup' ? this._rollBonusPowerupId() : null;
            let tile = this.spawnTile(pending.info.lane, spawnZ, {
                type,
                seqPos:             pending.info.seqPos,
                hasCoin:            pending.info.hasCoin,
                coinCount:          pending.info.coinCount,
                isPowerup:          type === 'powerup',
                powerupId,
                asset:              type === 'triplecoin' ? this._platformTripleCoinAsset
                                  : type === 'powerup'   ? this._platformPowerupAsset
                                  : null,
                skipProximityCheck: isBonusTile,
            });

            if (!tile) {
                const allLanes = Array.from({ length: VOIDHOP.LANE_COUNT }, (_, i) => i);
                for (const lane of allLanes) {
                    if (lane === pending.info.lane) continue;
                    tile = this.spawnTile(lane, spawnZ, {
                        type,
                        seqPos:             pending.info.seqPos,
                        hasCoin:            pending.info.hasCoin,
                        coinCount:          pending.info.coinCount,
                        isPowerup:          type === 'powerup',
                        powerupId,
                        asset:              type === 'triplecoin' ? this._platformTripleCoinAsset
                                          : type === 'powerup'   ? this._platformPowerupAsset
                                          : null,
                        skipProximityCheck: isBonusTile,
                    });
                    if (tile) break;
                }
            }

            if (!tile) continue;

            this._pendingSpawns.splice(pi, 1);
            pi--;

            if (coinManager && pending.info.hasCoin) {
                coinManager.spawnCoinsOnTile(tile, pending.info.coinCount);
            }

            if (coinManager && coinManager._coinFrenzyActive) {
                coinManager.spawnFrenzyCoinOnTile(tile, coinManager._coinFrenzyCount);
            }

            if (coinManager && type === 'triplecoin') {
                coinManager.spawnCoinsOnTile(tile, 3);
            }

            if (this._powerupManager && type === 'powerup') {
                this._powerupManager.attachPowerupBox(tile.entity);
            }
        }
    }

    // ── Queries ───────────────────────────────────────────────────────────────

    getTileAt(lane, z, tolerance) {
        for (const t of this.activeTiles) {
            if (t.lane !== lane) continue;
            if (Math.abs(t.entity.getPosition().z - z) < (tolerance || 1.5)) return t;
        }
        return null;
    }

    findTileForPlayer(playerX, playerZ) {
        let best = null;
        for (const t of this.activeTiles) {
            const pos  = t.entity.getPosition();
            const body = t._bodyRef ?? t.entity.findByName('tile_body');
            const s    = this._tileSizeScale ?? 1.0;
            const halfW = (body ? body.getLocalScale().x : VOIDHOP.TILE.WIDTH * s) * 0.5 + 0.3;
            const halfD = (body ? body.getLocalScale().z : VOIDHOP.TILE.DEPTH * s) * 0.5 + 0.5;

            const angleDeg = t.entity.getEulerAngles().y;
            const rad = -angleDeg * (Math.PI / 180);
            const dx = playerX - pos.x;
            const dz = playerZ - pos.z;
            const localX = dx * Math.cos(rad) - dz * Math.sin(rad);
            const localZ = dx * Math.sin(rad) + dz * Math.cos(rad);

            if (Math.abs(localZ) < halfD && Math.abs(localX) < halfW) {
                if (best === null || (t.seqPos ?? Infinity) < (best.seqPos ?? Infinity)) {
                    best = t;
                }
            }
        }
        return best;
    }

    getNextTile(currentLane, currentZ) {
        let best = null, bestZ = Infinity;
        for (const t of this.activeTiles) {
            const pos = t.entity.getPosition();
            if (pos.z < currentZ - 0.5 && pos.z < bestZ) { bestZ = pos.z; best = t; }
        }
        return best;
    }

    // ── Reset ─────────────────────────────────────────────────────────────────

    _resyncSpawnQueueAfterPause() {
        // No resync is required: app.update is paused together with the game,
        // so _spawnDistance, _nextSpawnZ and _pendingSpawns remain in sync.
        // Clamp only invalid state rather than discarding legitimate progress.
        if (!Number.isFinite(this._spawnDistance) || this._spawnDistance < 0) this._spawnDistance = 0;
        if (!Array.isArray(this._pendingSpawns)) this._pendingSpawns = [];
        if (!Number.isFinite(this._nextSpawnZ)) this._nextSpawnZ = VOIDHOP.TILE.SPAWN_Z;
    }

    reset() {
        const tilesToRecycle = this.activeTiles.slice();
        for (let i = tilesToRecycle.length - 1; i >= 0; i--)
            this.recycleTile(tilesToRecycle[i]);

        this._sequencer.reset();
        this._queueIndex    = 0;
        this.activeTiles    = [];
        this._nextSpawnZ    = VOIDHOP.TILE.SPAWN_Z;
        this._pendingSpawns = [];
        this.speed          = VOIDHOP.SPEED.BASE;
        this._spawnDistance = 0;
    }
}