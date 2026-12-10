// coinHeaven.js — Stardust Ascent (coin heaven) powerup sequence
// Mixed into Game via Object.assign(Game.prototype, CoinHeavenMixin)

const CoinHeavenMixin = {

    setStardustPlatformAsset(asset) {
        this._stardustPlatformAsset = asset || null;
    },

    // Attach point lights to GLB lightplane helper nodes
    _attachLightPlanes(glbRoot, options = {}) {
        const color     = options.color     ?? new pc.Color(0.2, 0.1, 0.05);
        const intensity = options.intensity ?? 1.0;
        const range     = options.range     ?? 3;

        const visit = (entity) => {
            if (!entity) return;
            if (/^lightplane(\.\d+)?$/i.test(entity.name)) {
                const wp = entity.getPosition();

                const light = new pc.Entity('ch_pointlight_' + entity.name);
                light.addComponent('light', { type: 'point', color, intensity, range, castShadows: false });
                glbRoot.addChild(light);
                light.setPosition(wp.x, wp.y, wp.z);

                const lightBelow = new pc.Entity('ch_pointlight_below_' + entity.name);
                lightBelow.addComponent('light', { type: 'point', color, intensity: intensity * 0.6, range, castShadows: false });
                glbRoot.addChild(lightBelow);
                lightBelow.setPosition(wp.x, wp.y, wp.z - 10);
            }
            for (const child of [...entity.children]) visit(child);
        };
        visit(glbRoot);
    },

    // Shared flash+float transition used for ascent, void wings, and descent
    _coinHeavenTransition(opts) {
        const player = this.player;
        if (!player) return;

        const holdTime  = opts.holdTime  ?? 0.16;
        const floatTime = opts.floatTime ?? 0.6;
        const toY = opts.toY;

        this.effects.screenFlash(opts.flashColor || 'rgba(255,255,255,0.9)', 320);

        player._frozen = true;
        player._inputLocked = true;
        player.vy = 0;
        player.isFalling = false;
        player.isSlamming = false;
        player.isGrounded = false;

        this._coinHeavenSpeedMult = 0;

        let t = 0;
        let phase = 'hold';
        let floatStartY = player.y;

        const tick = (dt) => {
            if (this._paused) return;
            if (!player || !player.alive) {
                player._frozen = false;
                player._inputLocked = false;
                this.app.off('update', tick);
                return;
            }

            t += dt;

            if (phase === 'hold') {
                if (opts.teleportToY != null) player.y = opts.teleportToY;
                if (t >= holdTime) {
                    phase = 'float';
                    t = 0;
                    floatStartY = player.y;
                }
                return;
            }

            const ratio = Math.min(t / floatTime, 1);
            const eased = 1 - Math.pow(1 - ratio, 3); // ease-out cubic
            player.y = floatStartY + (toY - floatStartY) * eased;
            this._coinHeavenSpeedMult = eased;

            if (ratio >= 1) {
                player.y = toY;
                this._coinHeavenSpeedMult = 1.0;
                player._frozen = false;
                player._inputLocked = false;
                this.app.off('update', tick);
                if (opts.onComplete) opts.onComplete();
            }
        };
        this.app.on('update', tick);
    },

    _triggerCoinHeaven() {
        if (this._coinHeavenActive) return;
        this._coinHeavenActive = true;

        // Lock speed to 15 for the ascent so it feels controllable
        this._stardustSavedSpeed = this.speed;
        this.speed = 15;

        if (this.tileManager) {
            this.tileManager._spawnDistance = 0;
            this.tileManager._pendingSpawns = [];
        }

        const ASCENT_Y       = VOIDHOP.TILE.Y_POS + 14;
        const PLATFORM_Z_AHEAD = 100;
        const PLATFORM_LEN   = 200;
        const COIN_COUNT     = 30;

        // --- Build platform ---
        const platform = new pc.Entity('ch_platform');
        this.app.root.addChild(platform);

        const body = new pc.Entity('ch_body');
        body.addComponent('render', { type: 'box', castShadows: false, receiveShadows: false });
        const mat = new pc.StandardMaterial();
        mat.emissive = new pc.Color(1.0, 0.75, 0.0);
        mat.emissiveIntensity = 0.9;
        mat.diffuse = new pc.Color(0.4, 0.3, 0.0);
        mat.metalness = 0.7; mat.gloss = 0.9; mat.useMetalness = true; mat.update();
        body.render.meshInstances[0].material = mat;
        body.setLocalScale(14, VOIDHOP.TILE.HEIGHT, PLATFORM_LEN - 4);

        const useModels = this.graphics?.models && this._stardustPlatformAsset;
        if (useModels) {
            body.render.meshInstances[0].material.opacity = 0;
            body.render.meshInstances[0].material.blendType = pc.BLEND_NORMAL;
            body.render.meshInstances[0].material.update();

            const glbRoot = this._stardustPlatformAsset.resource.instantiateRenderEntity();
            glbRoot.name = 'stardust_glb';
            glbRoot.setLocalScale(1, 1, 1);
            platform.addChild(glbRoot);

            this.app.once('update', () => {
                this._attachLightPlanes(glbRoot, {
                    color: new pc.Color(1.0, 0.85, 0.3),
                    intensity: 10.0,
                    range: 15,
                });
            });
        }

        const startZ = this.player.z - PLATFORM_Z_AHEAD;
        platform.setPosition(0, ASCENT_Y, startZ);
        this._coinHeavenEntity = platform;

        this._coinHeavenLandable = {
            entity: platform,
            isPowerup: true,
            powerupId: 'coin_heaven',
            _isCoinHeaven: true,
            seqPos: -1,
        };

        // --- Spawn coins along the platform ---
        const heavenCoins = [];
        const LANES      = VOIDHOP.LANES;
        const LANE_COUNT = VOIDHOP.LANE_COUNT;
        const coinY        = ASCENT_Y + VOIDHOP.TILE.HEIGHT / 2 + VOIDHOP.COIN.HOVER_HEIGHT;
        const platformStart = startZ - 2;
        const platformEnd   = startZ - PLATFORM_LEN + 2;
        const spacing = (platformStart - platformEnd / 1.2) / (COIN_COUNT - 1);

        for (let i = 0; i < COIN_COUNT; i++) {
            const c = this.coinManager._getFree();
            if (!c) continue;
            c.free = false; c.collected = false; c.tile = null;
            c._isFrenzy = false;
            c._coinSource = 'coin_heaven';
            c._coinHeavenIndex = i;
            c.offsetX = 0; c.spinTime = Math.random() * Math.PI * 2;

            const coinZ = platformStart + 100 - i * spacing;
            const coinX = LANES[i % LANE_COUNT];
            c._chWorldX = coinX; c._chWorldZ = coinZ; c._chWorldY = coinY;
            c.entity.setPosition(coinX, coinY, coinZ);
            c.entity.setLocalScale(1, 1, 1);
            c.entity.enabled = true;
            this.coinManager.activeCoins.push(c);
            heavenCoins.push(c);
        }

        // --- Flash and float player up ---
        const tileTopY = ASCENT_Y + VOIDHOP.TILE.HEIGHT / 2;
        const landY = tileTopY + 0.55;

        this.player.isFalling = false;
        this.player.isSlamming = false;
        this.player.isGrounded = false;
        this._coinHeavenCameraY = ASCENT_Y + 6;

        this.effects.scorePopup(this.player.getPosition(), '⭐ STARDUST ASCENT!', '#fbbf24', true);

        this._coinHeavenTransition({
            teleportToY: landY + 16,
            toY: landY,
            flashColor: 'rgba(255, 221, 130, 0.92)',
            holdTime: 0.16,
            floatTime: 0.65,
            onComplete: () => {
                this.player.isGrounded = true;
                this.player.vy = 0;
            }
        });

        // --- Per-frame tick: scroll platform, detect end ---
        const SPEED = () => this.tileManager ? this.tileManager.speed : VOIDHOP.SPEED.BASE;

        const tick = (dt) => {
            if (!this.player || !this.player.alive) {
                this.app.off('update', tick);
                this._coinHeavenTick = null;
                return;
            }
            if (this._paused) return;

            if (this._coinHeavenEntity) {
                const p = this._coinHeavenEntity.getPosition();
                p.z += SPEED() * dt;
                this._coinHeavenEntity.setPosition(p.x, p.y, p.z);

                for (const c of heavenCoins) {
                    if (c.collected || c.free) continue;
                    c._chWorldZ += SPEED() * dt;
                    c.entity.setPosition(c._chWorldX, c._chWorldY, c._chWorldZ);
                }

                this._coinHeavenCameraY = ASCENT_Y + 6;

                const platPos = this._coinHeavenEntity.getPosition();
                if (platPos.z > this.player.z + PLATFORM_LEN * 0.4) {
                    this._endCoinHeaven(heavenCoins);
                    this.app.off('update', tick);
                    this._coinHeavenTick = null;
                }
            }
        };
        this._coinHeavenTick = tick;
        this.app.on('update', tick);
    },

    _endCoinHeaven(heavenCoins) {
        const wasActive = this._coinHeavenActive;
        this._coinHeavenActive = false;

        if (this._stardustSavedSpeed != null) {
            this.speed = this._stardustSavedSpeed;
            this._stardustSavedSpeed = null;
        }
        if (wasActive) this.audio.playCoinHeavenLeave();
        if (!this.coinManager) return;

        // Clean up coins
        if (heavenCoins) {
            for (const c of heavenCoins) {
                if (!c.collected) {
                    c.free = true;
                    c.entity.enabled = false;
                    const idx = this.coinManager.activeCoins.indexOf(c);
                    if (idx !== -1) this.coinManager.activeCoins.splice(idx, 1);
                }
            }
        }

        // Clean up platform
        if (this._coinHeavenEntity) {
            try { this._coinHeavenEntity.destroy(); } catch(e) {}
            this._coinHeavenLandable = null;
            this._coinHeavenEntity = null;
        }
        this._coinHeavenCameraY = null;

        // Resync tile spawner
        if (this.tileManager && this.player) {
            this.tileManager._spawnDistance = 0;
            this.tileManager._pendingSpawns = [];
            this.tileManager.speed = this.speed * this._speedMult;

            const spacing = Math.max(this.speed / 2, 2);
            let spawnZ = this.player.z;
this.tileManager._queueIndex++;
const info = this.tileManager._sequencer.getNextSpawnInfo(this.coinManager, this.tileManager._queueIndex);
            this.tileManager.spawnTile(info.lane, spawnZ, {
                seqPos: info.seqPos, hasCoin: info.hasCoin, coinCount: info.coinCount,
            });
            spawnZ -= spacing;
            this.tileManager._nextSpawnZ = spawnZ;
            this.tileManager._spawnDistance = 0;
        }

        // Float player back down
        if (this.player && this.player.alive) {
            this.player.isFalling = false;

            const snapTile = this._findSnapTile();
            let landY = this.player.y - 8;
            if (snapTile) {
                const tilePos = snapTile.entity.getPosition();
                landY = 5;
            }

            this.effects.scorePopup(this.player.getPosition(), '✨ DESCENDING...', '#a855f7', true);

            this._coinHeavenTransition({
                toY: landY,
                flashColor: 'rgba(180, 130, 255, 0.92)',
                holdTime: 0.5,
                floatTime: 2,
                onComplete: () => {
                    this.player.vy = 5;
                    this.player.isFalling = false;
                }
            });
        }

        this._suppressNextSkip = true;
    },

    _findSnapTile() {
        if (!this.tileManager) return null;
        const pz = this.player.z;
        let best = null, bestScore = Infinity;
        for (const t of this.tileManager.activeTiles) {
            const pos = t.entity.getPosition();
            const dz = pos.z - pz;
            if (dz > 2 || dz < -30) continue;
            const score = Math.abs(pos.x - this.player.currentX) + Math.abs(dz) * 0.5;
            if (score < bestScore) { bestScore = score; best = t; }
        }
        return best;
    },

};
