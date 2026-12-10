// Tutorial - First-run guided walkthrough
// Freezes world movement, places one huge platform, teaches move/jump/slam/boost in order.
//
// USAGE (in Game.init, after player is created):
//   if (!saveData.hasSeenTutorial) {
//       this.tutorial = new Tutorial(this.app, this.player, this.tileManager, this.saveData);
//       this.tutorial.start();
//   }
//
// DEPENDENCIES: Player, TileManager, SaveData, VOIDHOP constants, PlayCanvas (pc)

class Tutorial {
    /**
     * @param {pc.Application} app
     * @param {Player}         player
     * @param {TileManager}    tileManager
     * @param {object}         saveData   - live saveData object (we write hasSeenTutorial = true)
     * @param {function}       onComplete - called when tutorial ends so Game can resume normally
     */
    constructor(app, player, tileManager, saveData, onComplete) {
        this.app         = app;
        this.player      = player;
        this.tileManager = tileManager;
        this.saveData    = saveData;
        this.onComplete  = onComplete || (() => {});

        this._active      = false;
        this._step        = 0;       // 0 = move, 1 = jump, 2 = slam, 3 = boost, 4 = done
        this._platform    = null;    // big tutorial tile entity
        this._overlay     = null;    // DOM overlay
        this._listenKeys  = null;    // bound key listener for step detection
        this._listenMobileAction = null;

        // We track whether the action for each step has been performed
        this._stepDone    = false;
        this._waitingForGround = false; // some steps wait for landing before advancing
        this._completed = false;
        this._powerupDemo = null;
    }

    // ─────────────────────────────────────────────────────────────
    //  Public API
    // ─────────────────────────────────────────────────────────────

    start() {
        if (this._active) return;
        this._active = true;

        this._freezeWorld();
        this._spawnPlatform();
        this._buildOverlay();
        this._showStep(0);
        this._bindKeys();
    }

    /**
     * Call this from Game._update every frame while tutorial is active.
     * Returns true if the tutorial is still running, false once finished.
     */
update(dt) {
    if (!this._active) return false;

    // Keep platform stationary
    if (this._platform) {
        const pos = this._platform.getPosition();
        this._platform.setPosition(pos.x, pos.y, this._PLATFORM_Z);
    }

    if (this._powerupDemo?.name === 'tutorial_powerup_pivot') {
        this._powerupDemo.rotateLocal(0, dt * 35, 0);
    }

    // Step 2 (slam): detect the moment isSlamming becomes true
    if (this._step === 2 && !this._stepDone) {
        if (this.player.isSlamming) {
            this._stepDone = true;
            this._waitingForGround = true;
        }
    }

    // Step 2: wait for landing after slam before advancing
    if (this._step === 2 && this._waitingForGround && this.player.isGrounded) {
        this._waitingForGround = false;
        this._advance();
    }

    return true;
}

    /** Clean up everything – call from Game.cleanup() to be safe */
    cleanup() {
        this._active = false;
        this._removeOverlay();
        this._destroyPlatform();
        this._unfreezeWorld();
        if (this._listenKeys) {
            window.removeEventListener('keydown', this._listenKeys);
            this._listenKeys = null;
        }
        if (this._listenMobileAction) {
            window.removeEventListener('voidhop:mobile-action', this._listenMobileAction);
            this._listenMobileAction = null;
        }
    }

    // ─────────────────────────────────────────────────────────────
    //  World freeze helpers
    // ─────────────────────────────────────────────────────────────

    /** Stop the world scrolling and disable normal tile spawning */
    _freezeWorld() {
        // Store original speed so we can restore
        this._originalSpeed = this.tileManager.speed;
        this._originalLowDetail = this.tileManager.lowDetail;
        this.tileManager.lowDetail = false; // show normal/default tile quality in the tutorial
        this.tileManager.speed = 0;

        // Temporarily hide the live tiles. Keep their objects and active flags
        // intact so replaying the tutorial from Pause can restore the exact run.
        this._originalActiveTiles = Array.isArray(this.tileManager.activeTiles)
            ? this.tileManager.activeTiles.slice() : [];
        this._originalTileStates = this._originalActiveTiles.map(tile => ({
            tile, active: tile.active, enabled: tile.entity ? tile.entity.enabled : true,
        }));
        for (const tile of this._originalActiveTiles) {
            if (tile.entity) tile.entity.enabled = false;
        }
        this.tileManager.activeTiles = [];

        // Freeze player Z and XY movement (speed = 0 means no auto-bounce drive either)
        // We'll let the player bounce in place on our platform.
        this.player._tutorialFrozen = true;
    }

