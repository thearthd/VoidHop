// Menu - Main menu scene

// Info, Events, and legal panels are managed by infoPanel.js.

class Menu {
    constructor(app, audio, saveData, onPlay, onShop, onOptions) {
        this.app = app;
        this.audio = audio;
        this.saveData = saveData;
        this.onPlay = onPlay;
        this.onShop = onShop;
        this.onOptions = onOptions;
        this._el = null;
this._entities = new EntityPool();
        this._particles = [];
        this._updateBound = this._update.bind(this);
        this._active = false;
        this._ballEntity = null;
        this._ballMat = null;
        this._t = 0;
        this._platformEntity = null;
        this._hoverEntity = null;
        this._flybyObjects = [];
        this._flybyTypes = ['spaceship', 'asteroid', 'spacestation', 'planet'];
        this._flybySpawnTimer = 0.35;
        this._flybySpawnInterval = 1.6;
        this._lastFlybyType = null;
        this._streakParticles = [];
        this._streakMaterials = [];
        this._audioEnergy = 0;
        this._cameraBaseFov = 55;
        this._cameraBasePosition = new pc.Vec3(-1.5, 2.5, 10);
        this._cameraPulse = 0;
        this._cameraBassEnvelope = 0;
        this._cameraBassBaseline = 0;
        this._cameraBeatPulse = 0;
        this._cameraAudioDrive = 0;
        this._cameraPreviousBins = new Float32Array(32);
        this._cameraWaveData = new Float32Array(2048);
        this._cameraWaveBytes = new Uint8Array(2048);
        this._cameraRmsEnvelope = 0;
        this._cameraPulsePrimed = false;
    }

show(assets) {
    this._lastAssets = assets;
    this._active = true;
    this._setupScene(assets);
    this._buildHTML();
    this.audio.playMenuMusic(this.saveData);
    this.app.on('update', this._updateBound);

    // Give the audio element a moment to start, then connect the analyzer.
    // We also retry on first user interaction in case autoplay was blocked.
    setTimeout(() => {
        if (this._active) this._specAnalyzer = this.audio.getMenuAnalyzer();
    }, 400);

    const resumeAnalyzer = () => {
        if (!this._active) return;
        // If autoplay was blocked (for example during saved-session auto-login),
        // retry synchronously inside this real user gesture. Keep the listener
        // installed until the menu closes; a first tap can happen while a song
        // is still being fetched, so a one-shot listener is not reliable.
        this.audio.retryMenuMusicFromGesture?.(this.saveData);
        if (!this._specAnalyzer) {
            this._specAnalyzer = this.audio.getMenuAnalyzer();
        }
        if (this.audio._audioCtx?.state === 'suspended') {
            this.audio._audioCtx.resume().catch?.(() => {});
        }
    };
    this._onResumeAnalyzer = resumeAnalyzer;
    window.addEventListener('pointerdown', resumeAnalyzer, { passive: true });
    window.addEventListener('keydown', resumeAnalyzer);

    if (window.BattlePass) {
        setTimeout(() => BattlePass.showPendingRewards(), 600);
    }
    
        if (window.BattlePass) {
            setTimeout(() => BattlePass.showPendingRewards(), 600);
            this._onLevelUp = () => BattlePass.showPendingRewards();
            VoidHopEvents.on('levelUp', this._onLevelUp);
        }
}
    
_showInfoMenu() {
    showInfoPanel();
}
applyGraphicsSettings() {
    if (this._skyboxUpdateFn) {
        this.app.off('update', this._skyboxUpdateFn);
        this._skyboxUpdateFn = null;
    }
    try { this._cameraFrame?.destroy?.(); } catch (e) {}
    try { this._bgMat?.destroy?.(); } catch (e) {}
    for (const p of this._particles || []) {
        try { p.entity?.render?.meshInstances?.[0]?.material?.destroy?.(); } catch (e) {}
    }
    for (const mat of this._spectrumMats || []) {
        try { mat?.destroy?.(); } catch (e) {}
    }
    for (const mat of this._streakMaterials || []) {
        try { mat?.destroy?.(); } catch (e) {}
    }
    try { this._ballMat?.destroy?.(); } catch (e) {}
    this._cameraFrame = null;
    this._bgMat = null;
    this._starMat = null;
    this._entities.destroyAll();
    this._particles = [];
    this._ballEntity = null;
    this._ballMat = null;
    this._modelEntity = null;
    this._ringEntity = null;
    this._platformEntity = null;
    this._hoverEntity = null;
    this._platformGlowLight = null;
    this._rimLight = null;
    // Also clear spectrum state
    this._spectrumBars = null;
    this._spectrumMats = null;
    this._specLight = null;
    this._flybyObjects = [];
    this._streakParticles = [];
    this._streakMaterials = [];
    this._flybySpawnTimer = 0.35;
    this._audioEnergy = 0;
    this._cameraPulse = 0;
    this._cameraBassEnvelope = 0;
    this._cameraBassBaseline = 0;
    this._cameraBeatPulse = 0;
    this._cameraAudioDrive = 0;
    this._cameraPreviousBins = new Float32Array(32);
    this._cameraWaveData = new Float32Array(2048);
    this._cameraWaveBytes = new Uint8Array(2048);
    this._cameraRmsEnvelope = 0;
    this._cameraPulsePrimed = false;
    this._setupScene(this._lastAssets);
}

_buildSpectrumVisualizer() {
        if (this.saveData.graphics?.menuSpectrum === false) return;

    const BAR_COUNT = this.saveData.graphics?.spectrumBars ?? 32;

    const BAR_WIDTH = this.saveData.graphics?.spectrumBarWidth ?? 0.3;
    const BAR_SPACING = this.saveData.graphics?.spectrumSpacing ?? 0.4;
    const X_OFFSET = this.saveData.graphics?.spectrumXOffset ?? 0;
    const TOTAL_WIDTH = BAR_COUNT * BAR_SPACING;
    const START_X = -TOTAL_WIDTH * 0.5 + BAR_SPACING * 0.5 + X_OFFSET;
    
    // Y position: behind the platform (z=-2), well above the skybox (-3 floor)
    const BASE_Y = -1.8;
    const Z_POS = -5;

    this._spectrumBars = [];
    this._spectrumMats = [];

    // Glow light behind the spectrum
    const specLight = new pc.Entity('spec_light');
    specLight.addComponent('light', {
        type:        'point',
        color:       new pc.Color(0.24, 0.18, 0.78),
        intensity:   0.5,
        range:       10,
        castShadows: false,
    });
    specLight.setPosition(0, 1.5, Z_POS - 0.5);
    this.app.root.addChild(specLight);
    this._entities.push(specLight);
    this._specLight = specLight;

    for (let i = 0; i < BAR_COUNT; i++) {
        const bar = new pc.Entity('spec_bar_' + i);
        bar.addComponent('render', {
            type: 'box',
            castShadows: false,
            receiveShadows: false,
        });

        const x = START_X + i * BAR_SPACING;
        bar.setPosition(x, BASE_Y, Z_POS);
        bar.setLocalScale(BAR_WIDTH, 0.1, BAR_WIDTH * 0.6);
        this.app.root.addChild(bar);
        this._entities.push(bar);

        // Color gradient: cyan on edges, purple in center
        const t = Math.abs((i / (BAR_COUNT - 1)) - 0.5) * 2; // 0 = center, 1 = edge
        const mat = new pc.StandardMaterial();
        mat.diffuse  = new pc.Color(0.05, 0.05, 0.1);
        mat.emissive = new pc.Color(
            t * 0.0  + (1 - t) * 0.6,   // R: purple center
            t * 0.9  + (1 - t) * 0.1,   // G: cyan edges
            t * 1.0  + (1 - t) * 1.0    // B: always bright
        );
        mat.emissiveIntensity = 1.4;
        mat.useLighting = false;
    mat.opacity = this.saveData.graphics?.spectrumOpacity ?? 0.5;

mat.blendType = pc.BLEND_NORMAL;  // already set to BLEND_ADDITIVE, change to this
        mat.update();

        bar.render.meshInstances[0].material = mat;
        // in _buildSpectrumVisualizer, when pushing to _spectrumBars:
this._spectrumBars.push({ entity: bar, baseX: x, baseY: BASE_Y, phase: (i / BAR_COUNT) * Math.PI * 2, z: Z_POS, width: BAR_WIDTH });
        this._spectrumMats.push(mat);
    }
}

_updateSpectrum(t, specTickDt = 1/30) {
    const BAR_COUNT = this._spectrumBars?.length || 0;
    const freqData = this._specAnalyzer ? this.audio.getMenuFrequencyData() : null;

    // Turn the soundtrack into one stable energy signal. Bass hits lead the
    // response; mids and highs add movement without making every transient
    // jerk the camera or the menu model around.
    if (freqData && freqData.length) {
        const averageBand = (start, end) => {
            const limit = Math.min(end, freqData.length);
            if (limit <= start) return 0;
            let total = 0;
            for (let i = start; i < limit; i++) total += freqData[i];
            return total / ((limit - start) * 255);
        };
        const bass = averageBand(0, 9);
        const mids = averageBand(9, 34);
        const highs = averageBand(34, 76);
        // Lift quiet passages without thresholding: bass leads the pulse,
        // while mids/highs keep the camera reacting across the whole track.
        const rawEnergy = bass * 0.58 + mids * 0.27 + highs * 0.15;
        const targetEnergy = Math.max(0.12, Math.min(1, Math.pow(rawEnergy * 7.2, 0.72)));
        const energyAlpha = 1 - Math.exp(-specTickDt * (targetEnergy > this._audioEnergy ? 8.5 : 3.2));
        this._audioEnergy += (targetEnergy - this._audioEnergy) * energyAlpha;
    } else {
        const fallbackEnergy = 0.20 + Math.abs(Math.sin(t * 2.1)) * 0.34;
        this._audioEnergy += (fallbackEnergy - this._audioEnergy) * (1 - Math.exp(-specTickDt * 1.5));
    }

    // The scene still reacts to the music when the visible spectrum is disabled.
    if (!BAR_COUNT) return;

    // Compute volume-independent normalization: find the peak bin value so
    // the spectrum always fills to full height regardless of system volume.
    let freqMax = 1;
    if (freqData && freqData.length >= BAR_COUNT) {
        for (let j = 0; j < freqData.length - 30; j++) {
            if (freqData[j] > freqMax) freqMax = freqData[j];
        }
        const maxDecay = Math.pow(0.1, specTickDt);
        this._freqMaxSmoothed = this._freqMaxSmoothed === undefined
            ? freqMax
            : this._freqMaxSmoothed * maxDecay + freqMax * (1 - maxDecay);
        if (freqMax > this._freqMaxSmoothed) this._freqMaxSmoothed = freqMax;
        freqMax = Math.max(this._freqMaxSmoothed, 10); // floor prevents divide-by-zero on silence
    }

    for (let i = 0; i < BAR_COUNT; i++) {
        const b = this._spectrumBars[i];

        let height;
        if (freqData && freqData.length >= BAR_COUNT) {
            // Map bar index to frequency bin. Bass bins (low i) are most
            // energetic so we spread them across bars with a slight log curve.
            const usableBins = freqData.length - 30;
            const binIndex = Math.floor((i / BAR_COUNT) * usableBins);
            // Normalize against the peak rather than the 0-255 absolute scale,
const raw = freqData[binIndex] / freqMax;
const prev = b.smoothed ?? 0;
if (Math.abs(raw - prev) > 0.02) {
    b.smoothed = raw;
}
height = b.smoothed ?? 0;
        } else {
            // Fallback: animated sine waves when audio isn't available yet
            const norm = i / BAR_COUNT;
            height =
                0.25 * Math.abs(Math.sin(b.phase + t * 2.1)) +
                0.45 * Math.abs(Math.sin(b.phase * 1.7 + t * 3.4)) +
                0.18 * Math.abs(Math.sin(norm * Math.PI * 3 + t * 1.6)) +
                0.12 * Math.abs(Math.sin(norm * Math.PI * 7 + t * 5.0));
        }

        const h = 0.08 + height * (this.saveData.graphics?.spectrumIntensity ?? 3.5);


const bw = this.saveData.graphics?.spectrumBarWidth ?? 0.3;
b.entity.setLocalScale(bw, h, 0.001);
        b.entity.setPosition(b.baseX, b.baseY + h * 0.5, b.z);

        // Emissive intensity pulses with bar height
        const mat = this._spectrumMats[i];
        mat.emissiveIntensity = 0.8 + height * 2.2;
        mat.update();
    }

    if (this._specLight) {
        this._specLight.light.intensity = 1.2 + Math.sin(t * 2.8) * 0.6;
    }
}

_buildAmbientStreaks() {
    if (this.saveData.graphics?.particles === false) return;
    this._streakParticles = [];
    this._streakMaterials = [];
    const makeMaterial = color => {
        const material = new pc.StandardMaterial();
        material.diffuse = new pc.Color(0, 0, 0);
        material.emissive = color;
        material.emissiveIntensity = 0.72;
        material.useLighting = false;
        material.blendType = pc.BLEND_ADDITIVE;
        material.depthWrite = false;
        material.opacity = 0.68;
        material.update();
        this._streakMaterials.push(material);
        return material;
    };
    const cyanMaterial = makeMaterial(new pc.Color(0.10, 0.78, 1.0));
    const violetMaterial = makeMaterial(new pc.Color(0.55, 0.18, 1.0));
    const count = this.saveData.lowDetail ? 18 : 42;
    for (let i = 0; i < count; i++) {
        const entity = new pc.Entity('menu_warp_streak_' + i);
        entity.addComponent('render', { type: 'box', castShadows: false, receiveShadows: false });
        const material = i % 5 === 0 ? violetMaterial : cyanMaterial;
        entity.render.meshInstances[0].material = material;
        const particle = {
            entity, material,
            x: -42 + Math.random() * 66,
            y: -7 + Math.random() * 15,
            z: -7 - Math.random() * 9,
            speed: 17 + Math.random() * 17,
            length: 0.4 + Math.random() * 1.1,
            thickness: 0.008 + Math.random() * 0.009,
            angle: (Math.random() - 0.5) * 7,
        };
        entity.setLocalScale(particle.length, particle.thickness, particle.thickness);
        entity.setPosition(particle.x, particle.y, particle.z);
        entity.setEulerAngles(0, 0, particle.angle);
        this.app.root.addChild(entity);
        this._entities.push(entity);
        this._streakParticles.push(particle);
    }
}

_updateAmbientStreaks(dt, energy) {
    for (const particle of this._streakParticles || []) {
        // Move only on world X: screen left to right, with fixed depth/height.
        particle.x += particle.speed * dt * (1 + energy * 0.08);
        particle.entity.setPosition(particle.x, particle.y, particle.z);
        if (particle.x > 34) {
            particle.x = -38 - Math.random() * 12;
            particle.y = -7 + Math.random() * 15;
            particle.z = -7 - Math.random() * 9;
            particle.speed = 17 + Math.random() * 17;
            particle.length = 0.4 + Math.random() * 1.1;
            particle.angle = (Math.random() - 0.5) * 7;
            particle.entity.setEulerAngles(0, 0, particle.angle);
            particle.entity.setLocalScale(particle.length, particle.thickness, particle.thickness);
        }
    }
}

_buildFlybyObjects() {
    this._flybyObjects = [];
    this._flybySpawnTimer = 0.35;
    this._flybySpawnInterval = 1.45;
    this._lastFlybyType = null;
}

_spawnFlybyObject() {
    if (this.saveData.graphics?.models === false || this._flybyObjects.length >= 4) return;
    const available = this._flybyTypes.filter(type => this._lastAssets?.[type]?.resource);
    if (!available.length) return;
    let choices = available.filter(type => type !== this._lastFlybyType);
    if (!choices.length) choices = available;
    const type = choices[Math.floor(Math.random() * choices.length)];
    const asset = this._lastAssets[type];
    try {
        const entity = asset.resource.instantiateRenderEntity();
        if (!entity) return;
        const scale = 0.18 + Math.random() * 0.24;
        const x = -34 - Math.random() * 5;
        const y = -5.5 + Math.random() * 12;
        const z = -9 - Math.random() * 7;
        const rx = type === 'spaceship' ? 0 : (Math.random() - 0.5) * 14;
        let ry = type === 'spaceship' ? 180 : (Math.random() - 0.5) * 14;
        const rz = type === 'spaceship' ? 0 : (Math.random() - 0.5) * 14;
        entity.setLocalScale(scale, scale, scale);
        entity.setPosition(x, y, z);
        entity.setEulerAngles(rx, ry, rz);
        this.app.root.addChild(entity);
        this._entities.push(entity);
        this._flybyObjects.push({
            entity, type, x, y, z, rx, ry, rz,
            spinDir: Math.random() < 0.5 ? 1 : -1,
            speed: 13 + Math.random() * 8,
            phase: Math.random() * Math.PI * 2,
        });
        this._lastFlybyType = type;
    } catch (error) {
        console.warn('[Menu] Could not create a background fly-by model:', type, error);
    }
}

_updateFlybyObjects(dt, energy) {
    this._flybySpawnTimer -= dt;
    if (this._flybySpawnTimer <= 0) {
        this._spawnFlybyObject();
        this._flybySpawnTimer = this._flybyObjects.length >= 4
            ? 0.55
            : this._flybySpawnInterval + Math.random() * 0.45;
    }
    for (let i = this._flybyObjects.length - 1; i >= 0; i--) {
        const object = this._flybyObjects[i];
        // Preserve depth and cross the background horizontally from left to right.
        object.x += object.speed * dt * (1 + energy * 0.05);
        object.entity.setPosition(
            object.x,
            object.y + Math.sin(this._t * 0.7 + object.phase) * 0.035,
            object.z
        );
        if (object.type === 'spacestation' || object.type === 'planet') object.ry += dt * 20;
        else if (object.type === 'asteroid') {
            object.rx += dt * 25; object.ry += dt * 18; object.rz += dt * 12;
        } else if (object.type === 'spaceship') {
            // Keep its nose aimed to the right; only add a subtle bank, not yaw.
            object.rx = Math.sin(this._t * 0.9 + object.phase) * 2.5;
        }
        object.entity.setEulerAngles(object.rx, object.ry, object.rz);
        if (object.x > 38) {
            try { object.entity.destroy(); } catch (e) {}
            this._entities.remove(object.entity);
            this._flybyObjects.splice(i, 1);
        }
    }
}

_updateCameraBeatPulse(dt) {
    // The menu song can finish loading after Menu.show()'s initial analyzer
    // attempt. Keep retrying until the actual playing menu track is connected.
    const analyzer = this.audio?.getMenuPulseAnalyzer?.() || null;
    this._cameraPulseAnalyzer = analyzer;

    if (!analyzer) {
        // During a refresh the selected music may still be downloading, or
        // autoplay may be waiting for a gesture. Keep the menu camera alive
        // using the smoothed menu energy until the real analyser is available.
        const energy = Math.max(0, Math.min(1, Number(this._audioEnergy) || 0));
        const fallbackTarget = Math.max(0, Math.min(0.7, (energy - 0.08) * 1.15));
        const fallbackAlpha = 1 - Math.exp(-dt * (fallbackTarget > this._cameraAudioDrive ? 8 : 3.5));
        this._cameraAudioDrive += (fallbackTarget - this._cameraAudioDrive) * fallbackAlpha;
        this._cameraRmsEnvelope = this._cameraAudioDrive;
        this._cameraBeatPulse = Math.max(
            this._cameraBeatPulse * Math.exp(-dt * 5),
            fallbackTarget * 0.16
        );
        return;
    }

    // Measure the actual waveform as well as the bass spectrum. The waveform
    // gives a reliable continuous energy envelope; spectral flux adds the
    // sharper kick accents that make the camera feel rhythm-synchronised.
    let rms = 0;
    try {
        const sampleCount = Math.max(1, analyzer.fftSize || 2048);
        if (!this._cameraWaveData || this._cameraWaveData.length !== sampleCount) {
            this._cameraWaveData = new Float32Array(sampleCount);
            this._cameraWaveBytes = new Uint8Array(sampleCount);
        }

        if (typeof analyzer.getFloatTimeDomainData === 'function') {
            analyzer.getFloatTimeDomainData(this._cameraWaveData);
            let sum = 0;
            for (let i = 0; i < sampleCount; i++) {
                const sample = this._cameraWaveData[i];
                sum += sample * sample;
            }
            rms = Math.sqrt(sum / sampleCount);
        } else if (typeof analyzer.getByteTimeDomainData === 'function') {
            analyzer.getByteTimeDomainData(this._cameraWaveBytes);
            let sum = 0;
            for (let i = 0; i < sampleCount; i++) {
                const sample = (this._cameraWaveBytes[i] - 128) / 128;
                sum += sample * sample;
            }
            rms = Math.sqrt(sum / sampleCount);
        }
    } catch (error) {
        // Frequency-based response below remains available if waveform reads fail.
    }

    const data = this.audio?.getMenuPulseFrequencyData?.();
    if (!data || data.length < 18) {
        const energy = Math.max(0, Math.min(1, Number(this._audioEnergy) || 0));
        const fallbackTarget = Math.max(0, Math.min(0.7, (energy - 0.08) * 1.15));
        const rmsTarget = Math.max(0, Math.min(1, (rms - 0.009) / 0.13));
        const target = Math.max(rmsTarget, fallbackTarget);
        const rmsAlpha = 1 - Math.exp(-dt * (target > this._cameraRmsEnvelope ? 22 : 5));
        this._cameraRmsEnvelope += (target - this._cameraRmsEnvelope) * rmsAlpha;
        this._cameraAudioDrive = this._cameraRmsEnvelope;
        this._cameraBeatPulse = Math.max(
            this._cameraBeatPulse * Math.exp(-dt * 4.5),
            fallbackTarget * 0.16
        );
        return;
    }

    let bassSum = 0;
    let weightSum = 0;
    let fluxSum = 0;
    const firstBin = 1;
    const lastBin = 16;

    for (let i = firstBin; i <= lastBin; i++) {
        const weight = 1 - ((i - firstBin) / (lastBin - firstBin)) * 0.38;
        const value = data[i] / 255;
        const previous = this._cameraPreviousBins[i] || 0;
        bassSum += value * weight;
        weightSum += weight;
        fluxSum += Math.max(0, value - previous);
        this._cameraPreviousBins[i] = value;
    }

    const bass = bassSum / Math.max(0.001, weightSum);
    const flux = fluxSum / (lastBin - firstBin + 1);
    const rmsTarget = Math.max(0, Math.min(1, (rms - 0.009) / 0.13));
    const rmsAlpha = 1 - Math.exp(-dt * (rmsTarget > this._cameraRmsEnvelope ? 22 : 5));
    this._cameraRmsEnvelope += (rmsTarget - this._cameraRmsEnvelope) * rmsAlpha;

    if (!this._cameraPulsePrimed) {
        this._cameraBassEnvelope = bass;
        this._cameraBassBaseline = bass;
        this._cameraAudioDrive = Math.max(this._cameraRmsEnvelope, Math.min(1, bass * 2.0));
        this._cameraPulsePrimed = true;
        return;
    }

    const bassAttack = bass > this._cameraBassEnvelope ? 28 : 6;
    const bassAlpha = 1 - Math.exp(-dt * bassAttack);
    this._cameraBassEnvelope += (bass - this._cameraBassEnvelope) * bassAlpha;

    const baselineAlpha = 1 - Math.exp(-dt * 0.8);
    this._cameraBassBaseline += (this._cameraBassEnvelope - this._cameraBassBaseline) * baselineAlpha;

    // Keep a musical low-end drive at all times, with additional pulses for
    // actual kick transients. This is deliberately not a hard beat threshold.
    const bassDrive = Math.max(0, Math.min(1, (this._cameraBassEnvelope - 0.035) * 2.0));
    const bassAccent = Math.max(0, this._cameraBassEnvelope - this._cameraBassBaseline * 0.84);
    const transient = Math.max(0, Math.min(1, bassAccent * 15 + flux * 30));
    this._cameraBeatPulse = Math.max(
        transient,
        this._cameraBeatPulse * Math.exp(-dt * 5.2)
    );

    const driveTarget = Math.max(this._cameraRmsEnvelope * 0.58, bassDrive * 0.58);
    const driveAlpha = 1 - Math.exp(-dt * (driveTarget > this._cameraAudioDrive ? 15 : 4.5));
    this._cameraAudioDrive += (driveTarget - this._cameraAudioDrive) * driveAlpha;
}

_updateSceneDynamics(dt) {
    const energy = Math.max(0, Math.min(1, this._audioEnergy || 0));
    const safeDt = Math.max(0, Math.min(dt, 0.1));
    this._updateCameraBeatPulse(safeDt);

    // Menu camera zoom is tuned independently from gameplay camera settings.
    // The maximum is a hard distance cap, so a value of 3 means the camera can
    // move at most 3 world units closer to its starting position.
    const graphics = this.saveData?.graphics || {};
    const readZoomSetting = (key, fallback, min, max) => {
        const value = Number(graphics[key]);
        return Number.isFinite(value)
            ? Math.max(min, Math.min(max, value))
            : fallback;
    };
    const zoomSpeed = readZoomSetting('menuCameraZoomSpeed', 10, 1, 30);
    const zoomIntensity = readZoomSetting('menuCameraZoomIntensity', 3, 0, 10);
    const maxZoomDistance = readZoomSetting('menuCameraZoomMax', 3, 0, 10);

    if (this._camera?.camera && this._cameraBasePosition) {
        // Read the detector values from this Menu instance. These are updated
        // by _updateCameraBeatPulse() above on every frame.
        const audioDrive = Math.max(0, Math.min(1, Number(this._cameraAudioDrive) || 0));
        const beatPulse = Math.max(0, Math.min(1, Number(this._cameraBeatPulse) || 0));
        const pulseTarget = Math.max(audioDrive, beatPulse);
        const pulseAlpha = 1 - Math.exp(-safeDt * zoomSpeed);
        this._cameraPulse += (pulseTarget - this._cameraPulse) * pulseAlpha;

        const rawZoomDistance = Math.max(0, this._cameraPulse) * zoomIntensity;
        const zoomDistance = Math.min(maxZoomDistance, rawZoomDistance);
        this._camera.setPosition(
            this._cameraBasePosition.x,
            this._cameraBasePosition.y,
            this._cameraBasePosition.z - zoomDistance
        );
        this._camera.camera.fov = this._cameraBaseFov;
    }

    const ballY = 1.05 + Math.sin(this._t * 1.1) * 0.22;
    if (this._ballEntity) {
        const scale = 1.25 * (1 + energy * 0.035);
        this._ballEntity.setPosition(0, ballY, 2);
        this._ballEntity.setLocalScale(scale, scale, scale);
    }
    if (this._ringEntity) this._ringEntity.setPosition(0, ballY, 2);
    if (this._hoverEntity) this._hoverEntity.setPosition(0, -1 + Math.sin(this._t * 0.8) * 0.045, 2);
    if (this._specLight?.light) this._specLight.light.intensity = 0.45 + energy * 0.45;
    this._updateAmbientStreaks(dt, energy);
    this._updateFlybyObjects(dt, energy);
}

_setupScene(assets) {
    const cam = new pc.Entity('menu_cam');
    this._cameraBaseFov = 55;
    this._cameraBasePosition = new pc.Vec3(-1.5, 2.5, 10);
    this._cameraPulse = 0;
    cam.addComponent('camera', {
        fov: this._cameraBaseFov,
        clearColor: new pc.Color(0, 0, 0, 0),
        nearClip: 0.1,
        farClip: 200,
    });
    cam.setPosition(-1.5, 2.5, 10);
    cam.setEulerAngles(-6, 2, 0);
    this.app.root.addChild(cam);
    this._entities.push(cam);
    this._camera = cam;

// WITH THIS:
const postFxEnabled = !this.saveData.graphics || this.saveData.graphics.cameraFrame !== false;
if (postFxEnabled) {
    try {
        const cameraFrame = new pc.CameraFrame(this.app, cam.camera);
        cameraFrame.bloom.enabled   = true;
        cameraFrame.bloom.intensity = 0.08;
        cameraFrame.bloom.blurLevel = 1;
        cameraFrame.update();
        this._cameraFrame = cameraFrame;
    } catch(e) { console.warn('Bloom unavailable', e); }
}

    // Neutral studio key, soft front fill, and restrained cyan/violet rims.
    this.app.scene.ambientLight = new pc.Color(0.24, 0.25, 0.33);
    this.app.scene.skyboxIntensity = 0;

    const keyLight = new pc.Entity('menu_key_light');
    keyLight.addComponent('light', {
        type: 'directional',
        color: new pc.Color(0.94, 0.96, 1.0),
        intensity: 1.35,
        castShadows: false,
    });
    keyLight.setEulerAngles(32, -28, 0);
    this.app.root.addChild(keyLight);
    this._entities.push(keyLight);

    const addMenuPointLight = (name, color, intensity, range, position) => {
        const light = new pc.Entity(name);
        light.addComponent('light', {
            type: 'point',
            color,
            intensity,
            range,
            castShadows: false,
        });
        light.setPosition(position[0], position[1], position[2]);
        this.app.root.addChild(light);
        this._entities.push(light);
        return light;
    };

    // White front light reveals the equipped ball and the front facets of the
    // platform; cyan/violet lights only add edge separation from behind.
    addMenuPointLight(
        'menu_front_fill',
        new pc.Color(0.82, 0.90, 1.0),
        2.0,
        15,
        [-2.5, 3.4, 6.0]
    );
    addMenuPointLight(
        'menu_cyan_rim',
        new pc.Color(0.10, 0.66, 1.0),
        1.1,
        12,
        [3.5, 2.0, -3.0]
    );
    addMenuPointLight(
        'menu_violet_fill',
        new pc.Color(0.42, 0.18, 0.92),
        0.55,
        10,
        [-4.0, -0.1, 0.0]
    );

        // Skybox box (respects graphics.skybox setting)        // Skybox box (respects graphics.skybox setting)
        const skyboxEnabled = !this.saveData.graphics || this.saveData.graphics.skybox !== false;
        this.app.scene.skyboxIntensity = 0;
        const { box, bgMat, updateFn: skyboxUpdateFn } = SceneUtils.createSkyboxBox(
            this.app, cam, { scale: [190, 100, 75], name: 'menu_bg_box' }
        );
        box.setPosition(0, 10, 0);
        this._entities.push(box);
        this._bgMat = bgMat;
        this._skyboxUpdateFn = skyboxUpdateFn;
        this.app.on('update', skyboxUpdateFn);

        const skyAsset = assets && assets['skyboxTex'];
        if (skyboxEnabled) {
            SceneUtils.applySkyboxTexture(bgMat, skyAsset, box);
        }

        // Build platform + hover effect + ball (platform/hover respect models setting)
        const modelsEnabled = !this.saveData.graphics || this.saveData.graphics.models !== false;
        if (modelsEnabled) {
            this._buildPlatformScene();
        }
        this._buildBallEntity();

        // Ambient particles
        if (!this.saveData.graphics || this.saveData.graphics.stars !== false) {
            const stars = SceneUtils.spawnStars(this.app, {
                count:   80,
                spread:  30,
                yOffset: 0,
                zMin:    -5,
                zRange:  50,
                sizeMin: 0.01,
                sizeMax: 0.06,
            });
            for (const s of stars) {
                this._entities.push(s.entity);
                this._particles.push({
                    entity:    s.entity,
                    tw:        s.twinkle,
                    spd:       s.speed,
                    baseScale: s.entity.getLocalScale().x,
                });
            }
            // Keep a shared mat reference for the _starMat property consumers
            if (stars.length) this._starMat = stars[0].mat;
        }

        this._buildAmbientStreaks();
        this._buildFlybyObjects();
    }

_buildPlatformScene() {
    const platformAsset = this._lastAssets?.menu_platform || this._lastAssets?.preload_tile_void_platform;
    const onPlatformLoaded = () => {
        if (!platformAsset?.resource || typeof platformAsset.resource.instantiateRenderEntity !== 'function') {
            console.warn('[Menu] Preloaded platform asset is unavailable');
            return;
        }

        const platformRoot = new pc.Entity('platform_root');
        this.app.root.addChild(platformRoot);
        this._entities.push(platformRoot);
        const model = platformAsset.resource.instantiateRenderEntity();
        model.setLocalScale(10, 3.2, 3.2);
        model.setPosition(0, -2, 1);
        platformRoot.addChild(model);
        this._platformEntity = platformRoot;

        const renders = model.findComponents('render');
        renders.forEach(render => {
            render.meshInstances.forEach(mi => {
                const mat = mi.material.clone();
                // Give the menu platform a dark amethyst-metal finish instead
                // of the flat neutral-grey material that swallowed the scene.
                mat.emissive = new pc.Color(0.008, 0.005, 0.022);
                mat.emissiveIntensity = 0.06;
                mat.diffuse = new pc.Color(0.58, 0.55, 0.70);
                mat.specular = new pc.Color(0.40, 0.39, 0.54);
                mat.metalness = 0.38;
                mat.gloss = 0.68;
                mat.useMetalness = true;
                // Only an authored emissive map should emit light. Reusing the
                // diffuse texture here made the whole platform appear self-lit.
                mat.emissiveMap = mi.material.emissiveMap || null;
                mat.update();
                mi.material = mat;
            });
        });
    };

    if (platformAsset?.resource) onPlatformLoaded();
    else if (platformAsset) platformAsset.once('load', onPlatformLoaded);
    else console.warn('[Menu] Main menu platform was not included in the initial preload.');

    const hoverAsset = this._lastAssets?.menu_hover || this.app.assets.find('menu_hover');
    const onHoverLoaded = () => {
        if (!hoverAsset?.resource) return;
        const hoverRoot = new pc.Entity('hover_root');
        this.app.root.addChild(hoverRoot);
        this._entities.push(hoverRoot);
        const hoverModel = hoverAsset.resource.instantiateRenderEntity();
        hoverModel.setLocalScale(1.6, 1.6, 1.6);
        hoverRoot.addChild(hoverModel);
        this._hoverEntity = hoverRoot;
        hoverRoot.setPosition(0, -1, 2);
    };

    if (hoverAsset?.resource) onHoverLoaded();
    else if (hoverAsset) hoverAsset.once('load', onHoverLoaded);
    this._buildSpectrumVisualizer();
}

