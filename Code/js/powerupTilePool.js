// ── PowerupTilePool ─────────────────────────────────────────────────────────
// Owns PowerupManager's own pooled powerup-tile entities and all GLB/marker
// visual skinning — both for that pool AND for attaching the powerup box
// decoration onto an externally-supplied tile entity (attachPowerupBox is
// called by TileManager with one of its own tiles).
//
// Reads `owner.graphics` live (via getter) so it stays in sync with
// whatever Game assigns to PowerupManager.graphics after construction.

class PowerupTilePool {
    constructor(app, owner, poolSize = 10) {
        this.app     = app;
        this._owner  = owner;
        this._pool   = [];
        this._activePowerupTiles = [];
        this._POOL_SIZE = poolSize;

        this._powerupBoxAsset   = null;
        this._platformTileAsset = null;

        this._buildPool();
    }

    get graphics() { return this._owner?.graphics; }

    // ── Pool ──────────────────────────────────────────────────────────────────

    _buildPool() {
        for (let i = 0; i < this._POOL_SIZE; i++) {
            const e = this._createPowerupTileEntity(i);
            e.enabled = false;
            this._pool.push({ entity: e, active: false, powerupId: null, isPowerup: true });
        }
    }

    _getFromPool() {
        return this._pool.find(p => !p.active) || null;
    }

    _createPowerupTileEntity(idx) {
        const root = new pc.Entity('pu_tile_' + idx);
        this.app.root.addChild(root);

        const body = new pc.Entity('pu_body');
        body.addComponent('render', { type: 'box', castShadows: false, receiveShadows: false });
        const tileMat = new pc.StandardMaterial();
        tileMat.diffuse = new pc.Color(0.05, 0.3, 0.1);
        tileMat.emissive = new pc.Color(0.1, 0.9, 0.3);
        tileMat.emissiveIntensity = 0.5;
        tileMat.metalness = 0.5;
        tileMat.gloss = 0.9;
        tileMat.useMetalness = true;
        tileMat.update();
        body.render.meshInstances[0].material = tileMat;
        body.setLocalScale(VOIDHOP.TILE.WIDTH, VOIDHOP.TILE.HEIGHT, VOIDHOP.TILE.DEPTH);
        root.addChild(body);

        if (this.graphics?.models) {
            const spinBox = new pc.Entity('pu_spinbox');
            spinBox.addComponent('render', { type: 'box', castShadows: false, receiveShadows: false });
            const boxMat = new pc.StandardMaterial();
            boxMat.diffuse = new pc.Color(0.1, 0.1, 0.1);
            boxMat.emissive = new pc.Color(0.8, 0.6, 1.0);
            boxMat.emissiveIntensity = 1.8;
            boxMat.metalness = 0.8;
            boxMat.gloss = 1.0;
            boxMat.useMetalness = true;
            boxMat.update();
            spinBox.render.meshInstances[0].material = boxMat;
            spinBox.setLocalScale(2, 2, 2);
            spinBox.setLocalPosition(0, VOIDHOP.TILE.HEIGHT / 2 + 0.45, 0);
            root.addChild(spinBox);

            const light = new pc.Entity('pu_light');
            light.addComponent('light', {
                type: 'point',
                color: new pc.Color(0.6, 0.4, 1.0),
                intensity: 5.0,
                range: 4.0,
                castShadows: false,
            });
            light.setLocalPosition(0, VOIDHOP.TILE.HEIGHT / 2 + 0.6, 0);
            root.addChild(light);
        } else {
            const marker = new pc.Entity('pu_marker');
            marker.addComponent('render', { type: 'box', castShadows: false, receiveShadows: false });
            const mMat = new pc.StandardMaterial();
            mMat.emissive = new pc.Color(0.8, 0.6, 1.0);
            mMat.emissiveIntensity = 1.5;
            mMat.useLighting = false;
            mMat.update();
            marker.render.meshInstances[0].material = mMat;
            marker.setLocalScale(1.6, 1.6, 1.6);
            marker.setLocalPosition(0, VOIDHOP.TILE.HEIGHT / 2 + 1, 0);
            root.addChild(marker);
        }

        if (this.graphics?.models && this._powerupBoxAsset) {
            this._applyGlbToTile(root, this._powerupBoxAsset);
        }

        return root;
    }