    /** Restore world to normal operation */
    _unfreezeWorld() {
        this.tileManager.speed = this._originalSpeed;
        if (this._originalLowDetail !== undefined) this.tileManager.lowDetail = this._originalLowDetail;
        if (Array.isArray(this._originalActiveTiles)) {
            this.tileManager.activeTiles = this._originalActiveTiles;
            for (const state of (this._originalTileStates || [])) {
                state.tile.active = state.active;
                if (state.tile.entity) state.tile.entity.enabled = state.enabled;
            }
            this._originalActiveTiles = null;
            this._originalTileStates = null;
        }
        if (this.player) this.player._tutorialFrozen = false;
    }

    // ─────────────────────────────────────────────────────────────
    //  Platform
    // ─────────────────────────────────────────────────────────────

    _spawnPlatform() {
        // Big flat tile spanning all 5 lanes, placed just below the player
        const W = 14;   // covers all lanes (-5 to +5) with margin
        const H = 0.4;
        const D = 10;   // deep enough the player can't roll off front/back

        this._PLATFORM_Z = VOIDHOP.PLAYER.START_Z - 3; // just behind player

        const root = new pc.Entity('tutorial_platform');
        this.app.root.addChild(root);

        const useModels = this.tileManager.graphics?.models !== false;
        const platformAssets = useModels
            ? [this.tileManager._platformAsset, this.tileManager._platformAsset2]
                .filter(asset => asset && asset.resource)
            : [];

        // Invisible base box keeps the tutorial collision surface identical to
        // normal gameplay while the full-detail GLBs provide the visuals.
        const base = new pc.Entity('tut_base');
        base.addComponent('render', { type: 'box', castShadows: false, receiveShadows: false });
        // Use the same standard tile material as normal gameplay; the tutorial
        // platform is wider, but it should not substitute an LDM/alternate tile.
        const mat = this.tileManager._tileMat?.clone?.() || new pc.StandardMaterial();
        if (!this.tileManager._tileMat) {
            mat.diffuse = new pc.Color(0.05, 0.02, 0.12);
            mat.emissive = new pc.Color(0.15, 0.02, 0.35);
            mat.emissiveIntensity = 0.4;
            mat.metalness = 0.6;
            mat.gloss = 0.8;
            mat.useMetalness = true;
            mat.update();
        }
        base.render.meshInstances[0].material = mat;
        base.setLocalScale(W, H, D);
        root.addChild(base);

        // Edge glow strip (top surface highlight)
        const glow = new pc.Entity('tut_glow');
        glow.addComponent('render', { type: 'box', castShadows: false, receiveShadows: false });
        const gMat = this.tileManager._edgeMat?.clone?.() || new pc.StandardMaterial();
        if (!this.tileManager._edgeMat) {
            gMat.emissive = new pc.Color(0.5, 0.05, 1.0);
            gMat.emissiveIntensity = 1.5;
            gMat.useLighting = false;
            gMat.blendType = pc.BLEND_ADDITIVE;
            gMat.update();
        }
        glow.render.meshInstances[0].material = gMat;
        glow.setLocalScale(W, 0.05, D);
        glow.setLocalPosition(0, H / 2 + 0.025, 0);
        root.addChild(glow);

        // Position the root so the top surface is at the expected tile top Y
        const tileTopY = VOIDHOP.TILE.Y_POS;  // -1.5
        root.setPosition(0, tileTopY - H / 2, this._PLATFORM_Z);

        if (platformAssets.length) {
            // Use the same full-detail platform GLBs as a normal run, repeated
            // across the five lanes so the lesson still has one safe platform.
            base.enabled = false;
            glow.enabled = false;
            VOIDHOP.LANES.forEach((x, i) => {
                const asset = platformAssets[i % platformAssets.length];
                const glb = asset.resource.instantiateRenderEntity();
                glb.name = 'tutorial_platform_glb';
                glb.setLocalScale(VOIDHOP.TILE.WIDTH / 5, H / 0.5, D / 5);
                glb.setLocalPosition(x, 0, 0);
                root.addChild(glb);
                this._playGlbAnimation(glb, asset);
            });

            if (this.tileManager.graphics?.platformLight) {
                const light = new pc.Entity('tutorial_platform_light');
                light.addComponent('light', {
                    type: 'point',
                    color: new pc.Color(1, 1, 1),
                    intensity: 6,
                    range: VOIDHOP.TILE.WIDTH * 3,
                    castShadows: false,
                });
                light.setLocalPosition(0, -H * 2, 0);
                root.addChild(light);
            }
        }

        this._platform = root;
        this._spawnPowerupDemo(root);

        // Register a fake tile in tileManager so the player can land on it
        // We inject it into activeTiles with the shape findTileForPlayer expects
        const fakeTile = {
            entity: root,
            lane: 2,           // center lane (doesn't matter, coverage is full width)
            active: true,
            hasCoin: false,
            coinCount: 0,
            glowTimer: 0,
            spawnIndex: -1,
            _isTutorial: true,
            _halfW: W / 2,
        };
        this.tileManager.activeTiles.push(fakeTile);

        // Patch findTileForPlayer temporarily so it always returns our platform
        this._origFindTile = this.tileManager.findTileForPlayer.bind(this.tileManager);
        this.tileManager.findTileForPlayer = (px, pz) => fakeTile;
    }