    _buildHTML() {
        this._el = document.createElement('div');
        this._el.id = 'menu-overlay';
// Replace your _buildHTML() innerHTML with this version
this._el.innerHTML = `
    <div class="menu-content">
        <div class="menu-top">
            <div class="menu-logo">
<img class="logo-img" src="${ASSET_URLS.logo}" alt="VoidHop">
            </div>

            <div class="menu-tagline-wrap">
                <div class="menu-tagline">VOIDHOP</div>
                <div class="menu-subtag">HOP INTO THE VOID</div>
            </div>

<div class="menu-stats">
            ${VoidUI.stat('COINS', this.saveData.coins, { valueId: 'menu-stat-coins-num', iconUrl: ASSET_URLS.tex_coin })}
            ${VoidUI.stat('LEVEL', this.saveData.level || 1, { valueId: 'menu-stat-level' })}
            ${VoidUI.stat('FRAGMENTS', this.saveData.fragments || 0, { valueId: 'menu-stat-fragments-num', iconUrl: ASSET_URLS.tex_fragment, valueClassName: 'menu-fragments-value' })}
        </div>

<div class="menu-xp-wrap">
            <div class="menu-xp-label">
                <span id="menu-xp-lvl-text">LVL ${this.saveData.level || 1}</span>
                <span id="menu-xp-num-text">${(this.saveData.xp || 0).toLocaleString()} / 10,000 XP</span>
            </div>
            <div class="menu-xp-bar-bg">
                <div class="menu-xp-bar-fill" id="menu-xp-bar-fill"></div>
            </div>
        </div>

        <div class="menu-buttons">
            ${[
                ['m-play', 'PLAY', '▶', 'primary'], ['m-save', 'SAVE', '💾', 'save'],
                ['m-levels', 'LEVELS', '⊞', ''], ['m-leaderboards', 'LEADERBOARDS', '🏆', ''],
                ['m-shop', 'SHOP', '◈', ''], ['m-battlepass', 'VOID PASS', '⚔', ''],
                ['m-inventory', 'INVENTORY', '🎒', ''], ['m-quests', 'QUESTS', '⚡', ''],
                ['m-options', 'OPTIONS', '⚙', ''], ['m-account', 'ACCOUNT', '👤', ''],
                ['m-notifications', 'NOTIFICATIONS', '🔔', ''], ['m-info', 'INFO', 'ℹ', 'sm'],
            ].map(([id, label, icon, variant]) => VoidUI.menuButton(label, {
                id, icon, badge: variant === 'save' ? '●' : '',
                variant: variant === 'primary' ? 'primary' : '',
                className: variant === 'save' ? 'menu-btn--save' : variant === 'sm' ? 'menu-btn--sm' : ''
            })).join('')}
        </div>

<div class="menu-footer">
            <div class="menu-tip">WELCOME TO VOIDHOP</div>
            <div class="menu-tip-sub">PRESS PLAY WHEN YOU ARE READY</div>
        </div>

    </div>
    <div class="menu-client-version" aria-label="Client version ${VoidUI.esc(VOIDHOP.VERSION)} build ${Number(VOIDHOP.BUILD_VERSION) || 0}">v${VoidUI.esc(VOIDHOP.VERSION)} · BUILD ${Number(VOIDHOP.BUILD_VERSION) || 0}</div>
    <div class="menu-corner-tl"></div>
    <div class="menu-corner-br"></div>
    <div class="menu-scanline"></div>
`;
        document.body.appendChild(this._el);
        const initialXpFill = this._el.querySelector('#menu-xp-bar-fill');
        if (initialXpFill) initialXpFill.style.width = `${Math.min(100, ((this.saveData.xp || 0) / 10000) * 100).toFixed(1)}%`;
        
        const eventsTrigger = document.createElement('button');
        eventsTrigger.type = 'button';
        eventsTrigger.className = 'menu-events-trigger';
        eventsTrigger.setAttribute('aria-label', "What's New and Events");
        eventsTrigger.title = 'Events';
        const eventsArtWrap = document.createElement('span');
        eventsArtWrap.className = 'menu-events-art-wrap';
        const sideImg = document.createElement('img');
        sideImg.src = ASSET_URLS.bg_updateboard;
        sideImg.className = 'menu-updateboard-trigger';
        sideImg.alt = '';
        sideImg.draggable = false;
        const eventsBadge = document.createElement('span');
        eventsBadge.className = 'menu-events-new-badge';
        eventsBadge.textContent = '!';
        eventsBadge.hidden = true;
        eventsBadge.setAttribute('aria-label', 'New events since you last viewed this tab');
        // The wrapper is the positioning reference for the badge. Keeping the
        // image and badge in the same measured box prevents the badge drifting
        // above the artwork on mobile/browser zoom levels.
        eventsArtWrap.append(sideImg, eventsBadge);
        eventsTrigger.append(eventsArtWrap);
        // The wrapper sizes naturally to the image's intrinsic aspect ratio.
        // Do not force a fixed image height: object-fit letterboxing would put
        // the visible artwork below the image box and make the badge appear to
        // float above its top edge.
        eventsTrigger.addEventListener('click', () => window.InfoPanel?.showEvents());
        document.body.appendChild(eventsTrigger);
        this._sideImg = eventsTrigger;
        // A new game launch always checks for the newest Events data once.
        // Reopening the panel afterward uses the 60-second session cache.
        window.InfoPanel?.refreshEventIndicator?.(true);
        if (this._eventPollTimer) clearInterval(this._eventPollTimer);
        this._eventPollTimer = setInterval(() => {
            if (this._active && document.getElementById('menu-overlay')) window.InfoPanel?.refreshEventIndicator?.();
            else { clearInterval(this._eventPollTimer); this._eventPollTimer = null; }
        }, 60_000);
        window.NotificationsUI?.startMenuPolling?.();



        document.getElementById('m-play').onclick       = () => this.onPlay();
        document.getElementById('m-levels').onclick     = () => this._showLevelsMsg();
        document.getElementById('m-leaderboards').onclick = () => window.LeaderboardUI?.showBoard('easy');
        document.getElementById('m-info').onclick       = () => this._showInfoMenu();
        document.getElementById('m-notifications').onclick = () => window.NotificationsUI?.show();
        document.getElementById('m-shop').onclick       = () => this.onShop();
        document.getElementById('m-options').onclick    = () => this.onOptions();
        document.getElementById('m-account').onclick    = () => {
            if (window.AccountSettings) AccountSettings.show();
            else VoidUI.toast('Account settings unavailable', { detail: 'Please reload the page.', tone: 'danger', icon: '⚠' });
        };
        document.getElementById('m-battlepass').onclick = () => {
            if (window.BattlePass) BattlePass.showPanel(this.saveData);
        };
document.getElementById('m-inventory').onclick = () => {
    if (window.InventorySystem) InventorySystem.showPanel(this.saveData, (equippedId) => {
        this.refreshBall();
        const bundle = (typeof SKINS !== 'undefined') && SKINS.getTileBundle(equippedId);
        if (bundle) {
            loader.loadBundle(bundle, BUNDLE_SLOT_MAP, () => {});
        }
    });
};

document.getElementById('m-quests').onclick = () => {
    if (window.QuestSystem) QuestSystem.showPanel(this.saveData);
};

// ADD THIS RIGHT AFTER:
const saveBtn = document.getElementById('m-save');
if (saveBtn) {
    if (!Auth.isLoggedIn()) saveBtn.hidden = true;

const accountBtn = document.getElementById('m-account');
if (accountBtn && !Auth.isLoggedIn()) accountBtn.hidden = true;
const notificationsBtn = document.getElementById('m-notifications');
if (notificationsBtn && !Auth.isLoggedIn()) notificationsBtn.hidden = true;
    if (localStorage.getItem('voidhop_saveDirty') === '1') {
        saveBtn.classList.add('menu-btn--save-dirty');
    }
    saveBtn.addEventListener('click', async () => {
        if (!Auth.isLoggedIn()) return;
        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
            saveBtn.textContent = '⚠ ONLINE REQUIRED';
            setTimeout(() => { saveBtn.innerHTML = '<span class=\"btn-icon\">💾</span> SAVE'; }, 1800);
            return;
        }

// In menu.js saveBtn click handler, replace the cooldown block:
const remaining = VoidHopDB.getSaveCooldownRemaining();
if (remaining > 0 && this.saveData.pendingRuns && this.saveData.pendingRuns.length) {
    const secs = Math.ceil(remaining / 1000);
    saveBtn.textContent = `⏳ WAIT ${secs}s`;
    setTimeout(() => { saveBtn.innerHTML = '<span class=\"btn-icon\">💾</span> SAVE'; }, 1500);
    return;
}

        saveBtn.disabled = true;
        saveBtn.textContent = '💾 SAVING...';
        const result = await VoidHopDB.pushSave(this.saveData);
            if (result.ok) {
                VoidHopDB.markSaved();
                localStorage.removeItem('voidhop_saveDirty');
                saveBtn.classList.remove('menu-btn--save-dirty');
                saveBtn.textContent = '💾 SAVED!';
                this.refreshStats();
                setTimeout(() => { saveBtn.innerHTML = '<span class="btn-icon">💾</span> SAVE'; }, 1800);
            } else {
            saveBtn.textContent = '⚠ SAVE FAILED';
            setTimeout(() => { saveBtn.innerHTML = '<span class="btn-icon">💾</span> SAVE'; }, 2000);
        }
        saveBtn.disabled = false;
    });
}

