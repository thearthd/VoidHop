// loadingScreen.js — boot and section-level loading UI.
// Requires: ASSET_URLS (for compatibility with the existing boot flow).

window.LoadingScreen = (() => {
    let sectionOverlay = null;
    let sectionReport = null;
    let sectionRunId = 0;

    function show() {
        if (window.__VOIDHOP_SESSION_TERMINATING__) return;
        let el = document.getElementById('loading-screen');
        if (!el) {
            el = document.createElement('div');
            el.id = 'loading-screen';
            el.innerHTML = `
                <div class="ls-bg"></div>
                <div class="loading-inner">
                    <div class="loading-text" id="loading-text">ENTERING THE VOID...</div>
                    <div class="loading-tip" id="loading-tip">SYNCING WORLD DATA</div>
                    <div class="loading-bar-wrap" role="progressbar" aria-label="Loading progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">
                        <div class="loading-bar-bg">
                            <div id="loading-bar-fill" class="loading-bar-fill"></div>
                        </div>
                        <div class="loading-meta">
                            <span class="loading-status" id="loading-status" aria-live="polite">INITIALIZING</span>
                            <span class="loading-percent" id="loading-percent">0%</span>
                        </div>
                    </div>
                    <button type="button" id="click-to-play" class="loading-enter hidden">ENTER THE VOID</button>
                </div>
            `;
            document.body.appendChild(el);
        }

        const tips = [
            'PREPARING THE MENU',
            'CHECKING WORLD DATA',
            'CALIBRATING VOID SYSTEMS',
            'LOADING MENU ASSETS',
        ];
        let tipIndex = 0;
        const tipEl = document.getElementById('loading-tip');
        const statusEl = document.getElementById('loading-status');

        if (tipEl && !window.__voidhopLoadingTipTimer) {
            tipEl.textContent = tips[0];
            window.__voidhopLoadingTipTimer = setInterval(() => {
                const screen = document.getElementById('loading-screen');
                if (!screen) {
                    clearInterval(window.__voidhopLoadingTipTimer);
                    window.__voidhopLoadingTipTimer = null;
                    return;
                }
                tipIndex = (tipIndex + 1) % tips.length;
                tipEl.textContent = tips[tipIndex];
            }, 1400);
        }

        if (statusEl) statusEl.textContent = 'INITIALIZING';
        const percentEl = document.getElementById('loading-percent');
        const fillEl = document.getElementById('loading-bar-fill');
        if (percentEl) percentEl.textContent = '0%';
        if (fillEl) fillEl.style.width = '0%';
    }

    function showFailure(error, onRetry) {
        if (window.__VOIDHOP_SESSION_TERMINATING__) return;
        show();
        if (window.__voidhopLoadingTipTimer) {
            clearInterval(window.__voidhopLoadingTipTimer);
            window.__voidhopLoadingTipTimer = null;
        }
        const text = document.getElementById('loading-text');
        const tip = document.getElementById('loading-tip');
        const status = document.getElementById('loading-status');
        const percent = document.getElementById('loading-percent');
        const fill = document.getElementById('loading-bar-fill');
        const btn = document.getElementById('click-to-play');

        if (text) text.textContent = 'VOIDHOP COULD NOT LOAD';
        if (tip) tip.textContent = 'A REQUIRED FILE IS UNAVAILABLE. CHECK YOUR CONNECTION AND TRY AGAIN LATER.';
        if (status) status.textContent = 'LOAD FAILED';
        if (percent) percent.textContent = 'RETRY AVAILABLE';
        if (fill) fill.style.width = '0%';
        document.querySelector('#loading-screen .loading-bar-wrap')?.setAttribute('aria-valuenow', '0');

        let detail = document.getElementById('loading-error-detail');
        if (!detail) {
            detail = document.createElement('div');
            detail.id = 'loading-error-detail';
            detail.className = 'loading-error-detail';
            document.querySelector('#loading-screen .loading-inner')?.appendChild(detail);
        }
        const message = String(error?.message || error || 'A required file could not be loaded.');
        detail.textContent = message.length > 260 ? `${message.slice(0, 257)}…` : message;

        if (btn) {
            btn.classList.remove('hidden');
            btn.disabled = false;
            btn.textContent = 'RETRY LOADING';
            btn.onclick = async () => {
                if (btn.disabled) return;
                btn.disabled = true;
                btn.textContent = 'RETRYING…';
                if (status) status.textContent = 'RETRYING REQUIRED FILES';
                if (detail) detail.textContent = 'Trying the failed files again…';
                try {
                    await onRetry?.();
                } finally {
                    if (btn.isConnected) btn.disabled = false;
                }
            };
        }
    }

    function hide(onEnter) {
        const el = document.getElementById('loading-screen');
        if (!el) return;

        const text = document.getElementById('loading-text');
        const tip = document.getElementById('loading-tip');
        const status = document.getElementById('loading-status');
        const percent = document.getElementById('loading-percent');

        if (text) text.textContent = 'READY';
        if (tip) tip.textContent = 'PRESS TO ENTER';
        if (status) status.textContent = 'COMPLETE';
        if (percent) percent.textContent = '100%';
        const fill = document.getElementById('loading-bar-fill');
        if (fill) fill.style.width = '100%';
        document.querySelector('#loading-screen .loading-bar-wrap')?.setAttribute('aria-valuenow', '100');

        const errorDetail = document.getElementById('loading-error-detail');
        if (errorDetail) errorDetail.remove();

        const btn = document.getElementById('click-to-play');
        if (btn) {
            btn.textContent = 'ENTER THE VOID';
            btn.disabled = false;
            btn.classList.remove('hidden');
            btn.focus({ preventScroll: true });
            btn.onclick = () => {
                el.style.transition = 'opacity 0.5s ease';
                el.style.opacity = '0';
                const timer = window.__voidhopLoadingTipTimer;
                if (timer) {
                    clearInterval(timer);
                    window.__voidhopLoadingTipTimer = null;
                }
                setTimeout(() => {
                    el.remove();
                    if (onEnter) onEnter();
                }, 500);
            };
        }
    }

    function showSection(title = 'LOADING', subtitle = 'PREPARING ASSETS') {
        if (window.__VOIDHOP_SESSION_TERMINATING__) throw makeLoadingAbortError();
        if (!sectionOverlay) {
            sectionOverlay = document.createElement('div');
            sectionOverlay.id = 'vh-section-loading';
            sectionOverlay.className = 'vh-section-loading';
            sectionOverlay.setAttribute('role', 'status');
            sectionOverlay.setAttribute('aria-live', 'polite');
            sectionOverlay.innerHTML = `
                <div class="vh-section-loading__card">
                    <div class="vh-section-loading__eyebrow">VOIDHOP // ASSET STREAM</div>
                    <div class="vh-section-loading__title" id="vh-section-loading-title"></div>
                    <div class="vh-section-loading__subtitle" id="vh-section-loading-subtitle"></div>
                    <div class="vh-section-loading__bar" role="progressbar" aria-label="Section loading progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">
                        <div class="vh-section-loading__fill" id="vh-section-loading-fill"></div>
                    </div>
                    <div class="vh-section-loading__meta">
                        <span id="vh-section-loading-status">INITIALIZING</span>
                        <span id="vh-section-loading-percent">0%</span>
                    </div>
                </div>
            `;
            document.body.appendChild(sectionOverlay);
        }

        sectionOverlay.classList.remove('is-hidden');
        sectionOverlay.setAttribute('aria-hidden', 'false');
        const titleEl = sectionOverlay.querySelector('#vh-section-loading-title');
        const subtitleEl = sectionOverlay.querySelector('#vh-section-loading-subtitle');
        if (titleEl) titleEl.textContent = title;
        if (subtitleEl) subtitleEl.textContent = subtitle;
        sectionReport = (progress, statusText) => {
            const value = Math.max(0, Math.min(1, Number(progress) || 0));
            const percent = Math.round(value * 100);
            const fill = sectionOverlay?.querySelector('#vh-section-loading-fill');
            const bar = sectionOverlay?.querySelector('[role="progressbar"]');
            const label = sectionOverlay?.querySelector('#vh-section-loading-percent');
            const status = sectionOverlay?.querySelector('#vh-section-loading-status');
            if (fill) fill.style.width = `${percent}%`;
            if (bar) bar.setAttribute('aria-valuenow', String(percent));
            if (label) label.textContent = `${percent}%`;
            if (status && statusText) status.textContent = String(statusText).toUpperCase();
        };
        sectionReport(0, 'INITIALIZING');
        return sectionReport;
    }

    function hideSection() {
        if (!sectionOverlay) return;
        sectionOverlay.classList.add('is-hidden');
        sectionOverlay.setAttribute('aria-hidden', 'true');
        sectionReport = null;
    }

    function makeLoadingAbortError() {
        const error = new Error('Loading was cancelled because the account session ended.');
        error.name = 'AbortError';
        return error;
    }
    function cancelAll() {
        sectionRunId++;
        sectionReport = null;
        if (window.__voidhopLoadingTipTimer) {
            clearInterval(window.__voidhopLoadingTipTimer);
            window.__voidhopLoadingTipTimer = null;
        }
        sectionOverlay?.remove();
        sectionOverlay = null;
        document.getElementById('vh-section-loading')?.remove();
        document.getElementById('loading-screen')?.remove();
    }
    async function runSection(title, subtitle, task) {
        if (window.__VOIDHOP_SESSION_TERMINATING__) throw makeLoadingAbortError();
        if (typeof task !== 'function') throw new TypeError('LoadingScreen.runSection requires a task callback.');
        const runId = ++sectionRunId;
        const startedAt = performance.now();
        const report = showSection(title, subtitle);
        try {
            // Let the overlay paint before starting a batch of network requests.
            await new Promise(resolve => requestAnimationFrame(() => resolve()));
            const result = await task((progress, statusText) => {
                if (runId === sectionRunId && !window.__VOIDHOP_SESSION_TERMINATING__) report(progress, statusText);
            });
            if (runId !== sectionRunId || window.__VOIDHOP_SESSION_TERMINATING__) throw makeLoadingAbortError();
            report(1, 'READY');
            const remaining = Math.max(0, 180 - (performance.now() - startedAt));
            if (remaining) await new Promise(resolve => setTimeout(resolve, remaining));
            if (runId !== sectionRunId || window.__VOIDHOP_SESSION_TERMINATING__) throw makeLoadingAbortError();
            hideSection();
            return result;
        } catch (error) {
            if (runId === sectionRunId && !window.__VOIDHOP_SESSION_TERMINATING__) {
                report(1, 'LOAD FAILED');
                await new Promise(resolve => setTimeout(resolve, 250));
                hideSection();
            }
            throw error;
        }
    }

    return { show, hide, showFailure, showSection, hideSection, runSection, cancelAll };
})();
