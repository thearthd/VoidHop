// ── PowerupHUD ───────────────────────────────────────────────────────────────
// Owns the on-screen powerup countdown panel and the Mario-Kart-style reel
// overlay shown on pickup. No gameplay logic — PowerupManager tells it what
// to render and passes in audio/callbacks per call.
//
// Dependencies (must be loaded first):
//   powerupManager.js → PowerupManager.DEFINITIONS (read at call time, not construction)

class PowerupHUD {
    constructor(saveData) {
        this.saveData = saveData || {};
        this._hudPanel = null;
        this._iconsPreloaded = false;

        this._reelCancelled     = null;
        this._reelTimeouts      = [];
        this._reelStartedAt     = 0;
        this._reelElapsedOnPause = 0;

        this._build();
        this.preloadIcons();
    }

    preloadIcons() {
        if (this._iconsPreloaded) return;
        this._iconsPreloaded = true;
        const iconUrls = [...new Set(Object.values(PowerupManager.DEFINITIONS)
            .map(def => def && def.icon)
            .filter(Boolean))];
        if (!iconUrls.length || !window.VoidHopResourceCache?.preloadImages) return;

        // Use the shared jsDelivr-first / GitHub-Raw-fallback image loader.
        // These are preloads rather than a blocking gameplay gate, so a missing
        // optional icon is logged without preventing the HUD from initializing.
        window.VoidHopResourceCache.preloadImages(iconUrls).catch(error => {
            console.warn('[VoidHop HUD] Some power-up icons could not be preloaded:', error);
        });
    }

    _build() {
        let panel = document.getElementById('powerup-hud');
        if (!panel) {
            panel = document.createElement('div');
            panel.id = 'powerup-hud';
            panel.style.cssText = `
                position:fixed;
                transform:translate(0,-50%);
                display:flex; flex-direction:column; gap:6px;
                z-index:200; pointer-events:none;
            `;
            document.body.appendChild(panel);
        }
        this._hudPanel = panel;
        this.applyLayout();
    }

    // Options can move this HUD element while a powerup is active. The panel is
    // independent of UI#buildHUD, so reloadHUD calls this directly.
    applyLayout() {
        if (!this._hudPanel) return;
        const defPos = SaveData.defaults().hudLayout.powerupCountdown;
        const activeLayout = SaveData.getActiveHudLayout(this.saveData);
        const pos = Object.assign({}, defPos, activeLayout.powerupCountdown || {});
        if (pos.x == null || pos.y == null) return;
        this._hudPanel.style.left = (pos.x * 100).toFixed(2) + '%';
        this._hudPanel.style.top  = (pos.y * 100).toFixed(2) + '%';
    }

    // ── Countdown panel ──────────────────────────────────────────────────────

    render(active) {
        if (!this._hudPanel) return;
        this._hudPanel.innerHTML = '';
        active.forEach((a, idx) => {
            const def = PowerupManager.DEFINITIONS[a.id];
            const row = document.createElement('div');
            row.dataset.hudIdx = idx;
            row.style.cssText = `
                display:flex; align-items:center; gap:10px;
                font-family:'Orbitron',sans-serif; color:#fff; font-size:12px;
            `;

            const iconBox = document.createElement('div');
            iconBox.style.cssText = `
                width:100px; height:100px; flex-shrink:0;
                border:1px solid ${def.color}; border-radius:10px;
                box-shadow:0 0 14px ${def.color}55;
                overflow:hidden; position:relative;
            `;

            const img = document.createElement('img');
            img.src = def.icon || 'images/powerups/placeholder.png';
            img.alt = def.name;
            img.style.cssText = `
                width:100%; height:100%; object-fit:cover;
                display:block; image-rendering:pixelated;
            `;
            img.onerror = () => {
                img.style.display = 'none';
                iconBox.style.background = 'rgba(8,4,22,0.85)';
                const fallback = document.createElement('span');
                fallback.textContent = def.emoji;
                fallback.style.cssText = `
                    position:absolute; top:50%; left:50%;
                    transform:translate(-50%,-50%); font-size:22px;
                `;
                iconBox.appendChild(fallback);
            };

            iconBox.appendChild(img);

            const timer = document.createElement('span');
            timer.dataset.hudTimer = idx;
            timer.style.cssText = `
                background:rgba(8,4,22,0.85); border:1px solid ${def.color}88;
                border-radius:10px; padding:10px 20px; color:#ddd;
                font-size: 24px; font-weight:600; min-width:80px; text-align:center;
            `;
            timer.textContent = a.timeLeft === Infinity ? 'ARMED' : a.timeLeft.toFixed(1) + 's';

            row.appendChild(iconBox);
            row.appendChild(timer);
            this._hudPanel.appendChild(row);
        });
    }

    updateTimers(active) {
        active.forEach((a, idx) => {
            const el = this._hudPanel?.querySelector(`[data-hud-timer="${idx}"]`);
            if (el) {
                el.textContent = a.timeLeft === Infinity ? 'ARMED' : a.timeLeft.toFixed(1) + 's';
            }
        });
    }

    // ── Reel overlay ──────────────────────────────────────────────────────────
    // audio    → the AudioManager instance (PowerupManager passes its own `this.audio`)
    // onPopup  → optional (name, color) => void, fired when the reel lands (first-time only)