        document.getElementById('m-quests').onclick     = () => {
            if (window.QuestSystem) QuestSystem.showPanel(this.saveData);
        };

this._onXpChanged = (e) => {
    const fill = document.getElementById('menu-xp-bar-fill');
    const numText = document.getElementById('menu-xp-num-text');
    const lvlText = document.getElementById('menu-xp-lvl-text');
    const statLevel = document.getElementById('menu-stat-level');
    if (fill) fill.style.width = Math.min(100, (e.detail.xp / QuestSystem.XP_PER_LEVEL) * 100).toFixed(1) + '%';
    if (numText) numText.textContent = `${e.detail.xp.toLocaleString()} / ${QuestSystem.XP_PER_LEVEL.toLocaleString()} XP`;
    if (lvlText) lvlText.textContent = `LVL ${e.detail.level}`;
    if (statLevel) statLevel.textContent = e.detail.level;
    this.refreshCoins();
};
        document.addEventListener('xpChanged', this._onXpChanged);

this._onRunEnded = () => { this.refreshCoins(); };
window.addEventListener('runEnded', this._onRunEnded);


    }

    _showLevelsMsg() {
        return VoidUI.openMenuPanel({
            id: 'levels-msg',
            title: 'LEVELS',
            subtitle: 'LEVEL SELECTION',
            icon: '⊞',
            size: 'sm',
            body: VoidUI.empty('COMING SOON', 'Level selection will be available in a future update.', '⊞'),
            closeText: 'CLOSE',
            closePlacement: 'footer',
        });
    }