    _playGlbAnimation(glb, asset) {
        const animations = asset?.resource?.animations;
        if (!glb || !animations || !animations.length) return;
        try {
            glb.addComponent('anim', { activate: true });
            glb.anim.assignAnimation('clip', animations[0].resource);
            glb.anim.playing = true;
        } catch (e) {
            console.warn('[Tutorial] Could not start model animation:', e);
        }
    }

    _spawnPowerupDemo(root) {
        const useModels = this.tileManager.graphics?.models !== false;
        const powerupAsset = useModels
            ? this.tileManager._powerupManager?._tilePool?._powerupBoxAsset
            : null;

        if (powerupAsset?.resource) {
            // Same power-up GLB used by real power-up tiles, not a primitive
            // stand-in. The pivot keeps the demo at the familiar box height.
            const pivot = new pc.Entity('tutorial_powerup_pivot');
            pivot.setLocalPosition(0, 1.15, 1.2);
            root.addChild(pivot);

            const glb = powerupAsset.resource.instantiateRenderEntity();
            glb.name = 'tutorial_powerup_glb';
            glb.setLocalScale(0.6, 0.6, 0.6);
            pivot.addChild(glb);
            this._playGlbAnimation(glb, powerupAsset);

            const light = new pc.Entity('tutorial_powerup_light');
            light.addComponent('light', {
                type: 'point',
                color: new pc.Color(0.6, 0.4, 1.0),
                intensity: 5,
                range: 4,
                castShadows: false,
            });
            pivot.addChild(light);
            this._powerupDemo = pivot;
            return;
        }

        const box = new pc.Entity('tutorial_powerup_box');
        box.addComponent('render', { type: 'box', castShadows: false, receiveShadows: false });
        const mat = new pc.StandardMaterial();
        mat.diffuse = new pc.Color(0.16, 0.04, 0.32);
        mat.emissive = new pc.Color(0.55, 0.08, 1);
        mat.emissiveIntensity = 1.8;
        mat.metalness = 0.35;
        mat.gloss = 0.85;
        mat.update();
        box.render.meshInstances[0].material = mat;
        box.setLocalScale(1.5, 1.5, 1.5);
        box.setLocalPosition(0, 1.15, 1.2);
        root.addChild(box);
        const band = new pc.Entity('tutorial_powerup_band');
        band.addComponent('render', { type: 'box', castShadows: false, receiveShadows: false });
        const bandMat = new pc.StandardMaterial();
        bandMat.diffuse = new pc.Color(0.8, 0.55, 1);
        bandMat.emissive = new pc.Color(0.75, 0.22, 1);
        bandMat.emissiveIntensity = 2.2;
        bandMat.update();
        band.render.meshInstances[0].material = bandMat;
        band.setLocalScale(1.58, 0.16, 1.58);
        band.setLocalPosition(0, 0, 0);
        box.addChild(band);
        this._powerupDemo = box;
    }

    _destroyPlatform() {
        // Restore original findTileForPlayer
        if (this._origFindTile) {
            this.tileManager.findTileForPlayer = this._origFindTile;
            this._origFindTile = null;
        }
        if (this._platform) {
            try { this._platform.destroy(); } catch(e) {}
            this._platform = null;
            this._powerupDemo = null;
        }
        // Remove fake tile from active list
        if (this.tileManager.activeTiles) {
            this.tileManager.activeTiles = this.tileManager.activeTiles.filter(t => !t._isTutorial);
        }
    }

