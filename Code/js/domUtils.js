// domUtils.js — shared DOM helpers
window.DomUtils = (() => {

    // ─── Element lookup ───────────────────────────────────────────────────────

    function el(id) {
        return document.getElementById(id);
    }

    function elQ(parent, selector) {
        return (parent ?? document).querySelector(selector);
    }

    function elQAll(parent, selector) {
        return (parent ?? document).querySelectorAll(selector);
    }

    // ─── Visibility ───────────────────────────────────────────────────────────

    function show(id) {
        const e = el(id);
        if (e) { e.classList.remove('hidden'); e.classList.add('visible'); }
    }

    function hide(id) {
        const e = el(id);
        if (e) { e.classList.remove('visible'); e.classList.add('hidden'); }
    }

    function setDisplay(id, value) {
        const e = el(id);
        if (e) e.style.display = value;
    }

    // ─── Style injection ──────────────────────────────────────────────────────

    function injectStyle(styleId, css) {
        if (document.getElementById(styleId)) return;
        const s = document.createElement('style');
        s.id = styleId;
        s.textContent = css;
        document.head.appendChild(s);
    }

    // ─── Overlay ──────────────────────────────────────────────────────────────

    function createOverlay(id, html, opts = {}) {
        const existing = document.getElementById(id);
        if (existing) { existing.remove(); return null; }

        const overlay = document.createElement('div');
        overlay.id = id;
        if (opts.cssText) overlay.style.cssText = opts.cssText;
        overlay.innerHTML = html;
        document.body.appendChild(overlay);

        const closeOnBackdrop = opts.closeOnBackdrop !== false;
        if (closeOnBackdrop && opts.onClose) {
            overlay.addEventListener('click', e => {
                if (e.target === overlay) opts.onClose();
            });
        }

        return overlay;
    }

    function removeOverlay(id) {
        document.getElementById(id)?.remove();
    }

    // If an overlay with this id already exists, run an optional cleanup
    // callback on it, remove it, and return true (caller should bail out).
    // If it doesn't exist, return false (caller should build it).
    // Used as a toggle: opening a panel that's already open closes it instead.
    function closeExistingOverlay(id, cleanupFn) {
        const existing = document.getElementById(id);
        if (!existing) return false;
        if (cleanupFn) cleanupFn(existing);
        existing.remove();
        return true;
    }

    // ─── Toast ────────────────────────────────────────────────────────────────

    function showToastElement(element, holdMs = 3500, fadeMs = 500) {
        document.body.appendChild(element);
        setTimeout(() => {
            element.style.transition = `opacity ${fadeMs}ms`;
            element.style.opacity = '0';
            setTimeout(() => element.remove(), fadeMs);
        }, holdMs);
    }

    function showToast(html, cssText = '', holdMs = 3500, fadeMs = 500) {
        const div = document.createElement('div');
        if (cssText) div.style.cssText = cssText;
        div.innerHTML = html;
        showToastElement(div, holdMs, fadeMs);
        return div;
    }

    // ─── Button group ─────────────────────────────────────────────────────────

    function createButtonGroup(container, items, onChange, opts = {}) {
        const {
            switcherId   = null,
            activeClass  = 'btn-active',
            inactiveCss  = 'background:rgba(255,255,255,0.07);border-color:rgba(255,255,255,0.25);color:#ccc;',
            activeCss    = 'background:rgba(0,255,204,0.15);border-color:rgba(0,255,204,0.6);color:#00ffcc;',
            baseCss      = 'font-size:0.52rem;letter-spacing:0.08em;padding:3px 8px;border-radius:6px;'
                         + 'border:1px solid rgba(255,255,255,0.25);cursor:pointer;transition:background 0.15s;font-family:inherit;',
            initialIndex = 0,
        } = opts;

        const switcher = document.createElement('div');
        if (switcherId) switcher.id = switcherId;
        switcher.style.cssText = 'display:flex;gap:6px;justify-content:center;flex-wrap:wrap;padding:6px 0;';

        items.forEach(({ key, label }) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.textContent = label;
            btn.dataset.key = key;
            btn.style.cssText = baseCss + inactiveCss;

            btn.addEventListener('click', e => {
                e.stopPropagation();
                switcher.querySelectorAll('button').forEach(b => {
                    b.classList.remove(activeClass);
                    b.style.cssText = baseCss + inactiveCss;
                });
                btn.classList.add(activeClass);
                btn.style.cssText = baseCss + activeCss;
                onChange(key, btn);
            });

            switcher.appendChild(btn);
        });

        container.appendChild(switcher);

        const buttons = switcher.querySelectorAll('button');
        if (buttons[initialIndex]) buttons[initialIndex].click();

        return switcher;
    }

    function replaceButtonGroup(switcherId, container, items, onChange, opts = {}) {
        document.getElementById(switcherId)?.remove();
        return createButtonGroup(container, items, onChange, { ...opts, switcherId });
    }

    // ─── Animation / cleanup ──────────────────────────────────────────────────

    function setAnimationPlayState(selector, paused) {
        document.querySelectorAll(selector).forEach(e => {
            e.style.animationPlayState = paused ? 'paused' : '';
        });
    }

    function removeAll(selector) {
        document.querySelectorAll(selector).forEach(e => e.remove());
    }

    // ─── Public API ───────────────────────────────────────────────────────────

    return {
        el, elQ, elQAll,
        show, hide, setDisplay,
        injectStyle,
        createOverlay, removeOverlay, closeExistingOverlay,
        showToastElement, showToast,
        createButtonGroup, replaceButtonGroup,
        setAnimationPlayState, removeAll,
    };

})();