_update(dt) {
    if (!this._active) return;
    this._t += dt;

    if (this._ballEntity) {
        const y = 1.05 + Math.sin(this._t * 1.1) * 0.22;
        this._ballEntity.setPosition(0, y, 2);
        this._ballEntity.setEulerAngles(this._t * 12, this._t * 22, Math.sin(this._t * 0.6) * 8);

        if (this._ringEntity) {

            this._ringEntity.setPosition(0, y, 2);
    this._ringAngle = (this._ringAngle || 0) + 60 * dt;
    this._ringSway = (this._ringSway || 0) + dt;
    this._ringEntity.setEulerAngles(0, this._ringAngle, Math.sin(this._ringSway * 0.9) * 20);
        }
    }

    if (!this.saveData.graphics || this.saveData.graphics.stars !== false) {
        this._particles.forEach(p => {
            p.tw += dt * p.spd;
            const s = p.baseScale * (Math.sin(p.tw) * 0.3 + 0.9);
            p.entity.setLocalScale(s, s, s);
        });
    }
const specFps = this.saveData.graphics?.spectrumFps ?? 30;
const specInterval = 1 / specFps;
this._specAccum = (this._specAccum || 0) + dt;
if (this._specAccum >= specInterval) {
    this._specAccum -= specInterval;
    this._updateSpectrum(this._t, specInterval);
}

    this._updateSceneDynamics(dt);
}