    // ── Attach box decoration to an external tile entity ───────────────────────
    // Called by TileManager with one of its own tile entities — this is the
    // path actually used to decorate a spawned powerup tile in-world.

    attachPowerupBox(tileEntity) {
        this._hidePowerupBox({ entity: tileEntity });
        ['pu_spinbox', 'pu_marker', 'pu_orb_glb', 'pu_light'].forEach(name => {
            const old = tileEntity.findByName(name);
            if (old) old.destroy();
        });

        if (this.graphics?.models) {
            const light = new pc.Entity('pu_light');
            light.addComponent('light', {
                type: 'point',
                color: new pc.Color(0.6, 0.4, 1.0),
                intensity: 5.0,
                range: 4.0,
                castShadows: false,
            });
            light.setLocalPosition(0, VOIDHOP.TILE.HEIGHT / 2 + 0.6, 0);
            tileEntity.addChild(light);

            if (this._powerupBoxAsset) {
                this._applyGlbToTile(tileEntity, this._powerupBoxAsset);
            }
        } else {
            const marker = new pc.Entity('pu_marker');
            marker.addComponent('render', { type: 'box', castShadows: false, receiveShadows: false });
            const mMat = new pc.StandardMaterial();
            mMat.emissive = new pc.Color(0.8, 0.6, 1.0);
            mMat.emissiveIntensity = 1.5;
            mMat.useLighting = false;
            mMat.update();
            marker.render.meshInstances[0].material = mMat;
            marker.setLocalScale(1.6, 1.6, 1.6);
            marker.setLocalPosition(0, VOIDHOP.TILE.HEIGHT / 2 + 1, 0);
            tileEntity.addChild(marker);
        }
    }

    _hidePowerupBox(p) {
        ['pu_spinbox', 'pu_marker', 'pu_orb_glb', 'pu_orb_pivot', 'pu_light'].forEach(name => {
            const child = p.entity.findByName(name);
            if (child) child.enabled = false;
        });
    }

    // ── Asset skinning ───────────────────────────────────────────────────────

    setPlatformAsset(asset) {
        if (!this.graphics?.models) return;
        this._platformTileAsset = asset;
        for (const p of this._pool) {
            this._applyPlatformGlbToPowerupTile(p.entity);
        }
    }

    _applyPlatformGlbToPowerupTile(rootEntity) {
        if (!this._platformTileAsset || !this.graphics?.models) return;

        const existing = rootEntity.findByName('pu_platform_glb');
        if (existing) existing.destroy();

        const glbRoot = this._platformTileAsset.resource.instantiateRenderEntity();
        glbRoot.name  = 'pu_platform_glb';
        glbRoot.setLocalScale(
            VOIDHOP.TILE.WIDTH  / 5,
            VOIDHOP.TILE.HEIGHT / 0.5,
            VOIDHOP.TILE.DEPTH  / 5
        );

        const rotations = [90, 180, 270];
        glbRoot.setLocalEulerAngles(0, rotations[Math.floor(Math.random() * rotations.length)], 0);

        rootEntity.addChild(glbRoot);
    }

    setPowerupBoxAsset(asset) {
        if (!asset || !asset.resource) return;
        this._powerupBoxAsset = asset;

        if (!this.graphics?.models) return;

        this._pool.forEach(p => {
            this._applyGlbToTile(p.entity, asset);
        });
    }