    showReel(audio, landedId, onDone, startElapsedMs = 0, isResume = false, onPopup = null) {
        // Cancel any previous reel still running
        if (this._reelCancelled) this._reelCancelled();
        let cancelled = false;
        this._reelCancelled = () => {
            cancelled = true;
            audio.stopPowerupReel(false);
            this._reelElapsedOnPause = Date.now() - this._reelStartedAt;
            this._reelTimeouts.forEach(id => clearTimeout(id));
            this._reelTimeouts = [];
        };

        this._reelTimeouts = this._reelTimeouts || [];
        this._reelTimeouts.forEach(id => clearTimeout(id));
        this._reelTimeouts = [];

        this._reelStartedAt = Date.now() - startElapsedMs;

        const KEYS = Object.keys(PowerupManager.DEFINITIONS);
        const DEFS = PowerupManager.DEFINITIONS;
        const TOTAL_MS = 3000;
        const REEL_COUNT = 18;

        // The reel decelerates toward the end: each gap is larger than the one
        // before it, so the icon flips and their tick sounds slow down as the
        // result approaches instead of ticking at a constant rate.
        const gaps = [];
        for (let i = 1; i < REEL_COUNT; i++) {
            const t = (i - 1) / Math.max(1, REEL_COUNT - 2);
            gaps.push(26 + 300 * t * t);
        }
        const gapTotal = gaps.reduce((sum, gap) => sum + gap, 0) || 1;
        const schedule = [0];
        let elapsedBudget = 0;
        gaps.forEach(gap => {
            elapsedBudget += (gap / gapTotal) * (TOTAL_MS - 120);
            schedule.push(Math.round(elapsedBudget));
        });

        // Build the spinning icons so the same power-up never appears on two
        // consecutive frames, including the final landing frame.
        const slots = [];
        for (let i = 0; i < REEL_COUNT - 1; i++) {
            const prev = slots[i - 1];
            let pick = KEYS[Math.floor(Math.random() * KEYS.length)];
            if (KEYS.length > 1 && pick === prev) {
                pick = KEYS[(KEYS.indexOf(prev) + 1 + Math.floor(Math.random() * (KEYS.length - 1))) % KEYS.length];
            }
            slots.push(pick);
        }
        if (KEYS.length > 1 && slots[REEL_COUNT - 2] === landedId) {
            slots[REEL_COUNT - 2] = KEYS[(KEYS.indexOf(landedId) + 1) % KEYS.length];
        }
        slots.push(landedId);

        const overlay = document.createElement('div');
        overlay.id = 'pu-reel-overlay';
        const defReelPos = SaveData.defaults().hudLayout.powerupReel;
        const activeLayout = SaveData.getActiveHudLayout(this.saveData);
        const savedReelPos = Object.assign({}, defReelPos, activeLayout.powerupReel || {});
        const reelLeft = (savedReelPos.x * 100).toFixed(2) + '%';
        const reelTop  = (savedReelPos.y * 100).toFixed(2) + '%';
        overlay.style.cssText = `
            position:fixed; top:0; left:0; width:100%; height:100%;
            display:flex; align-items:flex-start; justify-content:center;
            pointer-events:none; z-index:500;
        `;
        const reelPosWrap = document.createElement('div');
        reelPosWrap.style.cssText = `
            position:absolute; left:${reelLeft}; top:${reelTop};
            transform:translate(-50%,-50%);
        `;
        overlay.appendChild(reelPosWrap);

        const box = document.createElement('div');
        box.style.cssText = `
            width:140px; height:140px;
            border:3px solid #a855f7;
            border-radius:16px;
            padding:0;
            overflow:hidden;
            box-shadow: 0 0 32px #a855f740;
            position:relative;
        `;

        const reelEl = document.createElement('img');
        reelEl.style.cssText = `
            width:100%; height:100%; object-fit:cover; display:block;
            image-rendering:pixelated; transition:filter 0.05s;
            border-radius:14px;
        `;
        reelEl.src = 'images/powerups/placeholder.png';

        box.appendChild(reelEl);
        reelPosWrap.appendChild(box);
        document.body.appendChild(overlay);

        slots.forEach((id, i) => {
            const def = DEFS[id];
            const delay = Math.max(0, schedule[i] - startElapsedMs);
            this._reelTimeouts.push(setTimeout(() => {
                if (cancelled) return;
                reelEl.src = def.icon || 'images/powerups/placeholder.png';
                reelEl.alt = def.name;
                reelEl.style.filter = `drop-shadow(0 0 8px ${def.color})`;
                box.style.borderColor = def.color;
                box.style.boxShadow = `0 0 32px ${def.color}60`;
                if (i === REEL_COUNT - 1) {
                    audio.stopPowerupReel();
                    if (!isResume) {
                        box.style.transform = 'scale(1.08)';
                        if (onPopup) onPopup(def.name, def.color);
                        this._reelTimeouts.push(setTimeout(() => { box.style.transform = ''; }, 180));
                    }
                } else if (schedule[i] >= startElapsedMs) {
                    audio.playReelTick?.(i);
                }
            }, delay));
        });

        const remaining = Math.max(0, (TOTAL_MS + 800) - startElapsedMs);
        this._reelTimeouts.push(setTimeout(() => {
            overlay.style.transition = 'opacity 0.4s';
            overlay.style.opacity = '0';
            this._reelTimeouts.push(setTimeout(() => {
                overlay.remove();
                if (!cancelled && onDone) onDone();
            }, 400));
        }, remaining));
    }

    cleanup() {
        if (this._reelCancelled) { this._reelCancelled(); this._reelCancelled = null; }
        const reel = document.getElementById('pu-reel-overlay');
        if (reel) reel.remove();
        if (this._reelTimeouts) {
            this._reelTimeouts.forEach(id => clearTimeout(id));
            this._reelTimeouts = [];
        }
        if (this._hudPanel) { this._hudPanel.remove(); this._hudPanel = null; }
    }
}