_buildBallEntity() {
    const skinToken = (this._menuSkinToken || 0) + 1;
    this._menuSkinToken = skinToken;
    const ball = new pc.Entity('menu_ball');
    this.app.root.addChild(ball);

const equippedId = this.saveData.equipped?.ball_skin || this.saveData.equippedSkin || 'voidball';
    const skinDef = (typeof SKINS !== 'undefined') ? SKINS.getBallSkin(equippedId) : null;
    const modelUrl = SKINS.resolveModelUrl(equippedId);

    ball.setLocalScale(1.25, 1.25, 1.25);
    ball.setPosition(0, 1.05, 2);

    if (modelUrl) {
        const attachSkin = (skinAsset) => {
            if (!skinAsset?.resource || !this._active || this._menuSkinToken !== skinToken || !ball.enabled || !ball.parent) return;
            try {
                const model = skinAsset.resource.instantiateRenderEntity();
                model.setLocalScale(1, 1, 1);
                ball.addChild(model);
                this._modelEntity = model;
                if (skinDef && skinDef.ringModel) this._buildRingEntity(skinDef.ringModel, skinToken);
            } catch (e) {
                console.warn('[Menu] Ball skin preview could not be instantiated:', e);
                // Do not substitute a placeholder sphere for a failed required model.
                if (window.VoidUI?.toast) VoidUI.toast('Ball preview could not load', {
                    detail: 'The model file was downloaded but could not be prepared. Try again later.',
                    tone: 'warning', icon: '⚠'
                });
            }
        };

        const cachedSkinAsset = VoidHopResourceCache.getPcAsset(this.app, 'container', modelUrl);
        if (cachedSkinAsset?.resource) {
            attachSkin(cachedSkinAsset);
        } else {
            VoidHopResourceCache.loadPcAsset(this.app, 'container', modelUrl)
                .then(attachSkin)
                .catch(err => {
                    console.warn('[Menu] Ball skin asset failed after retries:', err);
                    if (this._active && this._menuSkinToken === skinToken && ball.parent) {
                        try { ball.destroy(); } catch (e) {}
                        this._entities.remove(ball);
                        if (this._ballEntity === ball) this._ballEntity = null;
                    }
                    if (window.VoidUI?.toast) VoidUI.toast('Ball preview could not load', {
                        detail: 'The preview was not displayed. Check your connection and try again later.',
                        tone: 'warning', icon: '⚠'
                    });
                });
        }
    } else {
        ball.addComponent('render', { type: 'sphere', castShadows: false });
        this._ballMat = new pc.StandardMaterial();
        const skinColors = {
            default: [new pc.Color(0.6, 0.0, 1.0), new pc.Color(0.3, 0.0, 0.6)],
            beachball: [new pc.Color(0.0, 1.0, 0.8), new pc.Color(0.0, 0.5, 0.8)],
            galaxy:  [new pc.Color(0.8, 0.8, 1.0), new pc.Color(0.1, 0.0, 0.4)],
            phantom: [new pc.Color(0.5, 0.5, 0.6), new pc.Color(0.1, 0.1, 0.15)],
            inferno: [new pc.Color(1.0, 0.5, 0.0), new pc.Color(0.8, 0.1, 0.0)],
            crystal: [new pc.Color(0.6, 0.9, 1.0), new pc.Color(0.0, 0.5, 0.8)],
            quantum_sphere: [new pc.Color(0.25, 0.55, 1.0), new pc.Color(0.08, 0.18, 0.75)],
        };
        const c = skinColors[equippedId] || skinColors.default;
        this._ballMat.diffuse = c[0];
        this._ballMat.emissive = c[1];
        this._ballMat.emissiveIntensity = 0.8;
        this._ballMat.metalness = 0.8;
        this._ballMat.gloss = 0.9;
        this._ballMat.useMetalness = true;
        this._ballMat.update();
        if (ball.render && ball.render.meshInstances[0]) {
            ball.render.meshInstances[0].material = this._ballMat;
        }
    }

    this._entities.push(ball);
    this._ballEntity = ball;
}

