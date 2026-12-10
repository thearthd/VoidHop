// Persistent in-game notification inbox. Notifications are written and read
// through authenticated server functions; the browser never queries the table.
(() => {
    'use strict';
    const POLL_INTERVAL_MS = 30_000;
    let pollingTimer = null;
    let menuActive = false;
    let previousUnread = null;
    let currentUsername = null;

    const esc = value => VoidUI.esc(value == null ? '' : String(value));
    const fmt = value => Number.isFinite(Number(value)) ? Number(value).toLocaleString() : '—';
    const formatTime = value => {
        const d = value ? new Date(value) : null;
        return d && Number.isFinite(d.getTime()) ? d.toLocaleString() : '—';
    };

    function setMenuBadge(count) {
        const button = document.getElementById('m-notifications');
        if (!button) return;
        let badge = button.querySelector('.vh-notification-count');
        if (!badge) {
            badge = document.createElement('span');
            badge.className = 'vh-notification-count';
            badge.setAttribute('aria-hidden', 'true');
            button.appendChild(badge);
        }
        const value = Math.max(0, Math.floor(Number(count) || 0));
        badge.textContent = value > 9 ? '9+' : String(value);
        badge.hidden = value <= 0;
        button.setAttribute('aria-label', value ? `Notifications, ${value} unread` : 'Notifications');
        button.classList.toggle('has-unread-notifications', value > 0);
    }

    async function refreshBadge({ silent = true } = {}) {
        if (!Auth?.isLoggedIn?.()) {
            setMenuBadge(0);
            return { ok: true, unreadCount: 0 };
        }
        const result = await VoidHopDB.getNotifications();
        if (!result?.ok) return result;
        const unread = Number(result.unreadCount) || 0;
        setMenuBadge(unread);
        if (!silent && previousUnread !== null && unread > previousUnread) {
            VoidUI.toast('New notification', { detail: 'Open your notifications to see the update.', tone: 'success', icon: '🔔' });
        }
        previousUnread = unread;
        return result;
    }

    function startMenuPolling() {
        menuActive = true;
        const button = document.getElementById('m-notifications');
        const session = Auth?.getSession?.();
        const username = session?.username || null;
        if (username !== currentUsername) {
            currentUsername = username;
            previousUnread = null;
        }
        if (button) button.hidden = !username;
        if (!Auth?.isLoggedIn?.()) {
            setMenuBadge(0);
            return;
        }
        clearInterval(pollingTimer);
        refreshBadge({ silent: previousUnread === null });
        pollingTimer = setInterval(() => {
            if (!menuActive || !document.getElementById('menu-overlay')) return;
            refreshBadge({ silent: false });
        }, POLL_INTERVAL_MS);
    }

    function stopMenuPolling() {
        menuActive = false;
        clearInterval(pollingTimer);
        pollingTimer = null;
    }

    function renderNotification(item) {
        const type = item.notification_type === 'leaderboard_approved' ? 'approved' :
            item.notification_type === 'leaderboard_rejected' ? 'rejected' : 'update';
        const icon = type === 'approved' ? '✓' : type === 'rejected' ? '!' : item.notification_type === 'client_update' ? '↻' : '•';
        const note = item.details?.reviewerNote ? `<p class="vh-notification-note">Reviewer note: ${esc(item.details.reviewerNote)}</p>` : '';
        const difficulty = item.details?.difficulty ? `<span>${esc(String(item.details.difficulty).toUpperCase())}</span>` : '';
        const score = item.details?.score != null ? `<span>${fmt(item.details.score)} POINTS</span>` : '';
        return `<article class="vh-notification-card vh-notification-card--${type}${item.read_at ? ' is-read' : ' is-unread'}">
            <div class="vh-notification-symbol" aria-hidden="true">${icon}</div>
            <div class="vh-notification-copy">
                <div class="vh-notification-heading"><strong>${esc(item.title)}</strong><time>${esc(formatTime(item.created_at))}</time></div>
                <p>${esc(item.message)}</p>
                ${(difficulty || score) ? `<div class="vh-notification-meta">${difficulty}${score}</div>` : ''}
                ${note}
            </div>
            ${item.read_at ? '' : '<span class="vh-notification-unread-dot" aria-label="Unread"></span>'}
        </article>`;
    }

    async function show() {
        if (!Auth?.isLoggedIn?.()) {
            VoidUI.toast('Sign in required', { detail: 'Sign in to receive leaderboard review notifications.', tone: 'warning' });
            return null;
        }
        const panel = VoidUI.openMenuPanel({
            id: 'vh-notifications-overlay', title: 'NOTIFICATIONS', subtitle: 'STAY UP TO DATE',
            icon: '🔔', size: 'md', panelClass: 'vh-menu-panel--notifications', bodyClass: 'vh-notifications-body',
            body: VoidUI.empty('Loading notifications', 'Checking your account inbox…', '🔔'),
            closeText: 'CLOSE', closePlacement: 'footer',
        });
        if (!panel) return null;
        const result = await VoidHopDB.getNotifications();
        if (!panel.overlay.isConnected) return panel;
        if (!result?.ok) {
            panel.setBody(VoidUI.empty('Notifications unavailable', result?.error || 'Could not load your notifications.', '⚠️'));
            return panel;
        }
        const items = Array.isArray(result.notifications) ? result.notifications : [];
        panel.setBody(items.length
            ? `<div class="vh-notifications-toolbar"><span>${items.length} RECENT NOTIFICATION${items.length === 1 ? '' : 'S'}</span><span>PRIVATE TO YOUR ACCOUNT</span></div><div class="vh-notification-list">${items.map(renderNotification).join('')}</div>`
            : VoidUI.empty('You are all caught up', 'Leaderboard approvals and other account notices will appear here.', '✓'));
        const unreadIds = items.filter(item => !item.read_at).map(item => item.notification_id);
        if (unreadIds.length) {
            const marked = await VoidHopDB.markNotificationsRead(unreadIds);
            if (marked?.ok) {
                setMenuBadge(Math.max(0, (Number(result.unreadCount) || unreadIds.length) - unreadIds.length));
                previousUnread = Math.max(0, (Number(result.unreadCount) || unreadIds.length) - unreadIds.length);
                panel.body.querySelectorAll('.vh-notification-card.is-unread').forEach(card => {
                    card.classList.remove('is-unread');
                    card.classList.add('is-read');
                    card.querySelector('.vh-notification-unread-dot')?.remove();
                });
            }
        } else {
            setMenuBadge(Number(result.unreadCount) || 0);
            previousUnread = Number(result.unreadCount) || 0;
        }
        return panel;
    }

    window.addEventListener('voidhopAuthChanged', () => {
        if (Auth?.isLoggedIn?.()) {
            if (menuActive) startMenuPolling();
        } else {
            previousUnread = null;
            currentUsername = null;
            const button = document.getElementById('m-notifications');
            if (button) button.hidden = true;
            setMenuBadge(0);
        }
    });

    window.NotificationsUI = { show, startMenuPolling, stopMenuPolling, refreshBadge };
})();
