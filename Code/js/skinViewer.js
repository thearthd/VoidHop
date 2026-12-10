// skinViewer.js — Reusable 3D model viewer for VoidHop
//
// ─── Public API ───────────────────────────────────────────────────────────────
//
//   SkinViewer.initPanel(canvasId, options)
//     Sets up an inline viewer on an existing <canvas>.
//     Returns { load(item), clear(), destroy() }.
//
//   SkinViewer.openFullscreen(item, options)
//     Opens a fullscreen overlay. Tile bundles automatically get the platform
//     switcher in the overlay footer.
//
// ─── Item shape ───────────────────────────────────────────────────────────────
//   { name, model, ringModel, tiles }
//   model     — URL to a .glb (ball skin, or a specific platform tile)
//   ringModel — optional companion GLB (e.g. Saturn Ball's rings)
//   tiles     — { platform, platform2, powerupPlatform, coinPlatform }
//             each: { tileUrl, tileColor }
//
// ─── Options (both functions) ─────────────────────────────────────────────────
//   zoom          — initial camera distance              (default 3.5)
//   minZoom       — closest zoom allowed                 (default 0.8)
//   maxZoom       — furthest zoom allowed                (default 8)
//   fov           — camera field of view in degrees      (default 45)
//   defaultRotX   — starting pitch in degrees            (default 15)
//   defaultRotY   — starting yaw in degrees              (default -20)
//   returnSpeed   — spring strength for snap-back 0–1   (default 0.06)
//   dragSmoothing — inertia on drag 0 (instant)–1 (max) (default 0.18)
//   maxAngleX     — max pitch offset from default °      (default 180)
//   maxAngleY     — max yaw  offset from default °       (default 180)
//
// ─── initPanel-only options ──────────────────────────────────────────────────
//   width / height          — canvas resolution  (default 400 × 350)
//   switcherContainerId     — element to append platform switcher to
//                             (default 'viewer-info')
//
// ─── openFullscreen-only options ─────────────────────────────────────────────
//   onClose  — callback fired when overlay closes
//
// ─────────────────────────────────────────────────────────────────────────────

