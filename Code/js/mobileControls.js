// MobileControls — portrait-first gesture controls for VoidHop.
// Swipes are one-shot actions. The boost control can be replaced with double-tap.
class MobileControls {
    constructor(player, saveData) {
        this.player = player;
        this.saveData = saveData || {};
        this.canvas = document.getElementById('app-canvas');
        this.root = null;
        this._pointer = null;
        this._lastTapAt = 0;
        this._orientationHandler = () => this._syncOrientationWarning();
        this._disposed = false;
        this._settings = this._readSettings();

        const touchDevice = (typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches) ||
            (navigator.maxTouchPoints || 0) > 0;
        this._touchDevice = touchDevice;
        if (touchDevice && this.canvas) this._mount();
    }

    _readSettings() {
        const settings = this.saveData.mobile || {};
        const layouts = SaveData.getHudLayouts(this.saveData);
        const mobileHud = layouts.mobile || {};
        return {
            enabled: settings.enabled !== false,
            boostMode: settings.boostMode === 'doubleTap' ? 'doubleTap' : 'button',
            boostX: Number.isFinite(mobileHud.mobileBoost?.x) ? mobileHud.mobileBoost.x : (Number.isFinite(settings.boostX) ? settings.boostX : 0.86),
            boostY: Number.isFinite(mobileHud.mobileBoost?.y) ? mobileHud.mobileBoost.y : (Number.isFinite(settings.boostY) ? settings.boostY : 0.82),
            pauseX: Number.isFinite(mobileHud.pauseButton?.x) ? mobileHud.pauseButton.x : 0.91,
            pauseY: Number.isFinite(mobileHud.pauseButton?.y) ? mobileHud.pauseButton.y : 0.065,
        };
    }

    _mount() {
        this.root = document.createElement('div');
        this.root.id = 'vh-mobile-controls';
        this.root.className = 'vh-mobile-controls';
        this.root.innerHTML = `
            <button type="button" class="vh-mobile-pause" aria-label="Pause game" title="Pause">Ⅱ</button>
            <button type="button" class="vh-mobile-boost" aria-label="Boost">BOOST <span>⚡</span></button>
        `;
        document.body.appendChild(this.root);
        this.boostButton = this.root.querySelector('.vh-mobile-boost');
        this.pauseButton = this.root.querySelector('.vh-mobile-pause');
        // Touch browsers can defer/suppress the synthesized click when the
        // game canvas has pointer capture. Trigger the pause on the first
        // primary pointerdown instead; keep click as a mouse/keyboard fallback.
        this.pauseButton?.addEventListener('pointerdown', event => {
            if (event.button !== 0 || (event.pointerType !== 'touch' && event.pointerType !== 'pen')) return;
            event.preventDefault();
            event.stopPropagation();
            event.stopImmediatePropagation?.();
            this.player?.onMobilePause?.();
        }, { passive: false });
        this.pauseButton?.addEventListener('click', event => {
            event.preventDefault();
            event.stopPropagation();
            // Touch/pen was already handled synchronously on pointerdown.
            // Keep click for mouse and keyboard activation only.
            if (event.pointerType === 'touch' || event.pointerType === 'pen') return;
            this.player?.onMobilePause?.();
        });
        this._placeBoostButton();
        this._placePauseButton();
        this._setBoostMode();

        this._onPointerDown = event => this._pointerDown(event);
        this._onPointerUp = event => this._pointerUp(event);
        this._onPointerCancel = event => this._pointerCancel(event);
        this.canvas.addEventListener('pointerdown', this._onPointerDown, { passive: false });
        this.canvas.addEventListener('pointerup', this._onPointerUp, { passive: false });
        this.canvas.addEventListener('pointercancel', this._onPointerCancel, { passive: true });
        this.boostButton?.addEventListener('pointerdown', event => {
            event.preventDefault();
            event.stopPropagation();
            this._requestPortraitLock();
            this._queueAction('boost');
            this.boostButton.classList.add('is-pressed');
        });
        this.boostButton?.addEventListener('pointerup', () => this.boostButton.classList.remove('is-pressed'));
        this.boostButton?.addEventListener('pointercancel', () => this.boostButton.classList.remove('is-pressed'));
        window.addEventListener('orientationchange', this._orientationHandler);
        window.addEventListener('resize', this._orientationHandler);
        this._syncOrientationWarning();
    }

    _setBoostMode() {
        if (!this.boostButton) return;
        this.boostButton.hidden = this._settings.enabled === false || this._settings.boostMode === 'doubleTap';
        if (this._settings.boostMode === 'doubleTap') {
            this.boostButton.setAttribute('aria-hidden', 'true');
        } else {
            this.boostButton.removeAttribute('aria-hidden');
        }
    }

    _placeBoostButton() {
        if (!this.boostButton) return;
        this.boostButton.style.left = `${Math.max(0.08, Math.min(0.92, this._settings.boostX)) * 100}%`;
        this.boostButton.style.top = `${Math.max(0.08, Math.min(0.92, this._settings.boostY)) * 100}%`;
    }

