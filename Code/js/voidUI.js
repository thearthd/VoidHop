// voidUI.js — shared VoidHop UI shell and components.
// Every panel uses this so headers, buttons, tabs, cards, empty states,
// notifications, focus handling and Escape behavior stay identical.
// Shared menu system. Load before every menu module.

window.VoidUI = (() => {
    const FOCUSABLE = [
        'a[href]',
        'button:not([disabled])',
        'input:not([disabled]):not([type="hidden"])',
        'select:not([disabled])',
        'textarea:not([disabled])',
        '[tabindex]:not([tabindex="-1"])',
    ].join(',');

    function esc(value) {
        return String(value ?? '').replace(/[&<>"']/g, ch => ({
            '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
        })[ch]);
    }

    function fromHTML(html) {
        const template = document.createElement('template');
        template.innerHTML = String(html ?? '').trim();
        return template.content.firstElementChild;
    }

    function focusables(root) {
        return [...root.querySelectorAll(FOCUSABLE)]
            .filter(el => el.getClientRects().length > 0 && el.tabIndex !== -1);
    }

    // True when this overlay is the last visible dialog/overlay in DOM order.
    // Prevents a parent panel from closing when Escape is meant for a child
    // dialog (e.g. the fullscreen viewer layered over the shop).
    function isTopOverlay(el) {
        if (!el) return true;
        const selector = '[role="dialog"],[aria-modal="true"],[id$="-overlay"],.modal-card.vh-panel';
        return ![...document.querySelectorAll(selector)].some(other => {
            if (other === el || el.contains(other) || other.contains(el)) return false;
            if (!other.getClientRects().length) return false;
            return !!(el.compareDocumentPosition(other) & Node.DOCUMENT_POSITION_FOLLOWING);
        });
    }

    // ── Buttons ────────────────────────────────────────────────────────────────

    function button(label, options = {}) {
        const {
            variant = 'ghost', icon = '', size = '', className = '',
            attrs = '', disabled = false, type = 'button',
        } = options;
        const classes = ['vh-btn', `vh-btn--${variant}`, size && `vh-btn--${size}`, className]
            .filter(Boolean).join(' ');
        return `<button type="${type}" class="${classes}" ${disabled ? 'disabled' : ''} ${attrs}>` +
            `${icon ? `<span class="vh-btn__icon" aria-hidden="true">${icon}</span>` : ''}` +
            `<span class="vh-btn__label">${esc(label)}</span></button>`;
    }

    function iconButton(label, options = {}) {
        const { icon = '✕', className = '', attrs = '' } = options;
        return `<button type="button" class="vh-icon-btn ${className}" aria-label="${esc(label)}" ` +
            `title="${esc(label)}" ${attrs}><span aria-hidden="true">${icon}</span></button>`;
    }

    // Home-menu buttons share the same visual token system as panel buttons.
    // This helper centralizes their repeated semantic markup; the home menu
    // remains free to arrange the buttons in its own persistent layout.
    function menuButton(label, options = {}) {
        const { id = '', icon = '', variant = '', className = '', badge = '', disabled = false } = options;
        const classes = ['menu-btn', variant && `menu-btn--${variant}`, className].filter(Boolean).join(' ');
        return `<button type="button"${id ? ` id="${esc(id)}"` : ''} class="${esc(classes)}"${disabled ? ' disabled' : ''}>` +
            `${badge ? `<span class="save-badge" aria-hidden="true">${badge}</span>` : ''}` +
            `${icon ? `<span class="btn-icon" aria-hidden="true">${icon}</span>` : ''}${esc(label)}</button>`;
    }

    // Reusable compact metric used by the home screen and future dashboards.
    function stat(label, value, options = {}) {
        const { id = '', valueId = '', iconUrl = '', className = '', valueClassName = '' } = options;
        const icon = iconUrl ? `<img class="menu-stat-icon" src="${esc(iconUrl)}" alt="">` : '';
        return `<div class="menu-stat ${esc(className)}"><span class="menu-stat-label">${esc(label)}</span>` +
            `<span class="menu-stat-value ${esc(valueClassName)}"${id ? ` id="${esc(id)}"` : ''}>${icon}<span${valueId ? ` id="${esc(valueId)}"` : ''}>${esc(value)}</span></span></div>`;
    }

    function setLoading(btn, loading, { busyLabel = 'WORKING…', doneLabel = null } = {}) {
        if (!btn) return;
        if (!btn.dataset.vhLabel) btn.dataset.vhLabel = btn.textContent;
        btn.disabled = !!loading;
        btn.classList.toggle('is-loading', !!loading);
        if (loading) btn.textContent = busyLabel;
        else if (doneLabel) { btn.textContent = doneLabel; btn.dataset.vhLabel = doneLabel; }
        else btn.textContent = btn.dataset.vhLabel;
    }

    // ── Panel shell ────────────────────────────────────────────────────────────

    function closeExistingPanel(id, cleanup = null) {
        const existing = document.getElementById(id);
        if (!existing) return false;
        cleanup?.(existing);
        if (typeof existing.__vhClose === 'function') existing.__vhClose();
        else existing.remove();
        return true;
    }

    // ── Standard game-menu panel ──────────────────────────────────────────────
    // All menu screens share this shell. Modules supply content only; panel,
    // header, tabs, footer, close behavior, focus handling and accessibility
    // stay centralized here.
    function openMenuPanel(options = {}) {
        if (window.__VOIDHOP_SESSION_TERMINATING__ && options.id !== 'auth-screen') return null;
        const {
            id,
            title = '',
            subtitle = '',
            icon = '',
            size = 'md',
            panelClass = '',
            overlayClass = '',
            bodyClass = '',
            bodyId = '',
            body = '',
            headerRight = '',
            tabs = null,
            tabsClass = 'vh-tabs',
            tabClass = 'vh-tab',
            tabActiveClass = 'is-active',
            tabDataAttribute = 'data-vh-tab',
            tabsLabel = 'Menu categories',
            footer = '',
            footerClass = '',
            closeText = 'CLOSE',
            closeAriaLabel = closeText,
            closePlacement = 'footer',
            showClose = true,
            closeOnBackdrop = true,
            closeOnEscape = true,
            onClose = null,
            initialFocus = null,
        } = options;

        if (!id) throw new Error('VoidUI.openMenuPanel requires an id.');
        const existing = document.getElementById(id);
        if (existing) { existing.__vhClose?.(); existing.remove(); return null; }

        const safeSize = ['sm', 'md', 'lg', 'full'].includes(size) ? size : 'md';
        const safeDataAttribute = /^data-[a-z0-9-]+$/.test(tabDataAttribute)
            ? tabDataAttribute : 'data-vh-tab';
        const isHeaderClose = showClose && closePlacement === 'header';
        const isFooterClose = showClose && closePlacement === 'footer';
        const overlay = document.createElement('div');
        overlay.id = id;
        overlay.className = `vh-overlay vh-overlay--${safeSize} vh-menu-overlay${overlayClass ? ` ${overlayClass}` : ''}`;
        overlay.setAttribute('role', 'dialog');
        overlay.setAttribute('aria-modal', 'true');
        if (title) overlay.setAttribute('aria-label', title);

        const tabsHtml = Array.isArray(tabs) && tabs.length
            ? `<nav class="${esc(tabsClass)} vh-menu-tabs" role="tablist" aria-label="${esc(tabsLabel)}">${tabs.map(item => {
                const key = String(item.key ?? '');
                const active = key === String(item.activeKey ?? '') || item.active === true;
                const classes = [tabClass, active ? tabActiveClass : ''].filter(Boolean).join(' ');
                return `<button type="button" role="tab" class="${esc(classes)}" ${safeDataAttribute}="${esc(key)}" aria-selected="${active ? 'true' : 'false'}">${item.icon ? `<span class="vh-menu-tab-icon" aria-hidden="true">${item.icon}</span>` : ''}<span>${esc(item.label ?? key)}</span></button>`;
            }).join('')}</nav>`
            : '';

        const closeButton = !showClose ? '' : (isHeaderClose && closeText === '✕'
            ? iconButton(closeAriaLabel, { icon: '✕', className: 'vh-menu-close', attrs: 'data-vh-menu-close' })
            : `<button type="button" class="vh-btn vh-btn--ghost vh-menu-close" data-vh-menu-close aria-label="${esc(closeAriaLabel)}">${esc(closeText)}</button>`);
        const footerMarkup = (footer || isFooterClose)
            ? `<footer class="vh-panel__foot vh-menu-footer ${esc(footerClass)}">${footer}${isFooterClose ? closeButton : ''}</footer>`
            : '';

        overlay.innerHTML = `
            <section class="vh-panel vh-menu-panel ${esc(panelClass)}" role="document">
                <header class="vh-panel__head vh-menu-header">
                    <div class="vh-panel__heading">
                        ${icon ? `<span class="vh-panel__icon" aria-hidden="true">${icon}</span>` : ''}
                        <div class="vh-panel__heading-text">
                            ${title ? `<h2 class="vh-panel__title">${esc(title)}</h2>` : ''}
                            ${subtitle ? `<p class="vh-panel__subtitle">${esc(subtitle)}</p>` : ''}
                        </div>
                    </div>
                    ${headerRight ? `<div class="vh-menu-header-right">${headerRight}</div>` : ''}
                    ${isHeaderClose ? closeButton : ''}
                </header>
                ${tabsHtml}
                <main${bodyId ? ` id="${esc(bodyId)}"` : ''} class="vh-panel__body vh-menu-body ${esc(bodyClass)}" data-vh-menu-body>${body}</main>
                ${footerMarkup}
            </section>`;

        const previousFocus = document.activeElement;
        document.body.appendChild(overlay);
        const panel = overlay.querySelector('.vh-menu-panel');
        const bodyEl = overlay.querySelector('[data-vh-menu-body]');
        const footerEl = overlay.querySelector('.vh-menu-footer');
        let closed = false;

        const close = () => {
            if (closed) return;
            closed = true;
            document.removeEventListener('keydown', onKey, true);
            overlay.remove();
            if (previousFocus && document.contains(previousFocus)) previousFocus.focus?.();
            onClose?.();
        };
        overlay.__vhClose = close;
        const onKey = event => {
            if (closed) return;
            if (closeOnEscape && event.key === 'Escape' && isTopOverlay(overlay)) {
                event.preventDefault();
                event.stopPropagation();
                close();
                return;
            }
            if (event.key === 'Tab') {
                if (event.target?.closest?.('[contenteditable="true"], [role="textbox"][contenteditable="true"]')) return;
                if (!isTopOverlay(overlay)) return;
                const items = focusables(overlay);
                if (!items.length) { event.preventDefault(); return; }
                if (event.shiftKey && document.activeElement === items[0]) {
                    event.preventDefault(); items[items.length - 1].focus();
                } else if (!event.shiftKey && document.activeElement === items[items.length - 1]) {
                    event.preventDefault(); items[0].focus();
                }
            }
        };
        // Delegate close clicks from the overlay: setFooter() replaces footer markup,
        // so binding directly to the original close button would lose the handler.
        overlay.addEventListener('click', event => {
            if (event.target.closest('[data-vh-menu-close]')) { event.preventDefault(); close(); }
        });
        if (closeOnBackdrop) overlay.addEventListener('click', event => {
            if (event.target === overlay) close();
        });
        document.addEventListener('keydown', onKey, true);
        requestAnimationFrame(() => {
            const target = (initialFocus && overlay.querySelector(initialFocus)) || focusables(overlay)[0];
            target?.focus?.({ preventScroll: true });
        });

        return {
            overlay, panel, head: overlay.querySelector('.vh-menu-header'),
            tabs: overlay.querySelector('.vh-menu-tabs'), body: bodyEl, footer: footerEl, close,
            setBody(html) { bodyEl.innerHTML = html; },
            setFooter(html) {
                let foot = overlay.querySelector('.vh-menu-footer');
                if (!foot) {
                    foot = document.createElement('footer');
                    foot.className = `vh-panel__foot vh-menu-footer ${footerClass}`;
                    panel.appendChild(foot);
                }
                foot.innerHTML = html + (isFooterClose ? closeButton : '');
            },
        };
    }

    function closeAllPanels() {
        const overlays = [...document.querySelectorAll('.vh-overlay,[role="dialog"][aria-modal="true"]')].reverse();
        overlays.forEach(overlay => {
            try {
                if (typeof overlay.__vhClose === 'function') overlay.__vhClose();
                else overlay.remove();
            } catch (error) { overlay.remove(); }
        });
        document.querySelectorAll('.vh-overlay,[role="dialog"][aria-modal="true"]').forEach(el => el.remove());
    }

    // ── Reusable markup ────────────────────────────────────────────────────────

    function tabs(items, activeKey = '') {
        return `<div class="vh-tabs" role="tablist">${items.map(item => `
            <button type="button" role="tab" class="vh-tab${item.key === activeKey || item.active ? ' is-active' : ''}" ` +
            `data-tab="${esc(item.key)}" aria-selected="${item.key === activeKey || item.active ? 'true' : 'false'}">` +
            `${item.icon ? `<span class="vh-tab__icon" aria-hidden="true">${item.icon}</span>` : ''}` +
            `<span>${esc(item.label)}</span></button>`).join('')}</div>`;
    }

    function bindTabs(root, onChange) {
        if (!root) return () => {};
        const buttons = [...root.querySelectorAll('[data-tab]')];
        const handler = e => {
            const btn = e.target.closest('[data-tab]');
            if (!btn) return;
            buttons.forEach(b => {
                const active = b === btn;
                b.classList.toggle('is-active', active);
                b.setAttribute('aria-selected', active ? 'true' : 'false');
            });
            onChange?.(btn.dataset.tab, btn);
        };
        root.addEventListener('click', handler);
        return () => root.removeEventListener('click', handler);
    }

    function field(label, control, options = {}) {
        const { hint = '', forId = '' } = options;
        return `<div class="vh-field">
            <label class="vh-field__label"${forId ? ` for="${esc(forId)}"` : ''}>${esc(label)}</label>
            ${control}
            ${hint ? `<p class="vh-field__hint">${esc(hint)}</p>` : ''}
        </div>`;
    }

    function searchInput(id, placeholder = 'Search…', label = 'Search') {
        return `<div class="vh-search">
            <span class="vh-search__icon" aria-hidden="true">⌕</span>
            <input id="${esc(id)}" type="search" class="vh-search__input" placeholder="${esc(placeholder)}" ` +
            `aria-label="${esc(label)}" autocomplete="off" />
        </div>`;
    }


    function selectInput(id, options, selected = '', label = 'Choose an option') {
        const html = options.map(option => {
            const value = String(option.value ?? '');
            return `<option value="${esc(value)}"${value === String(selected) ? ' selected' : ''}>${esc(option.label ?? value)}</option>`;
        }).join('');
        return `<select id="${esc(id)}" class="vh-select" aria-label="${esc(label)}">${html}</select>`;
    }

    function card(content, options = {}) {
        const { className = '', action = false, key = '', attrs = '' } = options;
        const roleAttrs = action
            ? ` tabindex="0" role="button" ${key ? `data-key="${esc(key)}"` : ''}`
            : '';
        return `<div class="vh-card ${className}"${roleAttrs} ${attrs}>${content}</div>`;
    }

    function bindCards(root, onActivate) {
        if (!root) return () => {};
        const handler = e => {
            const target = e.target.closest('.vh-card[tabindex]');
            if (!target) return;
            if (e.target.closest('button, input, select, textarea, a')) return;
            if (e.type === 'keydown' && e.key !== 'Enter' && e.key !== ' ') return;
            if (e.type === 'keydown') e.preventDefault();
            onActivate?.(target, e);
        };
        root.addEventListener('click', handler);
        root.addEventListener('keydown', handler);
        return () => {
            root.removeEventListener('click', handler);
            root.removeEventListener('keydown', handler);
        };
    }

    function empty(title, detail = '', icon = '◇') {
        return `<div class="vh-empty">
            <span class="vh-empty__icon" aria-hidden="true">${icon}</span>
            <p class="vh-empty__title">${esc(title)}</p>
            ${detail ? `<p class="vh-empty__detail">${esc(detail)}</p>` : ''}
        </div>`;
    }

    function progress(value, max = 100, options = {}) {
        const { tone = 'purple', label = '' } = options;
        const pct = max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
        return `<div class="vh-progress vh-progress--${tone}" role="progressbar" ` +
            `aria-valuenow="${esc(Math.round(value))}" aria-valuemin="0" aria-valuemax="${esc(max)}" ` +
            `aria-label="${esc(label || 'Progress')}">
            <span class="vh-progress__fill" style="width:${pct.toFixed(1)}%"></span>
        </div>`;
    }

    function pill(text, tone = 'neutral') {
        return `<span class="vh-pill vh-pill--${tone}">${esc(text)}</span>`;
    }

    function row(label, value, options = {}) {
        const { tone = '' } = options;
        return `<div class="vh-row"><span class="vh-row__label">${esc(label)}</span>` +
            `<span class="vh-row__value${tone ? ` vh-row__value--${tone}` : ''}">${value}</span></div>`;
    }

    // ── Notifications ──────────────────────────────────────────────────────────

    let toastHost = null;
    const toastTimers = new Set();
    function ensureToastHost() {
        if (toastHost && document.contains(toastHost)) return toastHost;
        toastHost = document.createElement('div');
        toastHost.id = 'vh-toast-host';
        toastHost.className = 'vh-toast-host';
        toastHost.setAttribute('role', 'status');
        toastHost.setAttribute('aria-live', 'polite');
        document.body.appendChild(toastHost);
        return toastHost;
    }

    function toast(title, options = {}) {
        if (window.__VOIDHOP_SESSION_TERMINATING__) return null;
        const { detail = '', icon = '✦', tone = 'purple', duration = 3800 } = options;
        const host = ensureToastHost();
        const node = fromHTML(`<div class="vh-toast vh-toast--${tone}">
            <span class="vh-toast__icon" aria-hidden="true">${icon}</span>
            <span class="vh-toast__text">
                <strong>${esc(title)}</strong>
                ${detail ? `<small>${esc(detail)}</small>` : ''}
            </span>
        </div>`);
        host.appendChild(node);
        requestAnimationFrame(() => node.classList.add('is-visible'));
        let removeTimer = null;
        const hideTimer = setTimeout(() => {
            toastTimers.delete(hideTimer);
            if (window.__VOIDHOP_SESSION_TERMINATING__) return;
            node.classList.remove('is-visible');
            removeTimer = setTimeout(() => {
                toastTimers.delete(removeTimer);
                node.remove();
            }, 260);
            toastTimers.add(removeTimer);
        }, duration);
        toastTimers.add(hideTimer);
        return node;
    }
    function dismissAllToasts() {
        toastTimers.forEach(timer => clearTimeout(timer));
        toastTimers.clear();
        toastHost?.remove();
        toastHost = null;
    }

    // Makes existing clickable card-like divs keyboard reachable. The caller
    // owns the click handler; this only translates Enter/Space into a click.
    // Safe to call repeatedly on the same root.
    function enhanceClickables(root) {
        if (!root || root.dataset.vhEnhanced === '1') return () => {};
        root.dataset.vhEnhanced = '1';
        const onKey = e => {
            const target = e.target.closest('.vh-card[tabindex], [data-actionable][tabindex]');
            if (!target) return;
            if (e.key !== 'Enter' && e.key !== ' ') return;
            e.preventDefault();
            target.click();
        };
        root.addEventListener('keydown', onKey);
        return () => root.removeEventListener('keydown', onKey);
    }

    return {
        esc, fromHTML, focusables, isTopOverlay,
        button, iconButton, menuButton, stat, setLoading,
        closeExistingPanel, openMenuPanel, closeAllPanels,
        dismissAllToasts,
        tabs, bindTabs, field, searchInput, selectInput,
        card, bindCards, enhanceClickables,
        empty, progress, pill, row,
        toast,
    };
})();
