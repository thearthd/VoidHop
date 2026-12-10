// gameScene.js — Scene setup, graphics, camera, lighting, stars
// Mixed into Game via Object.assign(Game.prototype, GameSceneMixin)

const GameSceneMixin = {

    _setupLighting() {
        this.app.scene.ambientLight = new pc.Color(0.22, 0.16, 0.34); // cool violet fill keeps the void dark without crushing silhouettes

        if (this.graphics.rimLight) {
            const rim = new pc.Entity('rim_light');
            rim.addComponent('light', {
                type: 'directional',
                color: new pc.Color(0.55, 0.45, 0.8),
                intensity: 0.18,
                castShadows: false,
            });
            rim.setEulerAngles(-40, 150, 0);
            this.app.root.addChild(rim);
            this._entities.push(rim);
            this._lights.push(rim);
        }
    },

    _setupCamera() {
        this._camera = new pc.Entity('camera');
        this._camera.addComponent('camera', {
            fov: this.saveData?.cameraFov ?? VOIDHOP.CAMERA.FOV,
            nearClip: 0.1,
            farClip: 80,
            clearColor: new pc.Color(0, 0, 0, 0),
        });
        this._camera.setPosition(
            VOIDHOP.CAMERA.OFFSET_X,
            this.saveData?.cameraHeight ?? VOIDHOP.CAMERA.OFFSET_Y,
            VOIDHOP.CAMERA.OFFSET_Z
        );
        this._camera.setEulerAngles(this.saveData?.camAngle ?? VOIDHOP.CAMERA.CAM_ANGLE, 0, 0);
        this.app.root.addChild(this._camera);
        this._entities.push(this._camera);

        this._cameraFrame = null;
        if (this.graphics.cameraFrame && typeof pc.CameraFrame !== 'undefined') {
            this._cameraFrame = new pc.CameraFrame(this.app, this._camera.camera);
        }
    },

    _setupSkybox() {
        if (this.graphics.fog) {
            if (this.app.scene.fog) {
                this.app.scene.fog.type    = pc.FOG_LINEAR;
                this.app.scene.fog.color   = new pc.Color(0.012, 0.003, 0.03);
                this.app.scene.fog.start   = 15;
                this.app.scene.fog.end     = 66;
                this.app.scene.fog.density = 0.02;
            }
            this.app.scene.skyboxIntensity = 0;
            if (this._camera?.camera && 'fog' in this._camera.camera) {
                this._camera.camera.fog = null;
            }
        } else if (this.app.scene.fog) {
            this.app.scene.fog.type = pc.FOG_NONE;
        }

        if (this.graphics.skybox) {
            const { box, bgMat, updateFn } = SceneUtils.createSkyboxBox(this.app, this._camera);
            this._entities.push(box);
            this._skyboxBox = box;
            this._bgMat = bgMat;
            this._skyboxUpdateFn = updateFn;
            this.app.on('update', this._skyboxUpdateFn);

            if (this._skyboxTexAsset) {
                SceneUtils.applySkyboxTexture(bgMat, this._skyboxTexAsset, box);
            } else {
                console.warn('Skybox asset not preloaded — falling back to flat material');
            }
        }
    },

    _setupStars() {
        const stars = SceneUtils.spawnStars(this.app, {
            count: 240, spread: 72, yOffset: 5, zMin: -8, zRange: 92, sizeMin: 0.018, sizeMax: 0.075,
        });
        for (const s of stars) {
            this._entities.push(s.entity);
            this._stars.push(s);
        }
        this._starUpdateIdx = 0;
    },

    _applyBloom() {
        if (!this._cameraFrame) return;
        this._cameraFrame.bloom.enabled   = true;
        this._cameraFrame.bloom.intensity = 0.16;
        this._cameraFrame.bloom.blurLevel = 1;
        this._cameraFrame.update();
    },

    _applyVignette()       { SceneUtils.applyVignette(this._cameraFrame); },
    _applyColorGrading()   { SceneUtils.applyColorGrading(this._cameraFrame); },
    _applyTAA()            { SceneUtils.applyTAA(this._cameraFrame); },
    _applyFringing(amount) { SceneUtils.applyFringing(this._cameraFrame, amount ?? 0.3); },

    _updateSpeedVignette() {
        if (!this._cameraFrame) return;
        const t = Math.min((this.speed - VOIDHOP.SPEED.BASE) / 60, 1.0);
        this._cameraFrame.vignette.intensity = 0.3 + t * 0.5;
        this._cameraFrame.update();
    },

    _updateStars(dt) {
        const batchSize = 30;
        if (!this._starUpdateIdx) this._starUpdateIdx = 0;
        const end = Math.min(this._starUpdateIdx + batchSize, this._stars.length);
        for (let i = this._starUpdateIdx; i < end; i++) {
            const s = this._stars[i];
            s.twinkle += dt * s.speed * (batchSize / this._stars.length) * 6;
            s.mat.emissiveIntensity = (Math.sin(s.twinkle) * 0.5 + 0.8) * 1.5;
            s.mat.update();
        }
        this._starUpdateIdx = end >= this._stars.length ? 0 : end;
    },

    // Rebuild only the visual environment. Player, tiles, pickups, score,
    // timers, and the current run remain intact.
    applyGraphicsSettings() {
        if (!this.app || !this.alive) return;

        if (this._skyboxUpdateFn) {
            this.app.off('update', this._skyboxUpdateFn);
            this._skyboxUpdateFn = null;
        }

        // CameraFrame and materials are independent GPU resources; destroying
        // their entities alone does not release them.
        try { this._cameraFrame?.destroy?.(); } catch (e) {}
        try { this._bgMat?.destroy?.(); } catch (e) {}
        for (const star of this._stars || []) {
            try { star.mat?.destroy?.(); } catch (e) {}
        }

        this._entities.destroyAll();
        this._lights = [];
        this._stars = [];
        this._starUpdateIdx = 0;
        this._skybox = null;
        this._skyboxBox = null;
        this._bgMat = null;
        this._camera = null;
        this._cameraFrame = null;

        this.graphics = this.saveData?.graphics || this.graphics || {};
        this.lowDetail = this.saveData?.lowDetail ?? this.lowDetail;

        this._setupLighting();
        this._setupCamera();
        this._setupSkybox();
        this._applyBloom();
        if (this.graphics.stars) this._setupStars();

        if (this.effects) {
            this.effects.graphics = this.graphics;
            this.effects.setLowDetail(this.lowDetail);
            this.effects.setParticlesEnabled(this.graphics.particles);
            this.effects.setModelsEnabled(this.graphics.models);
        }

        if (this.tileManager) {
            this.tileManager.graphics = this.graphics;
            this.tileManager.lowDetail = this.lowDetail;
            this.tileManager.refreshModelVisuals?.();
        }
        if (this.coinManager) {
            this.coinManager.graphics = this.graphics;
            this.coinManager.lowDetail = this.lowDetail;
            this.coinManager.refreshModelVisuals?.();
        }
        if (this.powerupManager) {
            this.powerupManager.graphics = this.graphics;
            this.powerupManager.lowDetail = this.lowDetail;
            this.powerupManager.refreshModelVisuals?.();
        }
    },

};
