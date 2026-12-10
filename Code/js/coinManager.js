// CoinManager - Handles void coin spawning and collection
class CoinManager {
constructor(app, effects, audio, lowDetail, random = Math.random) {
    this._random = typeof random === 'function' ? random : Math.random;
    this.app = app;
    this.effects = effects;
    this.audio = audio;
    this.lowDetail = lowDetail;
    this.pool = [];
    this.activeCoins = [];
    this._coinMat = null;
    this._nextCoinAt = 0;
    this._nextClusterAt = 0;
    this._coinAsset = null;
    this._tileCount = 0;
    this._buildMaterial();
    this._buildPool();
    this._scheduleNext(0);
}

setCoinAsset(asset) {
    this._coinAsset = asset;
    // Destroy old cylinder pool and rebuild with the real model
    for (let c of this.pool) {
        c.entity.enabled = false;
        try { c.entity.destroy(); } catch(e) {}
    }
    this.pool = [];
    this.activeCoins = [];
    this._buildPool();
}

// Swap every coin's visual (GLB <-> primitive) in place, without touching
// which coins are active/collected/free or where they are positioned.
refreshModelVisuals() {
    for (const c of this.pool) {
        if (c.modelChild) {
            try { c.modelChild.destroy(); } catch (e) {}
            c.modelChild = null;
        }
        if (c.entity.render) {
            try { c.entity.removeComponent('render'); } catch (e) {}
        }

        if (this.graphics?.models && this._coinAsset && this._coinAsset.resource) {
            try {
                const model = this._coinAsset.resource.instantiateRenderEntity();
                model.setLocalScale(1.5, 1.5, 1.5);
                model.setLocalPosition(0, 0, 0);

                const animAssets = this._coinAsset.resource.animations;
                if (animAssets && animAssets.length > 0) {
                    model.addComponent('anim', { activate: true, speed: 1 });
                    model.anim.assignAnimation('default', animAssets[0].resource);
                    model.anim.baseLayer.transition('default', 0);
                }

                c.entity.addChild(model);
                c.modelChild = model;
            } catch (err) {
                c.entity.addComponent('render', { type: 'box', castShadows: false, receiveShadows: false });
                c.entity.render.meshInstances[0].material = this._coinMat;
            }
        } else {
            c.entity.addComponent('render', { type: 'box', castShadows: false, receiveShadows: false });
            c.entity.render.meshInstances[0].material = this._coinMat;
        }
    }
}

notifyTallCoinSpawned(tileIndex) {
    // Treat a tall tile's 3-coin drop as if a cluster just fired,
    // so the next coin doesn't appear immediately after.
    this._scheduleNext(tileIndex);
}

spawnFrenzyCoinOnTile(tile, count = 1) {
    if (!tile?.entity) return;
    const tilePos = tile.entity.getPosition();
    const addCount = Math.max(0, Math.floor(Number(count) || 0));
    if (!addCount) return;

    // Stack coins across the platform instead of placing every newly-added
    // Frenzy coin at the center (which made stacked coins overlap invisibly).
    const existing = this.activeCoins.filter(c => c._isFrenzy && c.tile === tile && !c.collected && !c.free);
    const total = existing.length + addCount;
    const offsets = total === 1 ? [0]
        : total === 2 ? [-0.5, 0.5]
        : total === 3 ? [-0.7, 0, 0.7]
        : Array.from({ length: total }, (_, i) => -0.9 + (1.8 / (total - 1)) * i);
    const coinY = tilePos.y + VOIDHOP.TILE.HEIGHT / 2 + VOIDHOP.COIN.HOVER_HEIGHT;

    // Re-space existing coins symmetrically as the stack grows.
    existing.forEach((coin, index) => {
        coin.offsetX = offsets[index];
        coin.entity.setPosition(tilePos.x + coin.offsetX, coinY, tilePos.z);
    });

    for (let i = existing.length; i < total; i++) {
        const c = this._getFree();
        if (!c) return;
        c.free = false;
        c.collected = false;
        c.tile = tile;
        c.offsetX = offsets[i];
        c._isFrenzy = true;
        c._coinSource = 'frenzy';
        c.spinTime = Math.random() * Math.PI * 2;
        c.entity.setPosition(tilePos.x + c.offsetX, coinY, tilePos.z);
        c.entity.setLocalScale(1, 1, 1);
        c.entity.enabled = true;
        this.activeCoins.push(c);
    }
}

// Remove all frenzy coins that haven't been collected yet
despawnFrenzyCoins() {
    for (let i = this.activeCoins.length - 1; i >= 0; i--) {
        const c = this.activeCoins[i];
        if (c._isFrenzy) {
            c.free = true;
            c._isFrenzy = false;
            c.entity.enabled = false;
            this.activeCoins.splice(i, 1);
        }
    }
}

    _buildMaterial() {
        this._coinMat = new pc.StandardMaterial();
        this._coinMat.diffuse = new pc.Color(1.0, 0.85, 0.0);
        this._coinMat.emissive = new pc.Color(1.0, 0.7, 0.0);
        this._coinMat.emissiveIntensity = 1.5;
        this._coinMat.metalness = 0.9;
        this._coinMat.gloss = 0.95;
        this._coinMat.useMetalness = true;
        this._coinMat.update();
    }

_buildPool() {
    for (let i = 0; i < VOIDHOP.COIN.POOL_SIZE; i++) {
        const e = new pc.Entity('coin_' + i);
        this.app.root.addChild(e);

        let modelChild = null;
        if (this.graphics?.models && this._coinAsset && this._coinAsset.resource) {
            try {
// WITH:
const model = this._coinAsset.resource.instantiateRenderEntity();
model.setLocalScale(1.5, 1.5, 1.5);
model.setLocalPosition(0, 0, 0);

// Play the GLB's built-in animation
const animAssets = this._coinAsset.resource.animations;
if (animAssets && animAssets.length > 0) {
    model.addComponent('anim', { activate: true, speed: 1 });
    model.anim.assignAnimation('default', animAssets[0].resource);
    model.anim.baseLayer.transition('default', 0);
}

e.addChild(model);
modelChild = model;
            } catch(err) {
                e.addComponent('render', { type: 'box', castShadows: false, receiveShadows: false });
                e.render.meshInstances[0].material = this._coinMat;
            }
        } else {
            e.addComponent('render', { type: 'box', castShadows: false, receiveShadows: false });
            e.render.meshInstances[0].material = this._coinMat;
        }

        e.enabled = false;
        this.pool.push({
            entity: e,
            modelChild,
            free: true,
            spinTime: Math.random() * Math.PI * 2,
            collected: false,
            tile: null,
            offsetX: 0,
            _coinSource: 'tile',
        });
    }
}