_buildRingEntity(ringModelUrl, skinToken = this._menuSkinToken) {
    const attach = ringAsset => {
        if (!ringAsset?.resource || !this._active || this._menuSkinToken !== skinToken) return;
        try {
            const ring = ringAsset.resource.instantiateRenderEntity();
            ring.setLocalScale(1.25, 1.25, 1.25);
            ring.setPosition(0, 1.05, 2);
            this.app.root.addChild(ring); // sibling so it doesn't inherit ball rotation
            this._ringEntity = ring;
            this._ringAngle = 0;
            this._ringSway = 0;
            this._entities.push(ring);
        } catch (e) {
            console.warn('[Menu] Ball ring could not be instantiated:', e);
            if (this._modelEntity) {
                try { this._modelEntity.destroy(); } catch (err) {}
                this._modelEntity = null;
            }
            if (window.VoidUI?.toast) VoidUI.toast('Ball preview could not load', {
                detail: 'A required part of this model could not be prepared. Try again later.',
                tone: 'warning', icon: '⚠'
            });
        }
    };

    const cachedRingAsset = VoidHopResourceCache.getPcAsset(this.app, 'container', ringModelUrl);
    if (cachedRingAsset?.resource) attach(cachedRingAsset);
    else VoidHopResourceCache.loadPcAsset(this.app, 'container', ringModelUrl)
        .then(attach)
        .catch(err => {
            console.warn('[Menu] Ball ring asset failed after retries:', err);
            if (this._active && this._menuSkinToken === skinToken) {
                if (this._modelEntity) { try { this._modelEntity.destroy(); } catch (e) {} this._modelEntity = null; }
                if (this._ringEntity) { try { this._ringEntity.destroy(); } catch (e) {} this._ringEntity = null; }
            }
        });
}

