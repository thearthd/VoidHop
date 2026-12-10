// sceneUtils.js — Shared scene-building utilities used by both Game and Menu

const SceneUtils = {

    /**
     * Creates and attaches a background skybox box entity.
     * Returns { box, bgMat, updateFn } where updateFn must be registered
     * with app.on('update', ...) to track the camera.
     *
     * @param {pc.Application} app
     * @param {pc.Entity} camera - entity to track (box follows this each frame)
     * @param {object} opts
     * @param {number[]} [opts.scale]  - [x, y, z] local scale, default [150, 100, 75]
     * @param {string}  [opts.name]   - entity name, default 'bg_box'
     * @returns {{ box: pc.Entity, bgMat: pc.StandardMaterial, updateFn: Function }}
     */
    createSkyboxBox(app, camera, opts = {}) {
        const scale = opts.scale || [150, 100, 75];
        const name  = opts.name  || 'bg_box';

        const box = new pc.Entity(name);
        box.addComponent('model', { type: 'box' });
        box.setLocalScale(...scale);
        box.setPosition(0, 0, 0);
        app.root.addChild(box);

        const bgMat = new pc.StandardMaterial();
        bgMat.useLighting = false;
        bgMat.depthWrite  = false;
        bgMat.cull        = pc.CULLFACE_FRONT;
        bgMat.emissive    = new pc.Color(1, 1, 1);
        bgMat.update();

        const applyMat = () => {
            if (box.model && box.model.meshInstances) {
                for (const mi of box.model.meshInstances) {
                    mi.material      = bgMat;
                    mi.castShadow    = false;
                    mi.receiveShadow = false;
                    mi.drawOrder     = -1000;
                }
                bgMat.update();
            }
        };
        applyMat();
        app.once('update', applyMat);

        const updateFn = () => {
            if (camera) {
                const p = camera.getPosition();
                box.setPosition(p.x, p.y, p.z);
            }
        };

        return { box, bgMat, updateFn };
    },

    /**
     * Applies a skybox texture asset to a material created by createSkyboxBox.
     *
     * @param {pc.StandardMaterial} bgMat
     * @param {pc.Asset} asset - loaded texture asset
     * @param {pc.Entity} box  - the skybox box entity (to re-assign material)
     */
    applySkyboxTexture(bgMat, asset, box) {
        if (!asset || !asset.resource) {
            console.warn('SceneUtils: Skybox texture missing');
            return;
        }
        const tex = asset.resource;
        tex.minFilter = pc.FILTER_LINEAR;
        tex.magFilter = pc.FILTER_LINEAR;
        tex.addressU  = pc.ADDRESS_CLAMP_TO_EDGE;
        tex.addressV  = pc.ADDRESS_CLAMP_TO_EDGE;
        bgMat.diffuseMap        = tex;
        bgMat.emissiveMap       = tex;
        bgMat.emissiveIntensity = 1.0;
        bgMat.update();
        if (box && box.model && box.model.meshInstances) {
            for (const mi of box.model.meshInstances) mi.material = bgMat;
        }
    },

    /**
     * Spawns additive-blended star/particle spheres and returns an array of
     * star descriptors: { entity, mat, twinkle, speed }.
     *
     * @param {pc.Application} app
     * @param {object} opts
     * @param {number} [opts.count]    - number of stars, default 180
     * @param {number} [opts.spread]   - XY spread half-width, default 60
     * @param {number} [opts.yOffset]  - Y centre offset, default 5
     * @param {number} [opts.zMin]     - min Z (negative = behind), default -5
     * @param {number} [opts.zRange]   - Z depth range, default 80
     * @param {number} [opts.sizeMin]  - min scale, default 0.02
     * @param {number} [opts.sizeMax]  - max additional scale, default 0.08
     * @returns {Array<{entity:pc.Entity, mat:pc.StandardMaterial, twinkle:number, speed:number}>}
     */
    spawnStars(app, opts = {}) {
        const count   = opts.count   ?? 180;
        const spread  = opts.spread  ?? 60;
        const yOffset = opts.yOffset ?? 5;
        const zMin    = opts.zMin    ?? -5;
        const zRange  = opts.zRange  ?? 80;
        const sizeMin = opts.sizeMin ?? 0.02;
        const sizeVar = opts.sizeMax ?? 0.08;

        const stars = [];
        for (let i = 0; i < count; i++) {
            const star = new pc.Entity('star_' + i);
            star.addComponent('render', { type: 'sphere', castShadows: false, receiveShadows: false });

            const mat = new pc.StandardMaterial();
            mat.emissive          = new pc.Color(1, 1, 1);
            mat.emissiveIntensity = Math.random() * 1.5 + 0.5;
            mat.useLighting       = false;
            mat.blendType         = pc.BLEND_ADDITIVE;
            mat.depthWrite        = false;
            mat.update();
            star.render.meshInstances[0].material = mat;

            const s = Math.random() * sizeVar + sizeMin;
            star.setLocalScale(s, s, s);
            star.setPosition(
                (Math.random() - 0.5) * spread * 2,
                (Math.random() - 0.5) * (spread * 0.83) + yOffset,
                Math.random() * -zRange + zMin
            );
            app.root.addChild(star);

            stars.push({
                entity:  star,
                mat,
                baseZ:   star.getPosition().z,
                twinkle: Math.random() * Math.PI * 2,
                speed:   Math.random() * 0.5 + 0.2,
            });
        }
        return stars;
    },

    /**
     * Sets up a pc.CameraFrame with bloom on a camera entity.
     * Returns the CameraFrame instance, or null if unavailable.
     *
     * @param {pc.Application} app
     * @param {pc.Entity} cameraEntity
     * @param {object} [opts]
     * @param {boolean} [opts.enabled]    - default true
     * @param {number}  [opts.intensity]  - default 0.1
     * @param {number}  [opts.blurLevel]  - default 1
     * @returns {pc.CameraFrame|null}
     */
    setupCameraFrame(app, cameraEntity, opts = {}) {
        if (typeof pc.CameraFrame === 'undefined') return null;
        try {
            const frame = new pc.CameraFrame(app, cameraEntity.camera);
            frame.bloom.enabled   = opts.enabled   ?? true;
            frame.bloom.intensity = opts.intensity  ?? 0.1;
            frame.bloom.blurLevel = opts.blurLevel  ?? 1;
            frame.update();
            return frame;
        } catch (e) {
            console.warn('SceneUtils: CameraFrame unavailable', e);
            return null;
        }
    },

    /**
     * Applies vignette settings to an existing CameraFrame.
     *
     * @param {pc.CameraFrame} cameraFrame
     * @param {object} [opts]
     */
    applyVignette(cameraFrame, opts = {}) {
        if (!cameraFrame) return;
        cameraFrame.vignette.enabled   = true;
        cameraFrame.vignette.intensity = opts.intensity  ?? 0.5;
        cameraFrame.vignette.inner     = opts.inner      ?? 0.5;
        cameraFrame.vignette.outer     = opts.outer      ?? 1.0;
        cameraFrame.vignette.curvature = opts.curvature  ?? 0.5;
        cameraFrame.update();
    },

    /**
     * Applies color grading settings to an existing CameraFrame.
     *
     * @param {pc.CameraFrame} cameraFrame
     * @param {object} [opts]
     */
    applyColorGrading(cameraFrame, opts = {}) {
        if (!cameraFrame) return;
        cameraFrame.grading.enabled    = true;
        cameraFrame.grading.saturation = opts.saturation ?? 1.4;
        cameraFrame.grading.contrast   = opts.contrast   ?? 1.1;
        cameraFrame.grading.brightness = opts.brightness ?? 1.0;
        cameraFrame.update();
    },

    /**
     * Applies TAA settings to an existing CameraFrame.
     *
     * @param {pc.CameraFrame} cameraFrame
     * @param {object} [opts]
     */
    applyTAA(cameraFrame, opts = {}) {
        if (!cameraFrame) return;
        cameraFrame.taa.enabled = true;
        cameraFrame.taa.jitter  = opts.jitter ?? 1.0;
        cameraFrame.update();
    },

    /**
     * Applies chromatic fringing to an existing CameraFrame.
     *
     * @param {pc.CameraFrame} cameraFrame
     * @param {number} [amount=0.3]
     */
    applyFringing(cameraFrame, amount = 0.3) {
        if (!cameraFrame) return;
        cameraFrame.fringing.enabled   = true;
        cameraFrame.fringing.intensity = amount;
        cameraFrame.update();
    },

};