    // ─────────────────────────────────────────────────────────────
    //  Steps
    // ─────────────────────────────────────────────────────────────

    _STEPS = [
        {
            id:      'move',
            title:   '← → MOVE',
            body:    'Use <kbd>←</kbd> <kbd>→</kbd> or <kbd>A</kbd> <kbd>D</kbd> to switch lanes.',
            hint:    'Switch lanes a few times to continue.',
            color:   '#a855f7',
            detect:  null,   // handled via key listener count
        },
        {
            id:      'jump',
            title:   '↑ DOUBLE JUMP',
            body:    'Press <kbd>Space</kbd> while airborne to double jump.',
            hint:    'Jump to continue.',
            color:   '#38bdf8',
            detect:  null,
        },
        {
            id:      'slam',
            title:   '↓ SLAM',
            body:    'Press <kbd>S</kbd> while airborne to slam down fast.',
            hint:    'Slam to continue.',
            color:   '#f97316',
            detect:  null,
        },
        {
            id:      'boost',
            title:   '⚡ BOOST',
            body:    'Press <kbd>Shift</kbd> while airborne for a mega boost.',
            hint:    'Boost to continue.',
            color:   '#22d3ee',
            detect:  null,
        },
        {
            id: 'powerup',
            title: '✦ POWER-UP BOX',
            body: 'This glowing box is the power-up marker. In a normal run, landing on a power-up tile collects a random ability and opens the power-up reel.',
            hint: 'Watch the power-up icon in your HUD to see which ability you collected. Try Coin Heaven, Rift Step, or Void Wings in a real run.',
            color: '#c084fc',
            actionOnly: true,
        },
    ];

    _showStep(index) {
        this._step     = index;
        this._stepDone = false;
        this._moveCount = 0;

        if (index >= this._STEPS.length) {
            this._finish();
            return;
        }

        const s = this._STEPS[index];
        this._updateOverlay(s);
    }

    _advance() {
        this._showStep(this._step + 1);
    }

    // ─────────────────────────────────────────────────────────────
    //  Key detection
    // ─────────────────────────────────────────────────────────────

    _bindKeys() {
        this._moveCount = 0;
        this._listenKeys = (e) => this._onKey(e);
        window.addEventListener('keydown', this._listenKeys);
        this._listenMobileAction = event => this._onMobileAction(event.detail?.action);
        window.addEventListener('voidhop:mobile-action', this._listenMobileAction);
    }

    _onMobileAction(action) {
        if (!this._active || this._completed || this._stepDone) return;
        if (this._step === 0 && (action === 'left' || action === 'right')) {
            this._moveCount = (this._moveCount || 0) + 1;
            if (this._moveCount >= 3) { this._stepDone = true; this._advance(); }
        } else if (this._step === 1 && action === 'jump') {
            this._stepDone = true; this._advance();
        } else if (this._step === 2 && action === 'slam') {
            this._stepDone = true; this._advance();
        } else if (this._step === 3 && action === 'boost') {
            this._stepDone = true; this._advance();
        }
    }

_onKey(e) {
    if (!this._active || this._completed) return;
    const ctrl = window._voidhopControls || {};
    if (this._stepDone) return;

    switch (this._step) {
        case 0: {
            const left  = ctrl.left  || 'ArrowLeft';
            const right = ctrl.right || 'ArrowRight';
            if (e.code === left || e.code === 'KeyA' || e.code === right || e.code === 'KeyD') {
                this._moveCount = (this._moveCount || 0) + 1;
                if (this._moveCount >= 3) { this._stepDone = true; this._advance(); }
            }
            break;
        }
        case 1: {
            const jump = ctrl.jump || 'Space';
            if (e.code === jump) { this._stepDone = true; this._advance(); }
            break;
        }
        case 2: {
            const slam = ctrl.slam || 'KeyS';
            if (e.code === slam) { this._stepDone = true; this._advance(); }
            break;
        }
        case 3: {
            const boost = ctrl.boost || 'ShiftLeft';
            if (e.code === boost || e.code === 'ShiftRight') { this._stepDone = true; this._advance(); }
            break;
        }
    }
}