    _placePauseButton() {
        if (!this.pauseButton) return;
        this.pauseButton.style.left = `${Math.max(0.04, Math.min(0.96, this._settings.pauseX)) * 100}%`;
        this.pauseButton.style.top = `${Math.max(0.04, Math.min(0.96, this._settings.pauseY)) * 100}%`;
        this.pauseButton.style.right = 'auto';
    }

    _queueAction(action) {
        this.player?.queueMobileAction?.(action);
        window.dispatchEvent(new CustomEvent('voidhop:mobile-action', { detail: { action } }));
    }

    _requestPortraitLock() {
        try {
            const orientation = screen.orientation;
            if (orientation?.lock && window.innerWidth > window.innerHeight) {
                orientation.lock('portrait').catch(() => {});
            }
        } catch (_) {}
    }

    _syncOrientationWarning() {
        if (!this.root) return;
        const landscape = window.innerWidth > window.innerHeight;
        let warning = document.getElementById('vh-portrait-warning');
        if (landscape) {
            if (!warning) {
                warning = document.createElement('div');
                warning.id = 'vh-portrait-warning';
                warning.className = 'vh-portrait-warning';
                warning.innerHTML = '<div class="vh-portrait-warning__card"><strong>PLAY IN PORTRAIT</strong><span>Rotate your device upright to play VoidHop.</span><span class="vh-portrait-warning__icon">↻</span><button type="button" class="vh-portrait-warning__button">TRY PORTRAIT LOCK</button></div>';
                warning.querySelector('button')?.addEventListener('click', () => this._requestPortraitLock());
                document.body.appendChild(warning);
            }
            warning.hidden = false;
            if (this.player) this.player._orientationBlocked = true;
        } else {
            if (warning) warning.hidden = true;
            if (this.player) this.player._orientationBlocked = false;
        }
    }

    _pointerDown(event) {
        if (this._disposed || this._settings.enabled === false || event.pointerType === 'mouse' || event.button !== 0) return;
        if (event.target !== this.canvas) return;
        event.preventDefault();
        this._requestPortraitLock();
        this._pointer = { id: event.pointerId, x: event.clientX, y: event.clientY, time: performance.now() };
        try { this.canvas.setPointerCapture(event.pointerId); } catch (_) {}
    }

    _pointerUp(event) {
        if (!this._pointer || event.pointerId !== this._pointer.id) return;
        event.preventDefault();
        const start = this._pointer;
        this._pointer = null;
        const dx = event.clientX - start.x;
        const dy = event.clientY - start.y;
        const ax = Math.abs(dx), ay = Math.abs(dy);
        const threshold = Math.max(28, Math.min(56, Math.min(window.innerWidth, window.innerHeight) * 0.055));

        if (Math.max(ax, ay) >= threshold) {
            if (ax > ay) this._queueAction(dx < 0 ? 'left' : 'right');
            else this._queueAction(dy < 0 ? 'jump' : 'slam');
            return;
        }

        if (this._settings.boostMode === 'doubleTap') {
            const now = performance.now();
            if (now - this._lastTapAt <= 320) {
                this._lastTapAt = 0;
                this._queueAction('boost');
            } else {
                this._lastTapAt = now;
            }
        }
    }

    _pointerCancel(event) {
        if (this._pointer && event.pointerId === this._pointer.id) this._pointer = null;
    }

    updateSettings(settings, hudLayouts = null) {
        this._settings = Object.assign(this._settings, settings || {});
        const mobileHud = hudLayouts?.mobile || (hudLayouts ? null : SaveData.getHudLayouts(this.saveData).mobile);
        if (mobileHud?.mobileBoost) {
            this._settings.boostX = mobileHud.mobileBoost.x;
            this._settings.boostY = mobileHud.mobileBoost.y;
        }
        if (mobileHud?.pauseButton) {
            this._settings.pauseX = mobileHud.pauseButton.x;
            this._settings.pauseY = mobileHud.pauseButton.y;
        }
        if (this._settings.enabled !== false && this._touchDevice && !this.root && this.canvas) this._mount();
        this._setBoostMode();
        this._placeBoostButton();
        this._placePauseButton();
        if (this.root) this.root.hidden = false;
        if (this._settings.enabled === false) this._removeWarning();
        else this._syncOrientationWarning();
    }

    _removeWarning() {
        document.getElementById('vh-portrait-warning')?.remove();
        if (this.player) this.player._orientationBlocked = false;
    }

    destroy() {
        this._disposed = true;
        if (this.canvas) {
            this.canvas.removeEventListener('pointerdown', this._onPointerDown);
            this.canvas.removeEventListener('pointerup', this._onPointerUp);
            this.canvas.removeEventListener('pointercancel', this._onPointerCancel);
        }
        window.removeEventListener('orientationchange', this._orientationHandler);
        window.removeEventListener('resize', this._orientationHandler);
        this.root?.remove();
        this._removeWarning();
        this.root = null;
    }
}
window.MobileControls = MobileControls;