const SkinViewer = (() => {

    let activeFullscreenClose = null;

    const PLATFORM_TABS = [
        { key: 'platform',        label: 'Platform 1' },
        { key: 'platform2',       label: 'Platform 2' },
        { key: 'powerupPlatform', label: 'Powerup Platform' },
        { key: 'coinPlatform',    label: 'Triple Coin Platform' },
    ];

    // ── Helpers ──────────────────────────────────────────────────────────────

    function _clearPivot(pivot) {
        if (!pivot) return;
        pivot._voidHopPreviewToken = (pivot._voidHopPreviewToken || 0) + 1;
        [...pivot.children].forEach(child => {
            try { pivot.removeChild(child); } catch (e) {}
            try { child.destroy(); }          catch (e) {}
        });
    }

    // All surfaces pass catalog items through this resolver. Item-specific
    // preview data stays in SKINS/ASSET_URLS; rendering behavior stays here.
    function _resolvePreviewItem(item = {}) {
        const resolved = { ...item };
        let type = String(resolved.type || resolved.itemType || '').toLowerCase();
        const id = String(resolved.id || resolved.itemId || '');
        if (!type && typeof SKINS !== 'undefined') {
            if (SKINS.getBallSkin(id)) type = 'ball_skin';
            else if (SKINS.getMenuSong(id)) type = 'menu_song';
            else if (SKINS.getTileBundle(id)) type = 'tile_bundle';
        }
        if (!type && /^(coin|coins)$/i.test(id)) type = 'coins';
        if (!type && /^(fragment|fragments)$/i.test(id)) type = 'fragments';
        resolved.type = type;

        if (type === 'ball_skin' && !resolved.model && typeof SKINS !== 'undefined') {
            const skin = SKINS.getBallSkin(id);
            if (skin) Object.assign(resolved, skin);
        } else if (type === 'menu_song' || type === 'song') {
            const song = typeof SKINS !== 'undefined' ? SKINS.getMenuSong(id) : null;
            resolved.image = resolved.image || resolved.previewImage || song?.image || null;
        } else if (type === 'fragments' || type === 'fragment') {
            resolved.model = resolved.model || ASSET_URLS.fragment;
            resolved.viewerRotation = resolved.viewerRotation || { x: 0, y: 0, z: 0 };
        } else if (type === 'coins' || type === 'coin') {
            resolved.model = resolved.model || ASSET_URLS.coin;
            // Coin GLBs are authored as upright, front-facing models. Keep the
            // model's local front toward the camera instead of relying on a
            // surface-specific camera/pivot adjustment.
            resolved.viewerRotation = resolved.viewerRotation || { x: 0, y: 0, z: 0 };
        } else if (type === 'tile_bundle' && !resolved.tiles && typeof SKINS !== 'undefined') {
            const bundle = SKINS.getTileBundle(id);
            if (bundle) Object.assign(resolved, bundle);
        }

        return resolved;
    }

    function _itemRotation(item) {
        const value = item?.viewerRotation || item?.rotation || null;
        if (Array.isArray(value)) {
            return { x: Number(value[0]) || 0, y: Number(value[1]) || 0, z: Number(value[2]) || 0 };
        }
        return {
            x: Number(value?.x) || 0,
            y: Number(value?.y) || 0,
            z: Number(value?.z) || 0,
        };
    }

    function _imageRotation(item) {
        return (item?.viewerRotation || item?.rotation)
            ? _itemRotation(item)
            : { x: 0, y: 90, z: 0 };
    }

    function _loadImagePlane(scene, imageUrl, rotation = { x: 0, y: 90, z: 0 }) {
        if (!scene) return Promise.reject(new Error('The preview scene is not available.'));
        if (!imageUrl) return Promise.reject(new Error('No preview image was provided.'));

        return VoidHopResourceCache.preloadImages([imageUrl]).then(results => {
            const img = results?.[0]?.image;
            if (!img || !img.naturalWidth) throw new Error(`Image preview could not be prepared: ${imageUrl}`);
            if (!scene.pivot) throw new Error('The preview scene was closed while the image loaded.');
            _clearPivot(scene.pivot);

            const entity = new pc.Entity('image-plane');
            entity.addComponent('render', { type: 'plane' });
            scene.pivot.addChild(entity);
            entity.setLocalScale(1.6, 1, 1.6);
            entity.setLocalEulerAngles(rotation.x, rotation.y, rotation.z);

            const texture = new pc.Texture(scene.app.graphicsDevice);
            texture.setSource(img);
            const mat = new pc.StandardMaterial();
            mat.diffuseMap = texture;
            mat.emissiveMap = texture;
            mat.emissive = new pc.Color(1, 1, 1);
            mat.useLighting = false;
            // Song artwork is a flat 2D card; it must remain visible when the
            // player rotates the viewer past 90 degrees to inspect its reverse.
            mat.cull = pc.CULLFACE_NONE;
            mat.twoSidedLighting = true;
            mat.update();
            if (entity.render) entity.render.meshInstances[0].material = mat;
            return true;
        });
    }

    function _loadModel(app, pivot, url, scale, onFallback, sharedToken = null, rotation = null) {
        if (!url || !pivot) { if (onFallback) onFallback(); return Promise.resolve(null); }
        // Composite previews (e.g. Saturn ball + rings) share one token. A
        // second model must not invalidate the first model's still-pending load.
        const token = sharedToken == null
            ? (pivot._voidHopPreviewToken || 0) + 1
            : sharedToken;
        if (sharedToken == null) pivot._voidHopPreviewToken = token;

        return VoidHopResourceCache.loadPcAsset(app, 'container', url).then(asset => {
            if (pivot._voidHopPreviewToken !== token) return asset;
            try {
                if (!asset?.resource) throw new Error(`Loaded model has no render resource: ${url}`);
                const model = asset.resource.instantiateRenderEntity();
                if (!model) throw new Error(`Could not instantiate model: ${url}`);
                model.setLocalScale(scale, scale, scale);
                if (rotation) model.setLocalEulerAngles(rotation.x, rotation.y, rotation.z);
                pivot.addChild(model);
            } catch (error) {
                const wrapped = new Error(`3D preview could not be prepared: ${error?.message || error}`);
                wrapped.cause = error;
                throw wrapped;
            }
            return asset;
        }).catch(error => {
            console.warn('[SkinViewer] Required preview model failed after retries:', url, error);
            throw error;
        });
    }

    function _loadItemModels(app, pivot, item, scale) {
        if (!pivot) return Promise.resolve([]);
        _clearPivot(pivot);
        const token = pivot._voidHopPreviewToken || 0;
        const tasks = [];
        const rotation = _itemRotation(item);

        if (item && item.model) {
            tasks.push(_loadModel(
                app, pivot, item.model, scale,
                () => _addFallbackSphere(app, pivot, scale), token, rotation
            ));
        } else {
            _addFallbackSphere(app, pivot, scale);
        }

        if (item && item.ringModel) {
            tasks.push(_loadModel(app, pivot, item.ringModel, scale, () => {}, token, rotation));
        }
        return Promise.all(tasks);
    }

function _addFallbackSphere(app, pivot, scale = 0.9) {
    const sphere = new pc.Entity('sv_fallback');
    sphere.addComponent('render', { type: 'sphere', castShadows: false });
    const mat = new pc.StandardMaterial();
    mat.diffuse = new pc.Color(0.4, 0.2, 0.8);
    mat.emissive = new pc.Color(0.2, 0.1, 0.4);
    mat.useLighting = false;
    mat.cull = pc.CULLFACE_NONE;
    mat.update();
    sphere.render.meshInstances[0].material = mat;
    sphere.setLocalScale(scale, scale, scale);
    pivot.addChild(sphere);
}

    // ── Platform switcher UI ─────────────────────────────────────────────────
    // containerId  — element to append into
    // tiles        — bundle.tiles object
    // onSelect(key, tileData) — called when a tab is clicked

    function _buildSwitcher(containerId, tiles, onSelect) {
        const prev = document.getElementById('sv-platform-switcher');
        if (prev) prev.remove();
        if (!tiles) return;

        const switcher = document.createElement('div');
        switcher.id = 'sv-platform-switcher';
        switcher.className = 'vh-tabs viewer-switcher';

        PLATFORM_TABS.forEach(({ key, label }) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'vh-tab';
            btn.textContent = label;
            btn.dataset.key = key;
            btn.onclick = () => {
                switcher.querySelectorAll('button').forEach(b => b.classList.toggle('is-active', b === btn));
                onSelect(key, tiles[key]);
            };
            switcher.appendChild(btn);
        });

        const container = document.getElementById(containerId);
        if (container) container.appendChild(switcher);

        // Auto-select first tab
        switcher.querySelector('button')?.click();
    }


    function _buildScene(canvas, opts = {}) {
        const width         = opts.width       || canvas.width  || 400;
        const height        = opts.height      || canvas.height || 350;
        const fov           = opts.fov         ?? 45;
        const initZoom      = opts.zoom        ?? 15;
        const minZoom       = opts.minZoom     ?? 0.1;
        const maxZoom       = opts.maxZoom     ?? 30;
        const defaultRotX   = opts.defaultRotX ?? 90;   // degrees, pitch
        const defaultRotY   = opts.defaultRotY ?? 0;  // degrees, yaw
        const defaultRotZ = opts.defaultRotZ ?? -90;
        const returnSpeed   = opts.returnSpeed ?? 0.03; // spring 0–1
        const dragSmoothing = opts.dragSmoothing ?? 0.1; // inertia 0–1
        const maxAngleX     = opts.maxAngleX   ?? 180;
        const maxAngleY     = opts.maxAngleY   ?? 180;

        // ── PlayCanvas app ────────────────────────────────────────────────────
        const app = new pc.Application(canvas, {
            graphicsDeviceOptions: {
                antialias: opts.antialias ?? true,
                alpha: opts.alpha ?? false,
                preserveDrawingBuffer: true,
            },
            mouse:    new pc.Mouse(canvas),
            keyboard: new pc.Keyboard(window),
        });

        if (opts.fillWindow) {
            app.setCanvasFillMode(pc.FILLMODE_FILL_WINDOW);
            app.setCanvasResolution(pc.RESOLUTION_AUTO);
        } else {
            app.setCanvasFillMode(pc.FILLMODE_NONE);
            app.setCanvasResolution(pc.RESOLUTION_FIXED, width, height);
        }

        app.start();
        app.scene.ambientLight = new pc.Color(1, 1, 1);

        // ── Camera ────────────────────────────────────────────────────────────
        const cam = new pc.Entity('sv_cam');
        cam.addComponent('camera', {
            fov,
            clearColor: opts.alpha ? new pc.Color(0, 0, 0, 0) : new pc.Color(0.03, 0.01, 0.08),
            nearClip: 0.1,
            farClip: 100,
        });
        app.root.addChild(cam);

// ── Lights ────────────────────────────────────────────────────────────
const kl = new pc.Entity('sv_kl');
kl.addComponent('light', {
    type: 'directional',
    color: new pc.Color(1.0, 1.0, 1.0),
    intensity: 2.2,
    castShadows: false,
});
kl.setEulerAngles(45, -30, 0);
app.root.addChild(kl);



        // ── Pivot ─────────────────────────────────────────────────────────────
        const pivot = new pc.Entity('sv_pivot');
        app.root.addChild(pivot);

// ── Rotation state ────────────────────────────────────────────────────
let quatDefault = new pc.Quat();
quatDefault.setFromEulerAngles(defaultRotX, defaultRotY, defaultRotZ);
let quatCurrent = new pc.Quat().copy(quatDefault);
let quatTarget  = new pc.Quat().copy(quatDefault);
let totalYaw    = 0;  // accumulated degrees from default
let totalPitch  = 0;
let velYaw      = 0;
let velPitch    = 0;
let isDragging  = false;
let lastX = 0, lastY = 0;
let currentZoom = initZoom;

function _applyDrag(dx, dy) {
    velYaw   = velYaw   * dragSmoothing + dx * (1 - dragSmoothing) * 0.4;
    velPitch = velPitch * dragSmoothing + dy * (1 - dragSmoothing) * 0.4;

    totalYaw   = Math.max(-maxAngleY / 0.573, Math.min(maxAngleY / 0.573, totalYaw   + velYaw));
    totalPitch = Math.max(-maxAngleX / 0.573, Math.min(maxAngleX / 0.573, totalPitch + velPitch));

    // Yaw around world UP, pitch around world RIGHT — but apply yaw first,
    // then pitch in the already-yawed space by premultiplying qX before qY
    const qY = new pc.Quat().setFromAxisAngle(pc.Vec3.UP,    totalYaw   * 0.6);
    const qX = new pc.Quat().setFromAxisAngle(pc.Vec3.RIGHT, totalPitch * 0.6);

    // qY first, then qX in that local space — pitch always follows yaw
    const combined = new pc.Quat().mul2(qY, qX);
    quatTarget.mul2(combined, quatDefault);
}

        // ── Input handlers ────────────────────────────────────────────────────

const onMouseDown = e => {
    isDragging = true;
    lastX = e.clientX; lastY = e.clientY;
    velYaw = 0; velPitch = 0;
};
const onMouseUp = () => { isDragging = false; };
const onMouseMove = e => {
    if (!isDragging) return;
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    lastX = e.clientX; lastY = e.clientY;
    _applyDrag(dx, dy);
};
        const onWheel = e => {
            currentZoom += e.deltaY * 0.003;
            currentZoom = Math.max(minZoom, Math.min(maxZoom, currentZoom));
            e.preventDefault();
        };

        canvas.addEventListener('mousedown', onMouseDown);
        canvas.addEventListener('wheel', onWheel, { passive: false });
        window.addEventListener('mouseup',   onMouseUp);
        window.addEventListener('mousemove', onMouseMove);

        // Touch support
        let lastTouchDist = null;
        canvas.addEventListener('touchstart', e => {
            if (e.touches.length === 1) {
                isDragging = true;
                lastX = e.touches[0].clientX; lastY = e.touches[0].clientY;
                velYaw = 0; velPitch = 0;
            }
            if (e.touches.length === 2) {
                isDragging = false;
                lastTouchDist = Math.hypot(
                    e.touches[0].clientX - e.touches[1].clientX,
                    e.touches[0].clientY - e.touches[1].clientY
                );
            }
            e.preventDefault();
        }, { passive: false });

        canvas.addEventListener('touchend', () => { isDragging = false; lastTouchDist = null; });

canvas.addEventListener('touchmove', e => {
    if (e.touches.length === 1 && isDragging) {
        const dx = e.touches[0].clientX - lastX;
        const dy = e.touches[0].clientY - lastY;
        lastX = e.touches[0].clientX; lastY = e.touches[0].clientY;
        _applyDrag(dx, dy);
    }
    if (e.touches.length === 2 && lastTouchDist !== null) {
        const dist = Math.hypot(
            e.touches[0].clientX - e.touches[1].clientX,
            e.touches[0].clientY - e.touches[1].clientY
        );
        currentZoom -= (dist - lastTouchDist) * 0.01;
        currentZoom = Math.max(minZoom, Math.min(maxZoom, currentZoom));
        lastTouchDist = dist;
    }
    e.preventDefault();
}, { passive: false });

        // ── Per-frame update ──────────────────────────────────────────────────

const updateBound = () => {
    if (!isDragging) {
        // Spring totalYaw/totalPitch back toward 0
        totalYaw   += (0 - totalYaw)   * returnSpeed;
        totalPitch += (0 - totalPitch) * returnSpeed;
        velYaw     *= 0.85;
        velPitch   *= 0.85;

const qY = new pc.Quat().setFromAxisAngle(pc.Vec3.UP,    totalYaw   * 0.6);
const qX = new pc.Quat().setFromAxisAngle(pc.Vec3.RIGHT, totalPitch * 0.6);
const combined = new pc.Quat().mul2(qY, qX);
quatTarget.mul2(combined, quatDefault);
    }

    quatCurrent.slerp(quatCurrent, quatTarget, 1 - dragSmoothing);
    pivot.setRotation(quatCurrent);
    cam.setPosition(0, 0, currentZoom);
};

        app.on('update', updateBound);

        // ── Resize / destroy ──────────────────────────────────────────────────

        function resize(width, height) {
            if (!app || !pc) return;
            const w = Math.max(1, Math.round(width));
            const h = Math.max(1, Math.round(height));
            if (canvas.width === w && canvas.height === h) return;
            app.setCanvasResolution(pc.RESOLUTION_FIXED, w, h);
        }

        function destroy() {
            if (pivot) pivot._voidHopPreviewToken = (pivot._voidHopPreviewToken || 0) + 1;
            canvas.removeEventListener('mousedown', onMouseDown);
            canvas.removeEventListener('wheel',     onWheel);
            window.removeEventListener('mouseup',   onMouseUp);
            window.removeEventListener('mousemove', onMouseMove);
            try { app.off('update', updateBound); app.destroy(); } catch (e) {}
        }

        return { app, cam, pivot, resize, destroy };
    }



    // ─────────────────────────────────────────────────────────────────────────
    // PUBLIC: initPanel
    // ─────────────────────────────────────────────────────────────────────────

    function initPanel(canvasId, opts = {}) {
        const canvas = document.getElementById(canvasId);
        if (!canvas) {
            console.warn('SkinViewer.initPanel: canvas not found:', canvasId);
            return null;
        }

        canvas.width  = opts.width  || 400;
        canvas.height = opts.height || 350;

        let scene = null;
        try {
            scene = _buildScene(canvas, opts);
        } catch (e) {
            console.warn('SkinViewer: PlayCanvas init failed', e);
            return null;
        }

        const switcherContainer = opts.switcherContainerId || 'viewer-info';
        const scale = opts.modelScale || 0.9;

        function _loadUrl(url) {
            return _loadItemModels(scene.app, scene.pivot, { model: url }, scale);
        }

        function load(item) {
            if (!scene) return Promise.resolve([]);
            item = _resolvePreviewItem(item || {});
            const prev = document.getElementById('sv-platform-switcher');
            if (prev) prev.remove();

            if (item.tiles) {
                let selectedLoad = Promise.resolve([]);
                _buildSwitcher(switcherContainer, item.tiles, (key, tileData) => {
                    _clearPivot(scene.pivot);
                    if (tileData && tileData.tileUrl) {
                        selectedLoad = _loadUrl(tileData.tileUrl).catch(error => {
                            const hint = document.querySelector('#viewer-info .viewer-hint');
                            if (hint) {
                                hint.textContent = 'PREVIEW UNAVAILABLE · PLEASE TRY AGAIN LATER';
                                hint.classList.remove('is-loading');
                                hint.classList.add('is-error');
                            }
                            console.warn('[SkinViewer] Selected platform preview failed:', error);
                            return null;
                        });
                    } else {
                        _addFallbackSphere(scene.app, scene.pivot, scale);
                        selectedLoad = Promise.resolve([]);
                    }
                });
                return selectedLoad;
            } else if (item.image || item.previewImage) {
                return _loadImagePlane(scene, item.image || item.previewImage, _imageRotation(item));
            } else if (item.model || item.ringModel) {
                return _loadItemModels(scene.app, scene.pivot, item, scale);
            } else {
                _clearPivot(scene.pivot);
                _addFallbackSphere(scene.app, scene.pivot, scale);
                return Promise.resolve([]);
            }
        }

        function clear() {
            if (!scene) return;
            _clearPivot(scene.pivot);
            const prev = document.getElementById('sv-platform-switcher');
            if (prev) prev.remove();

            if (this._extraEntities) {
                this._extraEntities.forEach(e => { try { e.destroy(); } catch(err) {} });
                this._extraEntities = [];
            }
        }

        function destroy() {
            clear();
            if (scene) { scene.destroy(); scene = null; }
        }

        function loadImagePlane(imageUrl, rotation = null) {
            return _loadImagePlane(scene, imageUrl, rotation || { x: 0, y: 90, z: 0 });
        }

        function resize(width, height) {
            if (scene && typeof scene.resize === 'function') scene.resize(width, height);
        }

        return { load, clear, resize, destroy, _scene: scene, loadImagePlane };
    }

    // ─────────────────────────────────────────────────────────────────────────
    // PUBLIC: openFullscreen
    // ─────────────────────────────────────────────────────────────────────────

    function openFullscreen(item, opts = {}) {
        item = _resolvePreviewItem(item || {});
        const existing = document.getElementById('sv-fullscreen-overlay');
        if (existing) existing.remove();

        const overlay = document.createElement('div');
        overlay.id = 'sv-fullscreen-overlay';
        // Inline geometry avoids inherited stacking contexts from shop/menu CSS.
        overlay.classList.add('sv-fullscreen-overlay');
        overlay.setAttribute('role', 'dialog');
        overlay.setAttribute('aria-modal', 'true');
        overlay.setAttribute('aria-label', `${item.name || 'Item'} viewer`);

        overlay.innerHTML = `
            <div class="sv-header">
                <button type="button" class="sv-back" id="sv-back-btn">← Back</button>
                <div class="sv-title">${VoidUI.esc(item.name || '')}</div>
                ${item.tiles ? `<div id="sv-fs-switcher-container"></div>` : `<div class="sv-hint">Drag to rotate & Scroll to zoom</div>`}
            </div>
            <div class="sv-body">
                <canvas id="sv-fullscreen-canvas" aria-label="3D item preview"></canvas>
                ${!item.tiles ? `` : `<div class="sv-hint sv-hint--center">Drag to rotate & Scroll to zoom</div>`}
            </div>
        `;
        document.body.appendChild(overlay);

        const fvCanvas = document.getElementById('sv-fullscreen-canvas');
        fvCanvas.width  = window.innerWidth;
        fvCanvas.height = window.innerHeight - 70;

        let scene = null;

        const onKey = e => {
            if (e.key !== 'Escape' || !VoidUI.isTopOverlay(overlay)) return;
            e.preventDefault();
            close();
        };
        const close = () => {
            if (activeFullscreenClose === close) activeFullscreenClose = null;
            window.removeEventListener('keydown', onKey);
            if (scene) { scene.destroy(); scene = null; }
            const sw = document.getElementById('sv-platform-switcher');
            if (sw) sw.remove();
            overlay.remove();
            if (opts.onClose) opts.onClose();
        };

        activeFullscreenClose = close;
        window.addEventListener('keydown', onKey);
        document.getElementById('sv-back-btn').onclick = close;
        document.getElementById('sv-back-btn').focus({ preventScroll: true });

        const fsOpts = Object.assign({
            fillWindow: true,
            alpha: true,
            zoom: 3.5,
            minZoom: 0.8,
            fov: 40,
        }, opts);

        try {
            scene = _buildScene(fvCanvas, fsOpts);
        } catch (e) {
            console.warn('SkinViewer.openFullscreen: PlayCanvas init failed', e);
            close();
            return;
        }

        const scale = opts.modelScale || 1.0;

        function _loadUrl(url) {
            return _loadItemModels(scene.app, scene.pivot, { model: url }, scale).catch(error => {
                console.warn('[SkinViewer] Fullscreen preview was cancelled because its model failed:', error);
                close();
                if (window.VoidUI?.toast) VoidUI.toast('Preview could not load', {
                    detail: 'Required model files failed after several attempts. Please try again later.',
                    tone: 'warning', icon: '⚠'
                });
                return null;
            });
        }

        if (item.tiles) {
            // Switcher goes in the overlay footer
            _buildSwitcher('sv-fs-switcher-container', item.tiles, (key, tileData) => {
                _clearPivot(scene.pivot);
                if (tileData && tileData.tileUrl) {
                    _loadUrl(tileData.tileUrl);
                } else {
                    _addFallbackSphere(scene.app, scene.pivot, scale);
                }
            });
        } else if (item.image || item.previewImage) {
            _loadImagePlane(scene, item.image || item.previewImage, _imageRotation(item)).catch(error => {
                console.warn('[SkinViewer] Fullscreen image preview failed:', error);
                close();
                if (window.VoidUI?.toast) VoidUI.toast('Preview could not load', {
                    detail: 'The preview artwork could not be loaded. Please try again later.',
                    tone: 'warning', icon: '⚠'
                });
            });
        } else if (item.model || item.ringModel) {
            _loadItemModels(scene.app, scene.pivot, item, scale).catch(error => {
                console.warn('[SkinViewer] Fullscreen preview was cancelled because its model failed:', error);
                close();
                if (window.VoidUI?.toast) VoidUI.toast('Preview could not load', {
                    detail: 'Required model files failed after several attempts. Please try again later.',
                    tone: 'warning', icon: '⚠'
                });
            });
        } else {
            _addFallbackSphere(scene.app, scene.pivot, scale);
        }
    }

    

    // ─────────────────────────────────────────────────────────────────────────

    function closeFullscreen() { if (activeFullscreenClose) activeFullscreenClose(); }

    return { initPanel, openFullscreen, closeFullscreen, _loadModel };
})();

window.SkinViewer = SkinViewer;