    // ─────────────────────────────────────────────────────────────
    //  Finish
    // ─────────────────────────────────────────────────────────────

skip() { if (this._active && !this._completed) this._finish(); }

_finish() {
    if (this._completed) return;
    this._completed = true;
    this.saveData.hasSeenTutorial = true;
    SaveData.save(this.saveData);

        if (this._listenKeys) {
            window.removeEventListener('keydown', this._listenKeys);
            this._listenKeys = null;
        }
        if (this._listenMobileAction) {
            window.removeEventListener('voidhop:mobile-action', this._listenMobileAction);
            this._listenMobileAction = null;
        }

        this._showCompletionOverlay();
    }

    _showCompletionOverlay() {
        this._removeOverlay();


        const el = document.createElement('div');
        el.id = 'tut-complete-overlay';
        el.setAttribute('role', 'dialog');
        el.setAttribute('aria-modal', 'true');
        el.setAttribute('aria-label', 'Tutorial complete');
        document.body.appendChild(el);
        this._overlay = el;

        const card = document.createElement('div');
        card.id = 'tut-complete-card';
        el.appendChild(card);

        const icon = document.createElement('div');
        icon.id = 'tut-complete-icon';
        icon.textContent = '\u2736';
        card.appendChild(icon);

        const title = document.createElement('h2');
        title.id = 'tut-complete-title';
        title.textContent = 'TUTORIAL COMPLETE';
        card.appendChild(title);

        const sub = document.createElement('p');
        sub.id = 'tut-complete-sub';
        sub.textContent = "You\'ve mastered the basics. The void awaits.";
        card.appendChild(sub);

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.id = 'tut-menu-btn';
        btn.textContent = 'CONTINUE';
        card.appendChild(btn);
        btn.focus({ preventScroll: true });

        btn.addEventListener('click', () => {
            this._active = false;
            this._removeOverlay();
            this._destroyPlatform();
            this._unfreezeWorld();
            this.onComplete();
        });
    }

    // ─────────────────────────────────────────────────────────────
    //  Overlay DOM
    // ─────────────────────────────────────────────────────────────

    _buildOverlay() {
        this._removeOverlay();


        const el = document.createElement('div');
        el.id = 'tutorial-overlay';
        el.setAttribute('role', 'status');
        el.setAttribute('aria-live', 'polite');
        el.setAttribute('aria-label', 'Tutorial instructions');
        document.body.appendChild(el);
        this._overlay = el;
    }

    _updateOverlay(step) {
        if (!this._overlay) return;

        const totalSteps = this._STEPS.length;
        const dots = Array.from({ length: totalSteps }, (_, i) => {
            const cls = i < this._step ? 'done' : (i === this._step ? 'active' : '');
            return `<div class="tut-dot ${cls}"></div>`;
        }).join('');

        const touch = (window.matchMedia?.('(pointer: coarse)').matches || (navigator.maxTouchPoints || 0) > 0);
        let body = step.body;
        let hint = step.hint;
        if (touch) {
            const mobileCopy = {
                move: ['Swipe left or right across the playfield to switch lanes.', 'Switch lanes three times to continue.'],
                jump: ['Swipe upward while airborne to double jump.', 'Swipe up to continue.'],
                slam: ['Swipe downward while airborne to slam down quickly.', 'Swipe down to continue.'],
                boost: [this.saveData?.mobile?.boostMode === 'doubleTap' ? 'Double tap the playfield to activate Boost.' : 'Tap the on-screen BOOST button to activate it.', this.saveData?.mobile?.boostMode === 'doubleTap' ? 'Double tap to continue.' : 'Tap BOOST to continue.'],
            };
            if (mobileCopy[step.id]) [body, hint] = mobileCopy[step.id];
        }
        this._overlay.innerHTML = `
            <div class="tut-card" style="--tut-color:${step.color}">
                <div class="tut-step-row">${dots}</div>
                <div class="tut-icon">✦</div>
                <h2 class="tut-title" style="color:${step.color}">${step.title}</h2>
                <p class="tut-body">${body}</p>
                <p class="tut-hint">${hint}</p>
                <div class="tut-actions">
                    ${step.actionOnly ? '<button type="button" class="tut-next-btn" data-tut-next>CONTINUE</button>' : ''}
                    <button type="button" class="tut-skip-btn" data-tut-skip>SKIP TUTORIAL</button>
                </div>
            </div>
        `;
        this._overlay.querySelector('[data-tut-skip]')?.addEventListener('click', () => this.skip());
        this._overlay.querySelector('[data-tut-next]')?.addEventListener('click', () => this._advance());
    }

    _removeOverlay() {
        if (this._overlay) {
            try { this._overlay.remove(); } catch(e) {}
            this._overlay = null;
        }
    }
}