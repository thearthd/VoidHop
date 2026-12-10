class Options {
constructor(saveData, onBack, audio, context) {
    // context: 'menu' | 'game' — used to know what to reload on Apply
    this.saveData = saveData;
    this.onBack = onBack;
    this.audio = audio;
    this.context = context || 'menu'; // default to menu
        this._el = null;
        this._rebindHandler = null;
        this._cloudSyncTimer = null;
        this._cloudSyncPromise = null;
        this._cloudSyncRequested = false;
        // We stage changes here before apply
        this._pending = null;
    }

_cloneSettings() {
    const hudLayouts = SaveData.getHudLayouts(this.saveData);
    this._hudLayoutMode = 'pc';
    return {
        graphics: Object.assign({}, this.saveData.graphics),
        musicVolume: this.saveData.musicVolume ?? 0.5,
        sfxVolume:   this.saveData.sfxVolume   ?? 0.8,
        cameraHeight: this.saveData.cameraHeight,
        cameraFov:    this.saveData.cameraFov,
        camYFollow:   this.saveData.camYFollow,
        camXFollow:   this.saveData.camXFollow ?? 0.7,
        camAngle:     this.saveData.camAngle,
        controls:     Object.assign({}, this.saveData.controls),
        mobile: Object.assign({ enabled: true, boostMode: 'button', boostX: 0.86, boostY: 0.82 }, this.saveData.mobile || {}),
        hudLayouts,
        hudLayout: hudLayouts.pc,
    };
}

// Mobile sliders use an intent-aware pointer wrapper. A tap never jumps the value;
// vertical movement remains native panel scrolling, and only a deliberate horizontal
// drag captures the pointer and updates the slider.
_initTouchSafeSliders() {
    const coarse = window.matchMedia?.('(pointer: coarse)').matches || (navigator.maxTouchPoints || 0) > 0;
    if (!coarse || !this._el) return;
    this._el.querySelectorAll('input[type="range"]').forEach(slider => {
        if (slider.closest('.vh-touch-range')) return;
        const wrapper = document.createElement('div');
        wrapper.className = 'vh-touch-range';
        slider.parentNode.insertBefore(wrapper, slider);
        wrapper.appendChild(slider);
        const track = document.createElement('span'); track.className = 'vh-touch-range__track';
        const fill = document.createElement('span'); fill.className = 'vh-touch-range__fill';
        const thumb = document.createElement('span'); thumb.className = 'vh-touch-range__thumb';
        track.appendChild(fill); wrapper.append(track, thumb);
        slider.classList.add('vh-touch-range__native');

        const min = () => Number(slider.min || 0);
        const max = () => Number(slider.max || 100);
        const render = () => {
            const span = Math.max(1e-9, max() - min());
            const ratio = Math.max(0, Math.min(1, (Number(slider.value) - min()) / span));
            fill.style.width = `${ratio * 100}%`;
            thumb.style.left = `${ratio * 100}%`;
            wrapper.setAttribute('aria-valuenow', slider.value);
        };
        slider.addEventListener('input', render);
        slider.addEventListener('change', render);
        slider.addEventListener('keydown', render);
        wrapper._renderTouchSlider = render;
        render();

        let gesture = null;
        const updateFromX = clientX => {
            const rect = wrapper.getBoundingClientRect();
            const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
            const lo = min(), hi = max();
            const step = Number(slider.step);
            let next = lo + ratio * (hi - lo);
            if (Number.isFinite(step) && step > 0) next = lo + Math.round((next - lo) / step) * step;
            const decimals = Number.isFinite(step) && String(slider.step).includes('.') ? String(slider.step).split('.')[1].length : 0;
            next = Math.max(lo, Math.min(hi, Number(next.toFixed(Math.min(6, decimals + 1)))));
            slider.value = String(next);
            slider.dispatchEvent(new Event('input', { bubbles: true }));
        };
        wrapper.addEventListener('pointerdown', event => {
            if (event.pointerType === 'mouse' || event.button !== 0) return;
            gesture = { id: event.pointerId, x: event.clientX, y: event.clientY, mode: 'pending' };
        });
        wrapper.addEventListener('pointermove', event => {
            if (!gesture || gesture.id !== event.pointerId) return;
            const dx = event.clientX - gesture.x;
            const dy = event.clientY - gesture.y;
            if (gesture.mode === 'pending') {
                if (Math.abs(dx) >= 9 && Math.abs(dx) > Math.abs(dy) * 1.25) {
                    gesture.mode = 'horizontal';
                    try { wrapper.setPointerCapture(event.pointerId); } catch (_) {}
                    event.preventDefault();
                    updateFromX(event.clientX);
                } else if (Math.abs(dy) >= 8 && Math.abs(dy) > Math.abs(dx) * 1.1) {
                    gesture.mode = 'vertical';
                    gesture = null;
                }
                return;
            }
            if (gesture.mode === 'horizontal') {
                event.preventDefault();
                updateFromX(event.clientX);
            }
        });
        const finish = event => {
            if (!gesture || gesture.id !== event.pointerId) return;
            const changed = gesture.mode === 'horizontal';
            gesture = null;
            if (changed) slider.dispatchEvent(new Event('change', { bubbles: true }));
        };
        wrapper.addEventListener('pointerup', finish);
        wrapper.addEventListener('pointercancel', () => { gesture = null; });
    });
}

// Creates a linked slider + editable value span.
// sliderId: the <input type="range"> id
// valId:    the <span> id showing the current value
// parse:    'int' | 'float'
// min/max:  numeric bounds for clamping manual input
// decimals: how many decimal places to display (0 = integer)
// onCommit(val): called with the parsed, clamped value whenever it changes
_linkSlider(sliderId, valId, parse, min, max, decimals, onCommit) {
    const slider = document.getElementById(sliderId);
    const valEl  = document.getElementById(valId);
    if (!slider || !valEl) return;

    const fmt = v => decimals === 0 ? String(v) : v.toFixed(decimals);
    const clamp = v => Math.min(max, Math.max(min, v));
    const parseFn = parse === 'int' ? parseInt : parseFloat;

    // Slider → value
    slider.oninput = (e) => {
        const val = clamp(parseFn(e.target.value));
        valEl.textContent = fmt(val);
        onCommit(val);
    };

    // Make value span click-to-edit
    valEl.title = 'Click to type a value';
    valEl.classList.add('opts-value--editable');

    valEl.onclick = () => {
        const currentVal = parseFn(slider.value);
        const input = document.createElement('input');
        input.type = 'number';
        input.value = fmt(currentVal);
        input.min = min;
        input.max = max;
        input.step = slider.step || 'any';
        input.className = 'vh-input opts-inline-number-editor';
        valEl.replaceWith(input);
        input.focus();
        input.select();

        let finished = false;
        const restore = val => {
            if (finished) return;
            finished = true;
            valEl.textContent = fmt(val);
            if (input.isConnected) input.replaceWith(valEl);
        };
        const commit = () => {
            if (finished) return;
            const raw = parseFn(input.value);
            const val = isNaN(raw) ? currentVal : clamp(raw);
            restore(val);
            slider.value = val;
            slider.closest('.vh-touch-range')?._renderTouchSlider?.();
            onCommit(val);
        };

        input.addEventListener('blur', commit, { once: true });
        input.addEventListener('keydown', e => {
            if (e.key === 'Enter') { e.preventDefault(); commit(); }
            if (e.key === 'Escape') { e.preventDefault(); restore(currentVal); }
        });
    };
}

// Volume sliders share one percent editor, so Music and SFX behave identically.
_linkPercentSlider(sliderId, valueId, settingKey) {
    const slider = document.getElementById(sliderId);
    const valueEl = document.getElementById(valueId);
    if (!slider || !valueEl) return;

    const refreshAudio = () => this.audio?.refreshAllVolumes?.();
    const applyPercent = percent => {
        const value = Math.min(100, Math.max(0, percent)) / 100;
        slider.value = String(value);
        slider.closest('.vh-touch-range')?._renderTouchSlider?.();
        valueEl.textContent = `${Math.round(value * 100)}%`;
        this._pending[settingKey] = value;
        this.saveData[settingKey] = value;
        refreshAudio();
        SaveData.save(this.saveData);
        this._scheduleCloudSettingsSync();
    };

    slider.oninput = event => applyPercent(Math.round(Number(event.target.value) * 100));
    valueEl.title = 'Click to type a value';
    valueEl.classList.add('opts-value--editable');
    valueEl.onclick = () => {
        if (!valueEl.isConnected) return;
        const current = Math.round(Number(slider.value) * 100);
        const input = document.createElement('input');
        input.type = 'number';
        input.value = String(current);
        input.min = '0';
        input.max = '100';
        input.step = '1';
        input.inputMode = 'numeric';
        input.autocomplete = 'off';
        input.className = 'vh-input opts-inline-number-editor';
        input.setAttribute('aria-label', `${settingKey === 'musicVolume' ? 'Music' : 'Sound effects'} volume percentage`);
        valueEl.replaceWith(input);
        input.focus();
        input.select();

        let finished = false;
        const restore = percent => {
            if (finished) return;
            finished = true;
            valueEl.textContent = `${percent}%`;
            if (input.isConnected) input.replaceWith(valueEl);
        };
        const commit = () => {
            if (finished) return;
            const raw = Number.parseInt(input.value, 10);
            const percent = Number.isFinite(raw) ? Math.min(100, Math.max(0, raw)) : current;
            restore(percent);
            applyPercent(percent);
        };
        input.addEventListener('blur', commit, { once: true });
        input.addEventListener('keydown', event => {
            if (event.key === 'Enter') { event.preventDefault(); commit(); }
            if (event.key === 'Escape') { event.preventDefault(); restore(current); }
        });
    };
}

show() {
    if (!this.saveData.controls) {
        this.saveData.controls = { left: 'ArrowLeft', right: 'ArrowRight', jump: 'Space', boost: 'ShiftLeft', slam: 'KeyS' };
    }
    // Restart was removed from the pause menu; drop the stale key binding.
    delete this.saveData.controls.restart;
    if (this.saveData.camAngle == null)     this.saveData.camAngle     = VOIDHOP.CAMERA.CAM_ANGLE;
    if (this.saveData.camYFollow == null)   this.saveData.camYFollow   = VOIDHOP.CAMERA.CAM_Y_FOLLOW;
    if (this.saveData.camXFollow == null)   this.saveData.camXFollow   = 0.7;
    if (this.saveData.cameraHeight == null) this.saveData.cameraHeight = VOIDHOP.CAMERA.OFFSET_Y;
    if (this.saveData.cameraFov == null)    this.saveData.cameraFov    = VOIDHOP.CAMERA.FOV;

    this._pending = this._cloneSettings();
    const c = this._pending.controls;
    const keyLabel = code => code.replace('Arrow','').replace('Key','').replace('Shift','SHIFT').replace('Space','SPACE');

    this._panel = VoidUI.openMenuPanel({
        id: 'options-overlay', title: 'OPTIONS', subtitle: 'Controls · Video · Audio',
        icon: '⚙', size: 'lg', panelClass: 'vh-menu-panel--options', bodyClass: 'options-menu-body',
        tabs: [
            { key: 'controls', label: 'CONTROLS', active: true },
            { key: 'video', label: 'VIDEO' },
            { key: 'audio', label: 'AUDIO' },
            { key: 'mobile', label: 'MOBILE' },
        ],
        tabsClass: 'vh-tabs', tabClass: 'vh-tab', tabActiveClass: 'is-active',
        tabDataAttribute: 'data-tab', tabsLabel: 'Options categories',
        body: `
            <!-- CONTROLS -->
            <div class="opts-tab-body active" id="tab-controls">
                <section class="opts-section">
                    <h2 class="opts-section-title">KEY BINDINGS</h2>
                    <div class="controls-grid">
                        ${[
                            ['left','Move Left'],['right','Move Right'],['jump','Double Jump'],
                            ['boost','Boost'],['slam','Slam Down'],
                        ].map(([action, label]) => `
                            <div class="ctrl-entry">
                                <span>${label}</span>
                                <button type="button" class="btn-rebind" data-action="${action}">${VoidUI.esc(keyLabel(c[action]))}</button>
                            </div>
                        `).join('')}
                    </div>
                    <p class="opts-hint">Click a button then press a key to rebind.</p>
                    <div class="opts-row">
    <button type="button" class="btn btn-secondary" id="controls-reset-btn">↺ Reset to Default</button>
</div>
                </section>
            </div>

            <!-- VIDEO -->
            <div class="opts-tab-body" id="tab-video">
                <section class="opts-section">
                    <h2 class="opts-section-title">GRAPHICS</h2>
                    ${[
                        ['fog','Fog'],['platformLight','Platform Lights'],['skybox','Skybox'],
                        ['particles','Particles'],['stars','Background Stars'],
                        ['rimLight','Rim Light'],['edgeGlow','Tile Edge Glow'],
                        ['cameraFrame','Camera Post-FX'],['models','3D Models'],['showFps','FPS Counter'],
                    ].map(([key,label]) => `
                        <div class="opts-row">
                            <label class="opts-label">${label}</label>
                            <div class="toggle-wrap">
                                <input type="checkbox" id="gfx-${key}-toggle" ${this._pending.graphics[key] ? 'checked' : ''}>
                                <label class="toggle-label" for="gfx-${key}-toggle"></label>
                            </div>
                        </div>
                    `).join('')}

                    <div class="opts-row">
                        <button type="button" class="btn btn-secondary" id="gfx-reset-btn">↺ Reset to Default</button>
                    </div>

</section>
                <section class="opts-section">
                    <h2 class="opts-section-title">MENU SPECTRUM</h2>
                    <div class="opts-row">
                        <label class="opts-label">Audio Spectrum</label>
                        <div class="toggle-wrap">
                            <input type="checkbox" id="gfx-menuSpectrum-toggle" ${this._pending.graphics.menuSpectrum !== false ? 'checked' : ''}>
                            <label class="toggle-label" for="gfx-menuSpectrum-toggle"></label>
                        </div>
                    </div>
                    <div class="opts-row">
                        <label class="opts-label">Bar Count</label>
                        <input type="range" id="spectrum-bars-slider" min="16" max="64" step="8" value="${this._pending.graphics.spectrumBars ?? 32}">
                        <span class="opts-value" id="spectrum-bars-val">${this._pending.graphics.spectrumBars ?? 32}</span>
                    </div>
                    <div class="opts-row">
                        <label class="opts-label">Intensity</label>
                        <input type="range" id="spectrum-intensity-slider" min="1" max="10" step="0.5" value="${this._pending.graphics.spectrumIntensity ?? 3.5}">
                        <span class="opts-value" id="spectrum-intensity-val">${this._pending.graphics.spectrumIntensity ?? 3.5}</span>
                    </div>
                    <div class="opts-row">
                        <label class="opts-label">Opacity</label>
                        <input type="range" id="spectrum-opacity-slider" min="0.01" max="1" step="0.01" value="${this._pending.graphics.spectrumOpacity ?? 0.5}">
                        <span class="opts-value" id="spectrum-opacity-val">${this._pending.graphics.spectrumOpacity ?? 0.5}</span>
                    </div>
                    <div class="opts-row">
                        <label class="opts-label">X Offset</label>
                        <input type="range" id="spectrum-xoffset-slider" min="-20" max="20" step="0.5" value="${this._pending.graphics.spectrumXOffset ?? 0}">
                        <span class="opts-value" id="spectrum-xoffset-val">${this._pending.graphics.spectrumXOffset ?? 0}</span>
                        <span class="opts-hint">Default: 0</span>
                    </div>
                    <div class="opts-row">
                        <label class="opts-label">Bar Spacing</label>
                        <input type="range" id="spectrum-spacing-slider" min="0.2" max="1.0" step="0.05" value="${this._pending.graphics.spectrumSpacing ?? 0.4}">
                        <span class="opts-value" id="spectrum-spacing-val">${this._pending.graphics.spectrumSpacing ?? 0.4}</span>
                        <span class="opts-hint">Default: 0.4</span>
                    </div>
                    <div class="opts-row">
                        <label class="opts-label">Bar Width</label>
                        <input type="range" id="spectrum-barwidth-slider" min="0.05" max="1.0" step="0.05" value="${this._pending.graphics.spectrumBarWidth ?? 0.3}">
                        <span class="opts-value" id="spectrum-barwidth-val">${this._pending.graphics.spectrumBarWidth ?? 0.3}</span>
                        <span class="opts-hint">Default: 0.3</span>
                    </div>
                    <div class="opts-row">
                        <label class="opts-label">Update Rate</label>
                        <input type="range" id="spectrum-fps-slider" min="1" max="60" step="1" value="${this._pending.graphics.spectrumFps ?? 30}">
                        <span class="opts-value" id="spectrum-fps-val">${this._pending.graphics.spectrumFps ?? 30}</span>
                        <span class="opts-hint">fps (Default: 30)</span>
                    </div>
                    <div class="opts-row">
                        <button type="button" class="btn btn-secondary" id="spectrum-reset-btn">↺ Reset to Default</button>
                    </div>
                </section>
                <section class="opts-section">
                    <h2 class="opts-section-title">CAMERA</h2>
                    <div class="opts-row">
                        <label class="opts-label">Camera Height</label>
                        <input type="range" id="cam-height-slider" min="2" max="50" step="0.5" value="${this._pending.cameraHeight}">
                        <span class="opts-value" id="cam-height-val">${this._pending.cameraHeight.toFixed(1)}</span>
                        <span class="opts-hint">Default: ${VOIDHOP.CAMERA.OFFSET_Y}</span>
                    </div>
                    <div class="opts-row">
                        <label class="opts-label">X-Axis Follow</label>
                        <input type="range" id="cam-x-follow-slider" min="0" max="1" step="0.01" value="${this._pending.camXFollow}">
                        <span class="opts-value" id="cam-x-follow-val">${this._pending.camXFollow.toFixed(2)}</span>
                        <span class="opts-hint">How much the camera follows left/right movement. Default: 0.70</span>
                    </div>
                    <div class="opts-row">
                        <label class="opts-label">Y-Axis Follow</label>
                        <input type="range" id="cam-y-follow-slider" min="0" max="1" step="0.01" value="${this._pending.camYFollow}">
                        <span class="opts-value" id="cam-y-follow-val">${this._pending.camYFollow.toFixed(2)}</span>
                        <span class="opts-hint">How much camera tracks height. Default: ${VOIDHOP.CAMERA.CAM_Y_FOLLOW}</span>
                    </div>
                    <div class="opts-row">
                        <label class="opts-label">Field of View</label>
                        <input type="range" id="cam-fov-slider" min="40" max="110" step="1" value="${this._pending.cameraFov}">
                        <span class="opts-value" id="cam-fov-val">${this._pending.cameraFov}°</span>
                        <span class="opts-hint">Default: ${VOIDHOP.CAMERA.FOV}°</span>
                    </div>
                    <div class="opts-row">
                        <label class="opts-label">Camera Angle</label>
                        <input type="range" id="cam-angle-slider" min="-60" max="0" step="1" value="${this._pending.camAngle}">
                        <span class="opts-value" id="cam-angle-val">${this._pending.camAngle}°</span>
                        <span class="opts-hint">Vertical tilt. Default: ${VOIDHOP.CAMERA.CAM_ANGLE}°</span>
                    </div>
                    <div class="opts-row">
                        <button type="button" class="btn btn-secondary" id="cam-reset-btn">↺ Reset to Default</button>
                    </div>
                </section>
                <section class="opts-section">
                    <h2 class="opts-section-title">MENU CAMERA ZOOM</h2>
                    <p class="opts-hint">Controls the music-reactive zoom in the main menu. These settings do not change gameplay camera movement.</p>
                    <div class="opts-row">
                        <label class="opts-label">Zoom Speed</label>
                        <input type="range" id="menu-camera-zoom-speed-slider" min="1" max="30" step="0.5" value="${this._pending.graphics.menuCameraZoomSpeed ?? 10}">
                        <span class="opts-value" id="menu-camera-zoom-speed-val">${(this._pending.graphics.menuCameraZoomSpeed ?? 10).toFixed(1)}</span>
                        <span class="opts-hint">How quickly the camera follows each music pulse. Default: 10</span>
                    </div>
                    <div class="opts-row">
                        <label class="opts-label">Zoom Intensity</label>
                        <input type="range" id="menu-camera-zoom-intensity-slider" min="0" max="10" step="0.1" value="${this._pending.graphics.menuCameraZoomIntensity ?? 3}">
                        <span class="opts-value" id="menu-camera-zoom-intensity-val">${(this._pending.graphics.menuCameraZoomIntensity ?? 3).toFixed(1)}</span>
                        <span class="opts-hint">How far the camera tries to move at full pulse. Default: 3</span>
                    </div>
                    <div class="opts-row">
                        <label class="opts-label">Maximum Zoom</label>
                        <input type="range" id="menu-camera-zoom-max-slider" min="0" max="10" step="0.1" value="${this._pending.graphics.menuCameraZoomMax ?? 3}">
                        <span class="opts-value" id="menu-camera-zoom-max-val">${(this._pending.graphics.menuCameraZoomMax ?? 3).toFixed(1)}</span>
                        <span class="opts-hint">Hard limit in scene units. 3 means the camera can move no more than 3 units closer. Default: 3</span>
                    </div>
                    <div class="opts-row">
                        <button type="button" class="btn btn-secondary" id="menu-camera-zoom-reset-btn">↺ Reset to Default</button>
                    </div>
                </section>
                <section class="opts-section">
                    <h2 class="opts-section-title">HUD LAYOUT</h2>
                    <div class="hud-layout-mode-switch" role="group" aria-label="HUD layout profile">
                        <button type="button" class="is-active" data-hud-layout-mode="pc">PC</button>
                        <button type="button" data-hud-layout-mode="mobile">MOBILE</button>
                    </div>
                    <p class="opts-hint" id="hud-layout-hint">Editing the PC HUD. Mobile positioning is saved separately.</p>
                    <div id="hud-preview-area" class="hud-preview-area--pc"></div>
                    <div class="opts-row">
                        <button type="button" class="btn btn-secondary" id="hud-reset-btn">↺ Reset to Default</button>
                    </div>
                </section>
            </div>

            <!-- MOBILE -->
            <div class="opts-tab-body" id="tab-mobile">
                <section class="opts-section">
                    <h2 class="opts-section-title">PORTRAIT MOBILE CONTROLS</h2>
                    <p class="opts-hint">Portrait-only touch controls. Position the Boost and Pause buttons in Video → HUD Layout → MOBILE.</p>
                    <div class="opts-row">
                        <label class="opts-label" for="mobile-enabled-toggle">Mobile controls enabled</label>
                        <div class="toggle-wrap">
                            <input type="checkbox" id="mobile-enabled-toggle" ${this._pending.mobile.enabled !== false ? 'checked' : ''}>
                            <label class="toggle-label" for="mobile-enabled-toggle"></label>
                        </div>
                    </div>
                    <div class="opts-row mobile-boost-mode-row">
                        <label class="opts-label" for="mobile-boost-mode">Boost input</label>
                        <select id="mobile-boost-mode" class="vh-input">
                            <option value="button" ${this._pending.mobile.boostMode !== 'doubleTap' ? 'selected' : ''}>On-screen button</option>
                            <option value="doubleTap" ${this._pending.mobile.boostMode === 'doubleTap' ? 'selected' : ''}>Double tap anywhere</option>
                        </select>
                    </div>
                </section>
            </div>

            <!-- AUDIO -->
            <div class="opts-tab-body" id="tab-audio">
                <section class="opts-section">
                    <h2 class="opts-section-title">AUDIO</h2>
                    <div class="opts-row">
                        <label class="opts-label">Music Volume</label>
                        <input type="range" id="music-vol-slider" min="0" max="1" step="0.01" value="${this._pending.musicVolume}">
                        <span class="opts-value" id="music-vol-val">${Math.round(this._pending.musicVolume * 100)}%</span>
                    </div>
                    <div class="opts-row">
                        <label class="opts-label">SFX Volume</label>
                        <input type="range" id="sfx-vol-slider" min="0" max="1" step="0.01" value="${this._pending.sfxVolume}">
                        <span class="opts-value" id="sfx-vol-val">${Math.round(this._pending.sfxVolume * 100)}%</span>
                    </div>
                </section>
            </div>

        `,
        footer: `            <div class="opts-apply-row">
                <button type="button" class="btn btn-primary opts-apply-btn" id="opts-apply">✓ APPLY</button>
                <span class="opts-apply-hint" id="opts-apply-hint"></span>
            </div>
`,
        closeText: 'BACK', closePlacement: 'header', showClose: true,
        closeOnEscape: false, closeOnBackdrop: false,
        // VoidUI's BACK button calls onClose directly, while Escape goes
        // through hide(). Route both through hide() so a game pause menu is
        // always restored when options closes.
        onClose: () => { if (!this._hideInProgress) this.hide(); },
    });
    if (!this._panel) return;
    this._el = this._panel.overlay;

    this._initHudPreview();
    this._initTouchSafeSliders();

    this._onKey = e => {
        if (e.key !== 'Escape' || e.target.matches('input')) return;
        if (!VoidUI.isTopOverlay(this._el)) return;
        this.hide();
    };
    window.addEventListener('keydown', this._onKey);
    this._el.querySelector('[data-vh-menu-close]')?.focus({ preventScroll: true });

    // Tabs
    this._el.querySelector('.vh-menu-tabs')?.addEventListener('click', event => {
        const btn = event.target.closest('.vh-tab[data-tab]');
        if (!btn) return;
        this._el.querySelectorAll('.vh-menu-tabs .vh-tab').forEach(tab => {
            const active = tab === btn;
            tab.classList.toggle('is-active', active);
            tab.setAttribute('aria-selected', active ? 'true' : 'false');
        });
        this._el.querySelectorAll('.opts-tab-body').forEach(body => body.classList.remove('active'));
        this._el.querySelector('#tab-' + btn.dataset.tab)?.classList.add('active');
    });

    // Mobile controls live in their own settings tab; their on-screen positions
    // are edited in the MOBILE profile under HUD Layout.
    document.getElementById('mobile-enabled-toggle').onchange = event => {
        this._pending.mobile.enabled = event.target.checked;
        this._markDirty();
    };
    document.getElementById('mobile-boost-mode').onchange = event => {
        this._pending.mobile.boostMode = event.target.value === 'doubleTap' ? 'doubleTap' : 'button';
        this._markDirty();
    };

    // Graphics toggles
    ['fog','platformLight','models','skybox','particles','stars','rimLight','edgeGlow','cameraFrame','menuSpectrum','showFps'].forEach(key => {
        document.getElementById(`gfx-${key}-toggle`).onchange = (e) => {
            this._pending.graphics[key] = e.target.checked;
            this._markDirty();
        };
    });
    // Audio — both volume controls use the same shared percent editor.
    this._linkPercentSlider('music-vol-slider', 'music-vol-val', 'musicVolume');
    this._linkPercentSlider('sfx-vol-slider', 'sfx-vol-val', 'sfxVolume');

    // Spectrum sliders — all wired via _linkSlider
    this._linkSlider('spectrum-bars-slider', 'spectrum-bars-val', 'int', 16, 64, 0, val => {
        this._pending.graphics.spectrumBars = val;
        this._markDirty();
    });
    this._linkSlider('spectrum-intensity-slider', 'spectrum-intensity-val', 'float', 1, 10, 1, val => {
        this._pending.graphics.spectrumIntensity = val;
        this._markDirty();
    });
    this._linkSlider('spectrum-opacity-slider', 'spectrum-opacity-val', 'float', 0.01, 1, 2, val => {
        this._pending.graphics.spectrumOpacity = val;
        this._markDirty();
    });
    this._linkSlider('spectrum-xoffset-slider', 'spectrum-xoffset-val', 'float', -20, 20, 1, val => {
        this._pending.graphics.spectrumXOffset = val;
        this._markDirty();
    });
    this._linkSlider('spectrum-spacing-slider', 'spectrum-spacing-val', 'float', 0.2, 1.0, 2, val => {
        this._pending.graphics.spectrumSpacing = val;
        this._markDirty();
    });
    this._linkSlider('spectrum-fps-slider', 'spectrum-fps-val', 'int', 1, 60, 0, val => {
        this._pending.graphics.spectrumFps = val;
        this._markDirty();
    });

    // Camera sliders — all wired via _linkSlider
    this._linkSlider('cam-height-slider', 'cam-height-val', 'float', 2, 50, 1, val => {
        this._pending.cameraHeight = val;
        this._markDirty();
    });
    this._linkSlider('cam-fov-slider', 'cam-fov-val', 'int', 40, 110, 0, val => {
        this._pending.cameraFov = val;
        // FOV span has a ° suffix — patch it back
        document.getElementById('cam-fov-val').textContent = val + '°';
        this._markDirty();
    });
    this._linkSlider('cam-angle-slider', 'cam-angle-val', 'int', -60, 0, 0, val => {
        this._pending.camAngle = val;
        document.getElementById('cam-angle-val').textContent = val + '°';
        this._markDirty();
    });
    this._linkSlider('cam-x-follow-slider', 'cam-x-follow-val', 'float', 0, 1, 2, val => {
        this._pending.camXFollow = val;
        this._markDirty();
    });
    this._linkSlider('cam-y-follow-slider', 'cam-y-follow-val', 'float', 0, 1, 2, val => {
        this._pending.camYFollow = val;
        this._markDirty();
    });
this._linkSlider('spectrum-barwidth-slider', 'spectrum-barwidth-val', 'float', 0.05, 1.0, 2, val => {
    this._pending.graphics.spectrumBarWidth = val;
    this._markDirty();
});

    this._linkSlider('menu-camera-zoom-speed-slider', 'menu-camera-zoom-speed-val', 'float', 1, 30, 1, val => {
        this._pending.graphics.menuCameraZoomSpeed = val;
        this._markDirty();
    });
    this._linkSlider('menu-camera-zoom-intensity-slider', 'menu-camera-zoom-intensity-val', 'float', 0, 10, 1, val => {
        this._pending.graphics.menuCameraZoomIntensity = val;
        this._markDirty();
    });
    this._linkSlider('menu-camera-zoom-max-slider', 'menu-camera-zoom-max-val', 'float', 0, 10, 1, val => {
        this._pending.graphics.menuCameraZoomMax = val;
        this._markDirty();
    });

    document.getElementById('menu-camera-zoom-reset-btn').onclick = () => {
        const defaults = SaveData.defaults().graphics;
        const values = [
            ['menuCameraZoomSpeed', 'menu-camera-zoom-speed-slider', 'menu-camera-zoom-speed-val'],
            ['menuCameraZoomIntensity', 'menu-camera-zoom-intensity-slider', 'menu-camera-zoom-intensity-val'],
            ['menuCameraZoomMax', 'menu-camera-zoom-max-slider', 'menu-camera-zoom-max-val'],
        ];
        values.forEach(([key, sliderId, valueId]) => {
            const value = defaults[key];
            this._pending.graphics[key] = value;
            const slider = document.getElementById(sliderId);
            const valueEl = document.getElementById(valueId);
            if (slider) {
                slider.value = String(value);
                slider.closest('.vh-touch-range')?._renderTouchSlider?.();
            }
            if (valueEl) valueEl.textContent = Number(value).toFixed(1);
        });
        this._markDirty();
    };

    document.getElementById('cam-reset-btn').onclick = () => {
        this._pending.cameraHeight = VOIDHOP.CAMERA.OFFSET_Y;
        this._pending.cameraFov    = VOIDHOP.CAMERA.FOV;
        this._pending.camYFollow   = VOIDHOP.CAMERA.CAM_Y_FOLLOW;
        this._pending.camXFollow   = 0.7;
        this._pending.camAngle     = VOIDHOP.CAMERA.CAM_ANGLE;
        document.getElementById('cam-height-slider').value = VOIDHOP.CAMERA.OFFSET_Y;
        document.getElementById('cam-height-val').textContent = VOIDHOP.CAMERA.OFFSET_Y.toFixed(1);
        document.getElementById('cam-fov-slider').value = VOIDHOP.CAMERA.FOV;
        document.getElementById('cam-fov-val').textContent = VOIDHOP.CAMERA.FOV + '°';
        document.getElementById('cam-x-follow-slider').value = 0.7;
        document.getElementById('cam-x-follow-val').textContent = '0.70';
        document.getElementById('cam-y-follow-slider').value = VOIDHOP.CAMERA.CAM_Y_FOLLOW;
        document.getElementById('cam-y-follow-val').textContent = VOIDHOP.CAMERA.CAM_Y_FOLLOW.toFixed(2);
        document.getElementById('cam-angle-slider').value = VOIDHOP.CAMERA.CAM_ANGLE;
        document.getElementById('cam-angle-val').textContent = VOIDHOP.CAMERA.CAM_ANGLE + '°';
        this._markDirty();
    };

document.getElementById('controls-reset-btn').onclick = () => {
    const def = SaveData.defaults().controls;
    Object.assign(this._pending.controls, def);
    this._el.querySelectorAll('.btn-rebind').forEach(btn => {
        const action = btn.dataset.action;
        btn.textContent = keyLabel(this._pending.controls[action]);
        btn.classList.remove('rebind-active');
    });
    rebinding = null;
    this._markDirty();
};

document.getElementById('gfx-reset-btn').onclick = () => {
    const def = SaveData.defaults().graphics;
    const gfxKeys = ['fog','platformLight','skybox','particles','stars','rimLight','edgeGlow','cameraFrame','models','showFps'];
    gfxKeys.forEach(key => {
        this._pending.graphics[key] = def[key];
        const el = document.getElementById(`gfx-${key}-toggle`);
        if (el) el.checked = !!def[key];
    });
    this._markDirty();
};

document.getElementById('spectrum-reset-btn').onclick = () => {
    const def = SaveData.defaults().graphics;
    const spectrumDefs = {
        menuSpectrum:     def.menuSpectrum,
        spectrumBars:     def.spectrumBars,
        spectrumIntensity:def.spectrumIntensity,
        spectrumOpacity:  def.spectrumOpacity,
        spectrumXOffset:  def.spectrumXOffset,
        spectrumSpacing:  def.spectrumSpacing,
        spectrumBarWidth: def.spectrumBarWidth,
        spectrumFps: def.spectrumFps,
    };
    Object.assign(this._pending.graphics, spectrumDefs);

    document.getElementById('gfx-menuSpectrum-toggle').checked = spectrumDefs.menuSpectrum !== false;
    [
        ['spectrum-bars-slider',     'spectrum-bars-val',      spectrumDefs.spectrumBars,      0],
        ['spectrum-intensity-slider','spectrum-intensity-val', spectrumDefs.spectrumIntensity, 1],
        ['spectrum-opacity-slider',  'spectrum-opacity-val',   spectrumDefs.spectrumOpacity,   2],
        ['spectrum-xoffset-slider',  'spectrum-xoffset-val',   spectrumDefs.spectrumXOffset,   1],
        ['spectrum-spacing-slider',  'spectrum-spacing-val',   spectrumDefs.spectrumSpacing,   2],
        ['spectrum-barwidth-slider', 'spectrum-barwidth-val',  spectrumDefs.spectrumBarWidth,  2],
        ['spectrum-fps-slider', 'spectrum-fps-val', spectrumDefs.spectrumFps, 0],
    ].forEach(([sliderId, valId, val, decimals]) => {
        const slider = document.getElementById(sliderId);
        const valEl  = document.getElementById(valId);
        if (slider) slider.value = val;
        if (valEl)  valEl.textContent = decimals === 0 ? String(val) : val.toFixed(decimals);
    });
    this._markDirty();
};

    // HUD layout profiles are independent: changing MOBILE never edits PC.
    this._el.querySelectorAll('[data-hud-layout-mode]').forEach(button => {
        button.addEventListener('click', () => this._setHudLayoutMode(button.dataset.hudLayoutMode));
    });

    // Reset only the profile currently being edited.
    document.getElementById('hud-reset-btn').onclick = () => {
        const defaults = SaveData.defaults().hudLayouts[this._hudLayoutMode];
        this._pending.hudLayouts[this._hudLayoutMode] = Object.fromEntries(
            Object.entries(defaults).map(([key, value]) => [key, { ...value }])
        );
        this._pending.hudLayout = this._pending.hudLayouts[this._hudLayoutMode];
        this._initHudPreview();
        this._markDirty();
    };

    // Apply
    document.getElementById('opts-apply').onclick = () => this._applyAndReload();

    // Rebind
    let rebinding = null;
    this._el.querySelectorAll('.btn-rebind').forEach(btn => {
        btn.onclick = () => {
            if (rebinding) rebinding.classList.remove('rebind-active');
            rebinding = btn;
            btn.classList.add('rebind-active');
            btn.textContent = '...';
        };
    });
    this._rebindHandler = (e) => {
        if (!rebinding) return;
        e.preventDefault();
        const action = rebinding.dataset.action;
        this._pending.controls[action] = e.code;
        this.saveData.controls[action] = e.code;
        rebinding.textContent = keyLabel(e.code);
        rebinding.classList.remove('rebind-active');
        rebinding = null;
        SaveData.save(this.saveData);
        this._scheduleCloudSettingsSync(0);
    };
    window.addEventListener('keydown', this._rebindHandler);
}

_setHudLayoutMode(mode) {
    this._hudLayoutMode = mode === 'mobile' ? 'mobile' : 'pc';
    this._pending.hudLayout = this._pending.hudLayouts[this._hudLayoutMode];
    this._el?.querySelectorAll('[data-hud-layout-mode]').forEach(button => {
        const active = button.dataset.hudLayoutMode === this._hudLayoutMode;
        button.classList.toggle('is-active', active);
        button.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    const hint = document.getElementById('hud-layout-hint');
    if (hint) hint.textContent = this._hudLayoutMode === 'mobile'
        ? 'Editing the MOBILE HUD. Your PC layout remains unchanged.'
        : 'Editing the PC HUD. Your mobile layout remains unchanged.';
    this._initHudPreview();
}

_initHudPreview() {
    const area = document.getElementById('hud-preview-area');
    if (!area) return;
    area.innerHTML = '';
    area.classList.toggle('hud-preview-area--mobile', this._hudLayoutMode === 'mobile');
    area.classList.toggle('hud-preview-area--pc', this._hudLayoutMode !== 'mobile');

    const ELEMENTS = [
        { key: 'scoreHud',         label: 'SCORE',          accent: 'violet', emoji: '🏆' },
        { key: 'coinHud',          label: 'COINS',          accent: 'gold', emoji: '⬡' },
        { key: 'boost',            label: 'BOOST BAR',      accent: 'cyan', emoji: '⚡' },
        { key: 'voidMult',         label: 'VOID ×',         accent: 'blue', emoji: '×' },
        { key: 'popup',            label: 'POPUP TEXT',     accent: 'magenta', emoji: '💬' },
        { key: 'powerupReel',      label: 'POWERUP REEL',   accent: 'violet', emoji: '🎰' },
        { key: 'powerupCountdown', label: 'ACTIVE POWERUP', accent: 'orange', emoji: '⏱' },
        { key: 'mobileBoost', label: 'MOBILE BOOST BUTTON', accent: 'cyan', emoji: '⚡', mobileOnly: true },
        { key: 'pauseButton', label: 'PAUSE BUTTON', accent: 'violet', emoji: 'Ⅱ', mobileOnly: true },
    ];

    // Shared grid decoration; the stylesheet owns its colors and geometry.
    const grid = document.createElement('div');
    grid.className = 'hud-preview-grid';
    grid.setAttribute('aria-hidden', 'true');
    area.appendChild(grid);

    let active = null; // { pos, chip, offX, offY }

    const onMove = (cx, cy) => {
        if (!active) return;
        const rect = area.getBoundingClientRect();
        const nx = Math.max(0.01, Math.min(0.99, (cx - rect.left - active.offX) / rect.width));
        const ny = Math.max(0.01, Math.min(0.99, (cy - rect.top  - active.offY) / rect.height));
        active.pos.x = nx;
        active.pos.y = ny;
        active.chip.style.left = (nx * 100).toFixed(2) + '%';
        active.chip.style.top  = (ny * 100).toFixed(2) + '%';
        this._markDirty();
    };
    const onUp = () => { active = null; };

    window.addEventListener('mousemove', e => onMove(e.clientX, e.clientY));
    window.addEventListener('mouseup', onUp);
    window.addEventListener('touchmove', e => { if (active) { e.preventDefault(); onMove(e.touches[0].clientX, e.touches[0].clientY); } }, { passive: false });
    window.addEventListener('touchend', onUp);

    ELEMENTS.forEach(({ key, label, accent, emoji, mobileOnly }) => {
        if (mobileOnly && this._hudLayoutMode !== 'mobile') return;
        const pos = this._pending.hudLayout[key];
        if (!pos) return;

        const chip = document.createElement('div');
        chip.className = `hud-preview-chip hud-preview-chip--${accent}`;
        chip.style.left = `${(pos.x * 100).toFixed(2)}%`;
        chip.style.top = `${(pos.y * 100).toFixed(2)}%`;
        chip.innerHTML = `<span>${emoji}</span><span>${label}</span>`;
        area.appendChild(chip);

        chip.addEventListener('mousedown', e => {
            e.preventDefault();
            const rect = area.getBoundingClientRect();
            // offset = distance from mouse to chip's anchor point in area coords
            const offX = e.clientX - rect.left - pos.x * rect.width;
            const offY = e.clientY - rect.top  - pos.y * rect.height;
            active = { pos, chip, offX, offY };
        });
        chip.addEventListener('touchstart', e => {
            e.preventDefault();
            const rect = area.getBoundingClientRect();
            const t = e.touches[0];
            const offX = t.clientX - rect.left - pos.x * rect.width;
            const offY = t.clientY - rect.top  - pos.y * rect.height;
            active = { pos, chip, offX, offY };
        }, { passive: false });
    });
}


_scheduleCloudSettingsSync(delay = 650) {
    // Guests keep preferences in their local profile. Signed-in players get
    // the same settings synced to their account without needing a second SAVE.
    if (typeof Auth === 'undefined' || !Auth.getSession?.()) return;
    try { window.markSaveDirty?.(); } catch (_) {}
    clearTimeout(this._cloudSyncTimer);
    this._cloudSyncTimer = setTimeout(() => {
        this._cloudSyncTimer = null;
        void this._syncCloudSettings();
    }, Math.max(0, delay));
}

async _syncCloudSettings() {
    if (typeof Auth === 'undefined' || !Auth.getSession?.()) return { ok: true, skipped: true };
    if (this._cloudSyncPromise) {
        this._cloudSyncRequested = true;
        return this._cloudSyncPromise;
    }
    if (typeof VoidHopDB === 'undefined' || typeof VoidHopDB.pushSettings !== 'function') {
        try { window.markSaveDirty?.(); } catch (_) {}
        return { ok: false, error: 'Cloud settings sync is unavailable.' };
    }

    this._cloudSyncPromise = (async () => {
        let result = { ok: false, error: 'Cloud settings sync did not complete.' };
        do {
            this._cloudSyncRequested = false;
            // Snapshot the canonical account profile, never the disposable run copy.
            const snapshot = SaveData.snapshot(this.saveData);
            result = await VoidHopDB.pushSettings(snapshot);
        } while (this._cloudSyncRequested && result?.ok);

        const hint = document.getElementById('opts-apply-hint');
        if (result?.ok) {
            try { localStorage.removeItem('voidhop_saveDirty'); } catch (_) {}
            document.getElementById('m-save')?.classList.remove('menu-btn--save-dirty');
            if (hint) {
                hint.textContent = 'Applied and synced to your cloud account.';
                setTimeout(() => { if (hint.isConnected) hint.textContent = ''; }, 2400);
            }
        } else {
            try { window.markSaveDirty?.(); } catch (_) {}
            if (hint) hint.textContent = result?.offline
                ? 'Applied for this session. Cloud sync is waiting for a connection; use SAVE from the menu after reconnecting.'
                : `Applied, but cloud sync failed: ${result?.error || 'Please use SAVE from the menu.'}`;
        }
        return result;
    })().finally(() => { this._cloudSyncPromise = null; });
    return this._cloudSyncPromise;
}

_markDirty() {
    const hint = document.getElementById('opts-apply-hint');
    if (!hint) return;
    const changed = this._hasPendingChanges();
    hint.textContent = changed ? 'Unsaved changes — press Apply to save and refresh the scene.' : '';
}

_hasPendingChanges() {
    const p = this._pending;
    const s = this.saveData;
    if (JSON.stringify(s.graphics)  !== JSON.stringify(p.graphics))  return true;
    if (JSON.stringify(s.controls) !== JSON.stringify(p.controls)) return true;
    if (JSON.stringify(s.mobile || {}) !== JSON.stringify(p.mobile || {})) return true;
    if (s.cameraHeight !== p.cameraHeight) return true;
    if (s.cameraFov    !== p.cameraFov)    return true;
    if (s.camYFollow   !== p.camYFollow)   return true;
    if ((s.camXFollow ?? 0.7) !== p.camXFollow) return true;
    if (s.camAngle     !== p.camAngle)     return true;
    if (JSON.stringify(SaveData.getHudLayouts(s)) !== JSON.stringify(p.hudLayouts)) return true;
    return false;
}

_applyAndReload() {
    if (!this.saveData.graphics) this.saveData.graphics = {};
    if (!this.saveData.hudLayout) this.saveData.hudLayout = {};
    if (!this.saveData.controls) this.saveData.controls = {};

    if (!this._hasPendingChanges()) {
        // Apply doubles as a safe re-sync for preferences that may have been
        // committed locally by an earlier client but never reached the cloud.
        SaveData.saveNow(this.saveData);
        this._scheduleCloudSettingsSync(0);
        return;
    }

    const graphicsChanged =
        JSON.stringify(this.saveData.graphics) !== JSON.stringify(this._pending.graphics) ||
        this.saveData.cameraHeight !== this._pending.cameraHeight ||
        this.saveData.cameraFov    !== this._pending.cameraFov    ||
        this.saveData.camYFollow   !== this._pending.camYFollow   ||
        (this.saveData.camXFollow ?? 0.7) !== this._pending.camXFollow ||
        this.saveData.camAngle     !== this._pending.camAngle;

    // Commit the staged settings as one transaction. Keep the running Game's
    // per-run stats isolated; the game refresh handler copies only preferences.
    Object.assign(this.saveData.graphics, this._pending.graphics);
    this.saveData.cameraHeight = this._pending.cameraHeight;
    this.saveData.cameraFov    = this._pending.cameraFov;
    this.saveData.camYFollow   = this._pending.camYFollow;
    this.saveData.camXFollow   = this._pending.camXFollow;
    this.saveData.camAngle     = this._pending.camAngle;
    Object.assign(this.saveData.controls, this._pending.controls);
    this.saveData.mobile = Object.assign({}, this._pending.mobile);
    this.saveData.hudLayouts = {
        pc: Object.fromEntries(Object.entries(this._pending.hudLayouts.pc).map(([k, v]) => [k, { ...v }])),
        mobile: Object.fromEntries(Object.entries(this._pending.hudLayouts.mobile).map(([k, v]) => [k, { ...v }])),
    };
    this.saveData.hudLayout = Object.fromEntries(Object.entries(this.saveData.hudLayouts.pc).map(([k, v]) => [k, { ...v }]));

    if (this.audio) this.audio.updateAnalyzerSmoothing();

    // FPS visibility is a lightweight overlay and can be applied immediately;
    // the rest of the graphics settings are rebuilt by the scene-specific path.
    const fpsEl = document.getElementById('fps-counter');
    if (fpsEl) fpsEl.style.display = this.saveData.graphics.showFps ? 'block' : 'none';

    // Save synchronously so a refresh/crash immediately after Apply cannot
    // restore the previous graphics or key-binding values.
    SaveData.saveNow(this.saveData);
    if (window._voidhopApp?.saveData && window._voidhopApp.saveData !== this.saveData) {
        window._voidhopApp.saveData.mobile = Object.assign({}, this._pending.mobile);
        window._voidhopApp.saveData.hudLayouts = this.saveData.hudLayouts;
        window._voidhopApp.saveData.hudLayout = this.saveData.hudLayout;
        SaveData.saveNow(window._voidhopApp.saveData);
    }
    this._scheduleCloudSettingsSync(0);
    const activeGame = window._voidhopApp?.currentGame;
    if (activeGame?.saveData) {
        activeGame.saveData.hudLayouts = this.saveData.hudLayouts;
        activeGame.saveData.hudLayout = this.saveData.hudLayout;
    }
    const activePlayer = activeGame?.player;
    activePlayer?.mobileControls?.updateSettings?.(this._pending.mobile, this._pending.hudLayouts);

    const hint = document.getElementById('opts-apply-hint');
    if (hint) {
        hint.textContent = 'Applied — scene refreshed.';
        setTimeout(() => { if (hint && hint.isConnected) hint.textContent = ''; }, 1600);
    }

    VoidHopEvents.emit('reloadHUD');
    if (graphicsChanged) {
        if (this.context === 'game') {
            VoidHopEvents.emit('reloadGameScene');
        } else {
            VoidHopEvents.emit('reloadMenuScene');
        }
    }
}

    hide(callBack = true) {
        if (this._cloudSyncTimer) {
            clearTimeout(this._cloudSyncTimer);
            this._cloudSyncTimer = null;
            void this._syncCloudSettings();
        }
        if (this._rebindHandler) {
            window.removeEventListener('keydown', this._rebindHandler);
            this._rebindHandler = null;
        }
        if (this._onKey) {
            window.removeEventListener('keydown', this._onKey);
            this._onKey = null;
        }
        const panel = this._panel;
        this._panel = null;
        this._el = null;
        this._hideInProgress = true;
        panel?.close();
        this._hideInProgress = false;
        if (callBack && this.onBack) this.onBack();
    }
}