    _getFree() {
        for (let c of this.pool) { if (c.free) return c; }
        return null;
    }

    _scheduleNext(fromTile) {
const spawnDiv = (this._coinSpawnMult || 1);
const gap = Math.max(1, Math.floor((VOIDHOP.COIN_SPAWN.MIN_GAP + Math.floor(this._random() * (VOIDHOP.COIN_SPAWN.MAX_GAP - VOIDHOP.COIN_SPAWN.MIN_GAP + 1))) / spawnDiv));
        this._nextCoinAt = fromTile + gap;

        const clusterGap = VOIDHOP.COIN_SPAWN.CLUSTER_MIN_GAP + Math.floor(this._random() * (VOIDHOP.COIN_SPAWN.CLUSTER_MAX_GAP - VOIDHOP.COIN_SPAWN.CLUSTER_MIN_GAP + 1));
        this._nextClusterAt = fromTile + clusterGap;
    }

    checkSpawn(tileIndex) {
        if (tileIndex === this._nextClusterAt) {
            this._scheduleNext(tileIndex);
            return { hasCoin: true, coinCount: VOIDHOP.COIN_SPAWN.CLUSTER_COUNT };
        }
        if (tileIndex === this._nextCoinAt) {
            this._scheduleNext(tileIndex);
            return { hasCoin: true, coinCount: 1 };
        }
        return { hasCoin: false, coinCount: 0 };
    }

spawnCoinsOnTile(tile, count) {
    const tilePos = tile.entity.getPosition();
    const offsets = count === 1 ? [0] : count === 2 ? [-0.5, 0.5] : [-0.7, 0, 0.7];
    offsets.forEach((ox) => {
        const c = this._getFree();
        if (!c) return;
        c._isFrenzy = false;
        c._coinSource = 'tile';
        c.free = false;
        c.collected = false;
        c.tile = tile;
        c.offsetX = ox;          // fixed X offset relative to tile center
        c.spinTime = Math.random() * Math.PI * 2;
        c.entity.setPosition(
            tilePos.x + ox,
            tilePos.y + VOIDHOP.TILE.HEIGHT / 2 + VOIDHOP.COIN.HOVER_HEIGHT,
            tilePos.z
        );
        c.entity.setLocalScale(1, 1, 1);
        c.entity.enabled = true;
        this.activeCoins.push(c);
    });
}

    update(dt, playerPos, playerLane, onCollect) {
        for (let i = this.activeCoins.length - 1; i >= 0; i--) {
            const c = this.activeCoins[i];
            if (c.collected) continue;

// Sync position from tile — always reconstruct from stored offset, never read entity pos back
if (c.tile && c.tile.entity && c.tile.entity.enabled) {
    const tp = c.tile.entity.getPosition();
    c.entity.setPosition(
        tp.x + c.offsetX,
        tp.y + VOIDHOP.TILE.HEIGHT / 2 + VOIDHOP.COIN.HOVER_HEIGHT,
        tp.z
    );
}

// WITH:
if (!c.modelChild) {
    // Fallback box — still spin manually
    c.spinTime += dt * VOIDHOP.COIN.SPIN_SPEED * (Math.PI / 180);
    c.entity.setEulerAngles(0, -(c.spinTime * 180 / Math.PI), 0);
}


            // Check collection
            const cpos = c.entity.getPosition();
const dx = cpos.x - playerPos.x;
const dy = cpos.y - playerPos.y;
const dz = cpos.z - playerPos.z;
const dist = Math.sqrt(dx*dx + dy*dy + dz*dz);
if (dist < VOIDHOP.COIN.COLLECT_RADIUS) {
    c.collected = true;
    c.free = true;
    c.entity.enabled = false;
    this.activeCoins.splice(i, 1);
    this.effects.coinCollect(cpos);
    this.audio.playCoinCollect();
    if (onCollect) onCollect(c._isFrenzy, c); // frenzy flag plus exact coin/tile context
}
            // Despawn if tile gone
            const pos = c.entity.getPosition();
            if (pos.z > VOIDHOP.TILE.DESPAWN_Z || (c.tile && !c.tile.active)) {
                c.free = true;
                c.entity.enabled = false;
                this.activeCoins.splice(i, 1);
            }
        }
    }

    reset() {
        for (let c of this.activeCoins) {
            c.free = true;
            c.entity.enabled = false;
        }
        this.activeCoins = [];
        this._nextCoinAt = 0;
        this._nextClusterAt = 0;
        this._scheduleNext(0);
    }
    
    despawnCoinsOnTile(tile) {
    for (let i = this.activeCoins.length - 1; i >= 0; i--) {
        const c = this.activeCoins[i];
        if (c.tile === tile) {
            c.free = true;
            c.entity.enabled = false;
            this.activeCoins.splice(i, 1);
        }
    }
}
}