refreshBall() {
    this._menuSkinToken = (this._menuSkinToken || 0) + 1;
    if (this._ringEntity) {
        try { this._ringEntity.destroy(); } catch(err){}
        this._entities.remove(this._ringEntity);
        this._ringEntity = null;
    }
    if (this._ballEntity) {
        try { this._ballEntity.destroy(); } catch(err){}
        this._entities.remove(this._ballEntity);
    }
    this._ballEntity = null;
    this._ballMat = null;
    this._modelEntity = null;
    this._buildBallEntity();
}

refreshCoins() {
    if (!this._el) return;
    const coinCount = this._el.querySelector('.coin-count');
if (coinCount) coinCount.textContent = `${(this.saveData.coins)} VOID COINS`;

    const coinsNum = this._el.querySelector('#menu-stat-coins-num');
if (coinsNum) coinsNum.textContent = (this.saveData.coins);


    const fragNum = this._el.querySelector('#menu-stat-fragments-num');
    if (fragNum) fragNum.textContent = this.saveData.fragments || 0;
}

refreshStats() {
    const coinsEl = document.getElementById('menu-stat-coins-num');
    const levelEl = document.getElementById('menu-stat-level');
    const xpFill  = document.getElementById('menu-xp-bar-fill');
    const xpNum   = document.getElementById('menu-xp-num-text');
    const xpLvl   = document.getElementById('menu-xp-lvl-text');
    const fragEl  = document.getElementById('menu-stat-fragments-num');
    if (coinsEl) coinsEl.textContent = (this.saveData.coins ?? 0);
    if (levelEl) levelEl.textContent = this.saveData.level ?? 1;
    if (xpFill)  xpFill.style.width = Math.min(100, ((this.saveData.xp || 0) / 10000) * 100).toFixed(1) + '%';
    if (xpNum)   xpNum.textContent  = `${(this.saveData.xp || 0).toLocaleString()} / 10,000 XP`;
    if (xpLvl)   xpLvl.textContent  = `LVL ${this.saveData.level || 1}`;
    if (fragEl)  fragEl.textContent = this.saveData.fragments ?? 0;
}