    _applyGlbToTile(rootEntity, asset) {
        if (!asset || !asset.resource) return;

        ['pu_spinbox', 'pu_marker', 'pu_orb_glb', 'pu_orb_pivot'].forEach(name => {
            const old = rootEntity.findByName(name);
            if (old) old.destroy();
        });

        const pivot = new pc.Entity('pu_orb_pivot');
        rootEntity.addChild(pivot);
        pivot.setLocalPosition(0, VOIDHOP.TILE.HEIGHT / 2 + 1, 0);

        const glbEntity = asset.resource.instantiateRenderEntity();
        glbEntity.name = 'pu_orb_glb';
        glbEntity.setLocalScale(0.6, 0.6, 0.6);
        glbEntity.setLocalPosition(0, 0, 0);
        pivot.addChild(glbEntity);

        if (asset.resource.animations && asset.resource.animations.length > 0) {
            glbEntity.addComponent('anim', { activate: true });
            glbEntity.anim.assignAnimation('clip', asset.resource.animations[0].resource);
            glbEntity.anim.playing = true;
        }
    }

    refreshModelVisuals() {
        for (const p of this._pool) {
            const root = p.entity;

            ['pu_spinbox', 'pu_marker', 'pu_light', 'pu_orb_glb', 'pu_orb_pivot', 'pu_platform_glb'].forEach(name => {
                const old = root.findByName(name);
                if (old) old.destroy();
            });

            if (this.graphics?.models) {
                const spinBox = new pc.Entity('pu_spinbox');
                spinBox.addComponent('render', { type: 'box', castShadows: false, receiveShadows: false });
                const boxMat = new pc.StandardMaterial();
                boxMat.diffuse = new pc.Color(0.1, 0.1, 0.1);
                boxMat.emissive = new pc.Color(0.8, 0.6, 1.0);
                boxMat.emissiveIntensity = 1.8;
                boxMat.metalness = 0.8;
                boxMat.gloss = 1.0;
                boxMat.useMetalness = true;
                boxMat.update();
                spinBox.render.meshInstances[0].material = boxMat;
                spinBox.setLocalScale(2, 2, 2);
                spinBox.setLocalPosition(0, VOIDHOP.TILE.HEIGHT / 2 + 0.45, 0);
                root.addChild(spinBox);

                const light = new pc.Entity('pu_light');
                light.addComponent('light', {
                    type: 'point',
                    color: new pc.Color(0.6, 0.4, 1.0),
                    intensity: 5.0,
                    range: 4.0,
                    castShadows: false,
                });
                light.setLocalPosition(0, VOIDHOP.TILE.HEIGHT / 2 + 0.6, 0);
                root.addChild(light);

                if (this._powerupBoxAsset) this._applyGlbToTile(root, this._powerupBoxAsset);
                if (this._platformTileAsset) this._applyPlatformGlbToPowerupTile(root);
            } else {
                const marker = new pc.Entity('pu_marker');
                marker.addComponent('render', { type: 'box', castShadows: false, receiveShadows: false });
                const mMat = new pc.StandardMaterial();
                mMat.emissive = new pc.Color(0.8, 0.6, 1.0);
                mMat.emissiveIntensity = 1.5;
                mMat.useLighting = false;
                mMat.update();
                marker.render.meshInstances[0].material = mMat;
                marker.setLocalScale(1.6, 1.6, 1.6);
                marker.setLocalPosition(0, VOIDHOP.TILE.HEIGHT / 2 + 1, 0);
                root.addChild(marker);
            }
        }
    }

    // ── Recycle (NEW — fixes a missing method, see note below) ─────────────────

    recycle(p) {
        if (!p) return;
        ['pu_spinbox', 'pu_marker', 'pu_orb_glb', 'pu_orb_pivot', 'pu_light'].forEach(name => {
            const child = p.entity.findByName(name);
            if (child) child.enabled = true;
        });
        p.entity.enabled  = false;
        p.active     = false;
        p.powerupId  = null;
    }

    _hexToColor(hex) {
        const r = parseInt(hex.slice(1,3),16)/255;
        const g = parseInt(hex.slice(3,5),16)/255;
        const b = parseInt(hex.slice(5,7),16)/255;
        return new pc.Color(r, g, b);
    }

    destroy() {
        this._pool.forEach(p => { try { p.entity.destroy(); } catch(e){} });
        this._pool = [];
        this._activePowerupTiles = [];
    }
}