hide(cleanup = true) {
    this._menuSkinToken = (this._menuSkinToken || 0) + 1;
    if (this._eventPollTimer) { clearInterval(this._eventPollTimer); this._eventPollTimer = null; }
    window.NotificationsUI?.stopMenuPolling?.();
    if (this._sideImg) { this._sideImg.remove(); this._sideImg = null; }
    this._active = false;
    this._specAnalyzer = null;
    if (this._onResumeAnalyzer) {
        window.removeEventListener('pointerdown', this._onResumeAnalyzer);
        window.removeEventListener('keydown', this._onResumeAnalyzer);
        this._onResumeAnalyzer = null;
    }
    if (cleanup) this.audio.cleanupMenuAnalyzer();
if (this._onLevelUp)   { VoidHopEvents.off('levelUp', this._onLevelUp); this._onLevelUp = null; }
if (this._onXpChanged) { document.removeEventListener('xpChanged', this._onXpChanged); this._onXpChanged = null; }
if (this._onRunEnded)  { window.removeEventListener('runEnded', this._onRunEnded); this._onRunEnded = null; }
    this.app.off('update', this._updateBound);
    if (this._skyboxUpdateFn) {
        this.app.off('update', this._skyboxUpdateFn);
        this._skyboxUpdateFn = null;
    }
        if (this._el) { this._el.remove(); this._el = null; }
        if (cleanup) {
            try { this._cameraFrame?.destroy?.(); } catch (e) {}
            try { this._bgMat?.destroy?.(); } catch (e) {}
            try { this._ballMat?.destroy?.(); } catch (e) {}
            for (const p of this._particles || []) {
                try { p.entity?.render?.meshInstances?.[0]?.material?.destroy?.(); } catch (e) {}
            }
            for (const mat of this._spectrumMats || []) {
                try { mat?.destroy?.(); } catch (e) {}
            }
            for (const mat of this._streakMaterials || []) {
                try { mat?.destroy?.(); } catch (e) {}
            }
            this._streakMaterials = [];
            this._streakParticles = [];
            this._flybyObjects = [];
            this._cameraFrame = null;
            this._bgMat = null;
            this._ballMat = null;
            this._starMat = null;
            this._entities.destroyAll();
            this._particles = [];
            this._spectrumBars = null;
            this._spectrumMats = null;
            this._ringEntity = null;
            this._ballEntity = null;
            this._modelEntity = null;
            this._platformEntity = null;
            this._hoverEntity = null;
            this.audio.stopMusic();
        }

        
    }

    cleanup() { this.hide(true); }
}