// infoPanel.js — owns Info, update notes, Terms of Service and Privacy Policy.
// All pages use VoidUI's shared panel, controls, and theme tokens.

const TERMS = `
        <h2>VoidHop Terms of Service</h2>
        <p><strong>Last updated: December 10, 2026</strong></p>
        <p>These terms apply when you access or play VoidHop. By using the game or its online services, you agree to follow them. Do not use the online services if you do not agree.</p>
        <h3>Accounts and security</h3><p>Keep your account credentials private and use only an account you are authorized to control. You are responsible for activity performed through your account. Do not attempt to access another account, bypass rate limits, interfere with the service, exploit vulnerabilities, or disrupt other players.</p>
        <h3>Offline play and online features</h3><p>VoidHop may allow gameplay from files cached by your browser when offline. Offline play does not create a cloud save. Purchases, account changes, cloud saves, online rewards, notification synchronization, and leaderboard submissions require a working connection. Local/offline changes may be lost when the page is closed or refreshed.</p>
        <h3>Leaderboard eligibility and submission</h3><p>Eligible scores must be strictly above 30,000 on Easy, 20,000 on Medium, 10,000 on Hard, or 30,000 on Coinless Easy. Coinless Easy also requires zero coins collected during the run. A score equal to a threshold does not qualify. Submissions require an account, a valid server-issued run ticket, and the separate gameplay-review consent shown at submission.</p>
        <h3>Leaderboard review and notifications</h3><p>Qualifying submissions begin as pending and are not public until approved by a VoidHop reviewer. VoidHop may approve or reject a submission after reviewing available server-validated run facts and, where provided with consent, gameplay evidence. A decision applies to the pending leaderboard categories for that run. The game may place an approval or rejection notice in the player's in-game notification inbox, including the run difficulty and score. Notifications require the player to reconnect and open the game to synchronize; while the main menu is open, the inbox checks for new notices periodically. They are not guaranteed to be delivered as email, SMS, or operating-system push alerts. Meeting a score requirement does not guarantee approval. Review decisions may be appealed using the contact address below.</p>
        <h3>Fair play and prohibited conduct</h3><p>Do not modify requests or client data to obtain rewards, fabricate run evidence, use automation or scripts to gain an unfair advantage, exploit bugs, manipulate leaderboards, or interfere with service availability. VoidHop may rate-limit, suspend, or close accounts and remove leaderboard entries when abuse is detected.</p>
        <h3>Events and announcements</h3><p>VoidHop may display patch notes, news pages, events, images, and announcements created by authorized project administrators through the in-game Events editor. Pages may contain formatted text, headings, bullet or numbered lists, clickable links, image galleries, and links that open an image viewer. The Events board artwork may be selected by filename from the project's configured Git-based asset bundle. Event pages are displayed newest-first and may be edited, unpublished, or removed at any time. Announcements are informational and do not promise that a feature, reward, or event will remain available. Links to third-party sites are provided for convenience and are subject to those sites' own terms and policies.</p>
        <h3>Game content and changes</h3><p>Game names, art, code, audio, and other content are owned by their respective rights holders. Do not copy, redistribute, reverse engineer, or commercially exploit content except where applicable law or an express license permits it. Features, balances, prices, rewards, event information, and rules may change as the game is updated.</p>
        <h3>Availability and disclaimers</h3><p>VoidHop is provided on an as-available basis. Online services may be interrupted, changed, or discontinued. To the extent permitted by applicable law, the project operator disclaims implied warranties and is not responsible for loss of temporary offline progress or interruptions outside its reasonable control.</p>
        <h3>Contact</h3><p>General bug reports and feature suggestions: <a href="https://github.com/thearthd/VoidHop/issues" target="_blank" rel="noopener">public GitHub Issues page</a>. Do not post passwords, session tokens, private account details, or other sensitive information in public issues. A dedicated private support email or privacy-request form is not currently published. Do not submit private account or privacy information through a public issue. The <a href="https://github.com/thearthd" target="_blank" rel="noopener">project maintainer GitHub profile</a> is the public maintainer page.</p>`;

const PRIVACY = `
        <h2>VoidHop Privacy Policy</h2>
        <p><strong>Last updated: December 10, 2026</strong></p>
        <h3>Information processed for accounts and cloud play</h3><p>When you create an account or use cloud features, VoidHop processes your username, authentication/session data, game settings, progression, purchases/unlocks, and account activity needed to operate the service. Passwords are handled by the account system and are not included in gameplay review evidence.</p>
        <h3>Run information for normal cloud rewards</h3><p>When an online run has a server-issued run ticket and you use cloud rewards, the game sends a run summary for server validation. This includes the run identifier, difficulty, score, duration, tile landings, coins and coin sources, skips, power-ups, jumps, boosts, score events, and related reward/progression information. The server stores validated run facts and reward-processing timestamps so it can prevent duplicate or inconsistent reward claims. Ticketed runs may be temporarily queued in browser storage while waiting for a connection to return.</p>
        <h3>Optional leaderboard review evidence</h3><p>During an active, unpaused run, the game records configured gameplay keyboard key down/up events and held-key snapshots, lane changes, jumps, boosts, landings, coin pickups (including source and tile context), skips, and each power-up collected, activated, consumed, or ended, with gameplay action state snapshots. It also records periodic samples of elapsed time, player position, score, coins, tiles, speed, and held controls. The detailed review record remains in the current browser session's memory until you choose to submit an eligible leaderboard score and accept the review consent. If you decline, close the page, or do not submit, this additional detailed evidence is not uploaded. Only gameplay keyboard controls are recorded; mouse, touch, and gamepad activity are not captured by this review logger. This recording is not a general keylogger: it does not record passwords, account-form typing, free-text entry, chat, browser shortcuts, or keyboard activity outside active gameplay.</p>
        <h3>Leaderboard review decisions and notifications</h3><p>When a reviewer approves or rejects a submitted run, VoidHop stores an in-game notification for the account that submitted it. The notification may include the run's difficulty, score, decision, review date, and any reviewer note provided for that decision. Notification records are associated with the account username and read status. The signed-in player can retrieve only their own notifications through the authenticated game service. While the main menu is open, the game checks for new notices every 30 seconds. Notifications are retained until removed by the project operator; marking one as read does not delete it. The game does not send these notices by email, SMS, or operating-system push notification.</p>
        <h3>Events, images, links, and local viewed status</h3><p>Authorized project administrators create, edit, publish, and unpublish Events pages using an in-game administration panel. The server checks the administrator role for every change and records event-management actions in the administrative audit log. Published event titles, formatted article text, publication dates, image URLs, and clickable links are public game content. The content may include third-party HTTPS image links and links to external websites. Opening those links may allow the destination site or image host to receive ordinary connection information under its own privacy policy. The Events board artwork uses a filename selected by an administrator from the configured Git-based asset bundle. Published pages are ordered newest-first. The browser stores the most recently viewed event timestamp locally so the game can indicate when a page has changed since the player last opened Events. This viewed timestamp is not uploaded as a player profile field.</p>
        <h3>Leaderboard display and refresh controls</h3><p>Approved leaderboard standings are cached in the running game session to avoid repeated requests. The cache is cleared when the game is relaunched. Players can request a manual refresh no more than once every 10 seconds, with a maximum of 20 manual refreshes per game launch; the server also rate-limits leaderboard requests. The cache contains public leaderboard entries only, such as username, score, category, and submission date.</p>
        <h3>Timestamps and reliability</h3><p>Gameplay event records include elapsed-time offsets and device-clock timestamps. Device-clock timestamps and client-reported telemetry can be inaccurate or modified, so they are supporting evidence only. The server records authoritative timestamps for run-ticket creation, run validation, reward processing, evidence receipt, leaderboard submission, and review notification creation.</p>
        <h3>Why information is used</h3><p>Information is used to provide accounts and cloud saves, calculate and validate online rewards, operate leaderboards, notify players of review outcomes, display public events, review suspicious scores, prevent abuse, enforce rate limits, maintain security, and respond to support or privacy requests.</p>
        <h3>Who can access it</h3><p>Private account, session, run-ticket, notification, and review-evidence tables are restricted to server-side functions and authorized project operators. Ordinary players cannot read another player's private notification or review evidence. Public leaderboard pages return approved entries only. Published event content and public event images can be viewed by anyone using the game.</p>
        <h3>Connection and abuse-prevention information</h3><p>VoidHop’s server uses connection-origin information and the client IP address provided by its hosting edge service to enforce request limits and prevent abuse. The application derives a keyed hash for its rate-limit records instead of storing the raw IP address in the game’s rate-limit table. Supabase, the hosting provider, and other infrastructure providers may process connection information in their own operational or security logs under their respective policies.</p>
        <h3>Retention</h3><p>Detailed leaderboard evidence is configured to expire 90 days after submission. The project operator must run or schedule the supplied server-side cleanup procedure for deletion to occur; expiry is not automatic until that schedule is configured. Approved leaderboard entries may remain public until removed. Notification records remain until removed by the project operator. Account and cloud data are retained while needed to provide the service, comply with applicable obligations, or resolve abuse and disputes, subject to backups and technical limits.</p>
        <h3>Storage, offline mode, and service providers</h3><p>VoidHop uses browser storage and service-worker caches to keep game files available offline. Each hosting link has a separate browser cache. The game uses Supabase for account, database, storage, and backend services and may load game assets from configured content-delivery/hosting providers. Those providers may process connection information as needed to deliver their services and are subject to their own policies.</p>
        <h3>Your choices and contact</h3><p>You may play offline where files are cached, but cloud features will be unavailable. You may decline optional leaderboard evidence submission; doing so means that run will not enter the leaderboard review process.</p><p>For general bug reports and feature suggestions, use the <a href="https://github.com/thearthd/VoidHop/issues" target="_blank" rel="noopener">public GitHub Issues page</a>. Do not post passwords, session tokens, private account details, or other sensitive information there. A dedicated private support email or privacy-request form is not currently published; do not submit private account or privacy information through a public issue. The <a href="https://github.com/thearthd" target="_blank" rel="noopener">project maintainer GitHub profile</a> is the public maintainer page.</p>`;


// Legal pages use the same card language as the other menus instead of a wall
// of unformatted prose. The source strings above stay untouched; this only
// groups their headings and paragraphs into reusable VoidUI cards.
function renderDocument(source) {
    const template = document.createElement('template');
    template.innerHTML = source;
    const nodes = Array.from(template.content.children);
    const heading = nodes.find(node => node.tagName === 'H2');
    const intro = [];
    const sections = [];
    let current = null;

    nodes.forEach(node => {
        if (node.tagName === 'H2') return;
        if (node.tagName === 'H3') {
            current = {
                title: node.textContent.trim(),
                body: [],
                id: `vh-doc-${sections.length + 1}`,
            };
            sections.push(current);
            return;
        }
        if (!current) intro.push(node.outerHTML);
        else current.body.push(node.outerHTML);
    });

    const toc = sections.map(section =>
        `<a href="#${section.id}">${VoidUI.esc(section.title)}</a>`
    ).join('');
    const sectionCards = sections.map((section, index) => `
        <section class="vh-doc-section vh-card" id="${section.id}">
            <h3 class="vh-doc-section-title">
                <span class="vh-doc-index">${String(index + 1).padStart(2, '0')}</span>
                ${VoidUI.esc(section.title)}
            </h3>
            <div class="vh-doc-copy">${section.body.join('')}</div>
        </section>`).join('');

    return `<div class="vh-doc">
        <article class="vh-doc-lead vh-card">
            <div class="vh-doc-kicker">VOIDHOP INFORMATION</div>
            <h3 class="vh-doc-title">${VoidUI.esc(heading ? heading.textContent.trim() : '')}</h3>
            <div class="vh-doc-meta">${intro.join('')}</div>
        </article>
        ${toc ? `<nav class="vh-doc-toc vh-card" aria-label="Document sections">
            <div class="vh-doc-toc-title">ON THIS PAGE</div>
            <div class="vh-doc-toc-links">${toc}</div>
        </nav>` : ''}
        ${sectionCards}
    </div>`;
}

function showInfoPanel() {
    const DEFS = PowerupManager.DEFINITIONS;
    const descriptions = {
        void_wings: 'Saves you from one fall — consumed on use.',
        lunar_drift: 'Reduces gravity so you float further between tiles.',
        coin_heaven: 'Instantly rains coins from above.',
        rift_step: 'Grants one rift jump mid air.',
        hyperdrive: 'Boosts speed and earns bonus coins every 0.5 seconds while active.',
        big_tiles: 'Platforms grow massive, making every jump easier to land.',
        coin_frenzy: 'A coin spawns on every platform until the frenzy ends.',
        score_surge: 'Adds 2 to your score multiplier.',
    };
    const cards = Object.entries(DEFS).map(([id, definition]) => {
        const duration = definition.duration === 0 ? 'One-shot' : `${definition.duration}s`;
        const icon = definition.icon
            ? `<img src="${VoidUI.esc(definition.icon)}" alt="" loading="lazy">`
            : `<span class="power-icon-fallback">${VoidUI.esc(definition.emoji || '◆')}</span>`;
        return `<article class="power-card" style="--card-color:${VoidUI.esc(definition.color || 'var(--vh-violet)')}">
            <div class="power-icon">${icon}</div>
            <div class="power-copy">
                <div class="power-name">${VoidUI.esc(definition.name)}</div>
                <div class="power-desc">${VoidUI.esc(descriptions[id] || '')}</div>
                <div class="power-meta"><span class="pill">${VoidUI.esc(duration)}</span><span class="pill dim">Power-up</span></div>
            </div>
        </article>`;
    }).join('');

    return VoidUI.openMenuPanel({
        id: 'info-menu-overlay',
        title: 'POWER-UPS',
        subtitle: 'EVERY POWER-UP',
        icon: 'ℹ️',
        size: 'lg',
        panelClass: 'vh-menu-panel--info',
        bodyClass: 'info-grid vh-info-grid',
        body: cards,
        footer: `<span class="vh-menu-footer-note">© 2026 VOIDHOP v${VoidUI.esc(VOIDHOP.VERSION)}</span>
            ${VoidUI.button('TERMS OF SERVICE', { variant: 'secondary', attrs: 'id="info-terms-btn"' })}
            ${VoidUI.button('PRIVACY POLICY', { variant: 'secondary', attrs: 'id="info-privacy-btn"' })}`,
        closeText: 'CLOSE',
        closePlacement: 'footer',
        onClose() {},
    }) && (() => {
        const overlay = document.getElementById('info-menu-overlay');
        overlay?.querySelector('#info-events-btn')?.addEventListener('click', () => window.InfoPanel?.showEvents());
        overlay?.querySelector('#info-terms-btn')?.addEventListener('click', () => window.InfoPanel?.showLegal('terms'));
        overlay?.querySelector('#info-privacy-btn')?.addEventListener('click', () => window.InfoPanel?.showLegal('privacy'));
        return overlay;
    })();
}

const EVENTS_LAST_SEEN_KEY = 'voidhop_events_last_seen_v1';
const EVENTS_CACHE_KEY = 'voidhop_events_cache_v3';
let eventsCache = null;
let eventsCacheAt = 0;
let eventsFetchPromise = null;
let eventBoardImageAsset = 'vhub_v1.00.png';
const EVENTS_CACHE_MS = 60_000;

function restoreEventsCache() {
    if (eventsCache !== null) return;
    try {
        const raw = sessionStorage.getItem(EVENTS_CACHE_KEY);
        if (!raw) return;
        const stored = JSON.parse(raw);
        const age = Date.now() - Number(stored?.cachedAt || 0);
        if (!Array.isArray(stored?.events) || !Number.isFinite(age) || age < 0 || age >= EVENTS_CACHE_MS) {
            sessionStorage.removeItem(EVENTS_CACHE_KEY);
            return;
        }
        eventsCache = stored.events;
        eventsCacheAt = Number(stored.cachedAt);
        eventBoardImageAsset = safeBoardFilename(stored.boardImageAsset || eventBoardImageAsset);
        updateBoardArtwork(eventBoardImageAsset);
        updateEventsBadge(eventsCache);
    } catch { /* sessionStorage can be unavailable */ }
}

function storeEventsCache(events, boardImageAsset) {
    try {
        sessionStorage.setItem(EVENTS_CACHE_KEY, JSON.stringify({
            cachedAt: eventsCacheAt,
            boardImageAsset: safeBoardFilename(boardImageAsset || eventBoardImageAsset),
            events,
        }));
    } catch { /* memory cache still works if storage is full or disabled */ }
}

function invalidateEventsCache() {
    eventsCache = null;
    eventsCacheAt = 0;
    try { sessionStorage.removeItem(EVENTS_CACHE_KEY); } catch { /* ignore */ }
}

function latestEventTimestamp(events) {
    return (events || []).reduce((latest, event) => {
        const value = event.updated_at || event.published_at || '';
        return value > latest ? value : latest;
    }, '');
}

function readLastViewedEvent() {
    try { return localStorage.getItem(EVENTS_LAST_SEEN_KEY) || ''; } catch { return ''; }
}

function safeBoardFilename(value) {
    const name = String(value || '').trim();
    return /^[a-z0-9][a-z0-9._-]{0,99}\.(?:png|jpe?g|webp|gif)$/i.test(name) && !name.includes('..')
        ? name : 'vhub_v1.00.png';
}

function boardImageUrl(value = eventBoardImageAsset) {
    const base = window.__VOIDHOP_CDN_BASE__ || window.__VOIDHOP_ASSET_BASE__ || '';
    if (!base) return ASSET_URLS.bg_updateboard;
    return `${base}Textures/Menu/updateboards/${encodeURIComponent(safeBoardFilename(value))}`;
}

function updateBoardArtwork(value) {
    if (value) eventBoardImageAsset = safeBoardFilename(value);
    const image = document.querySelector('.menu-events-trigger .menu-updateboard-trigger');
    if (image) image.src = boardImageUrl(eventBoardImageAsset);
}

function updateEventsBadge(events) {
    const latest = latestEventTimestamp(events);
    const unseen = !!latest && latest > readLastViewedEvent();
    const badge = document.querySelector('.menu-events-new-badge');
    if (badge) badge.hidden = !unseen;
    const trigger = document.querySelector('.menu-events-trigger');
    if (trigger) trigger.setAttribute('aria-label', unseen ? "What's New and Events — new since last viewed" : "What's New and Events");
    return unseen;
}

async function getEvents(force = false) {
    restoreEventsCache();
    // The launch refresh may already be underway when the player clicks the
    // board. Reuse it even when a fresh persisted snapshot is also available.
    if (eventsFetchPromise) return eventsFetchPromise;
    const cacheFresh = eventsCache !== null && Date.now() - eventsCacheAt < EVENTS_CACHE_MS;
    if (!force && cacheFresh) {
        return { ok: true, events: eventsCache, boardImageAsset: eventBoardImageAsset, cached: true };
    }
    if (typeof VoidHopDB === 'undefined' || typeof VoidHopDB.getEvents !== 'function') {
        return { ok: false, error: 'The events service is not available.' };
    }
    eventsFetchPromise = (async () => {
        const result = await VoidHopDB.getEvents();
        if (result?.ok) {
            eventsCache = Array.isArray(result.events) ? result.events : [];
            eventsCacheAt = Date.now();
            eventBoardImageAsset = safeBoardFilename(result.boardImageAsset || eventBoardImageAsset);
            storeEventsCache(eventsCache, eventBoardImageAsset);
            updateBoardArtwork(eventBoardImageAsset);
            updateEventsBadge(eventsCache);
            return { ...result, events: eventsCache, boardImageAsset: eventBoardImageAsset, cached: false };
        }
        // Keep the last good snapshot visible during a temporary outage.
        if (eventsCache !== null) {
            return { ok: true, events: eventsCache, boardImageAsset: eventBoardImageAsset, cached: true, stale: true, refreshError: result?.error || 'Refresh failed.' };
        }
        return result;
    })();
    try { return await eventsFetchPromise; }
    finally { eventsFetchPromise = null; }
}

async function refreshEventIndicator(force = false) {
    const result = await getEvents(!!force);
    if (result?.ok) updateEventsBadge(result.events || eventsCache || []);
    return result;
}

function eventImageUrl(value) {
    if (typeof value !== 'string' || !value.trim()) return '';
    try {
        const url = new URL(value);
        return url.protocol === 'https:' && !url.username && !url.password ? url.href : '';
    } catch { return ''; }
}

function eventContentHtml(event) {
    if (typeof event.content_html === 'string' && event.content_html.trim()) return event.content_html;
    return String(event.content || '').replace(/\r\n?/g, '\n').split('\n')
        .map(line => line ? `<p>${VoidUI.esc(line)}</p>` : '<div class="vh-event-paragraph-gap"></div>').join('');
}

function buildEventArticle(event, pageIndex, totalPages) {
    const template = document.createElement('template');
    template.innerHTML = eventContentHtml(event);
    const hero = eventImageUrl(event.image_url);
    const gallery = (Array.isArray(event.gallery_images) ? event.gallery_images : []).map((value, index) => {
        const url = eventImageUrl(value);
        if (!url) return '';
        return `<button type="button" class="vh-event-gallery-item" data-event-image="${VoidUI.esc(url)}" aria-label="Open event image ${index + 1}"><img src="${VoidUI.esc(url)}" alt="Event image ${index + 1}" loading="lazy" referrerpolicy="no-referrer"></button>`;
    }).join('');
    const date = event.published_at ? new Date(event.published_at) : null;
    const dateText = date && Number.isFinite(date.getTime())
        ? date.toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' }) : '';
    const tags = (Array.isArray(event.tags) ? event.tags : []).map(tag => String(tag || '').trim()).filter(Boolean).slice(0, 8);
    return `<article class="vh-event-page">
        ${tags.length ? `<div class="vh-event-tags">${tags.map(tag => `<span>${VoidUI.esc(tag)}</span>`).join('')}</div>` : ''}
        <h1 class="vh-event-page-title">${VoidUI.esc(event.title || 'VoidHop Update')}</h1>
        <div class="vh-event-page-date"><time>${VoidUI.esc(dateText)}</time><span aria-hidden="true">⌁</span></div>
        <hr class="vh-event-rule">
        ${hero ? `<img class="vh-event-hero" src="${VoidUI.esc(hero)}" alt="${VoidUI.esc(event.title || 'Event image')}" loading="lazy" referrerpolicy="no-referrer">` : ''}
        <div class="vh-event-rich-content">${template.innerHTML}</div>
        ${gallery ? `<section class="vh-event-gallery-wrap"><h2>Images</h2><div class="vh-event-gallery">${gallery}</div></section>` : ''}
        <div class="vh-event-page-counter">PAGE ${pageIndex + 1} OF ${totalPages}</div>
    </article>`;
}

function showEventImage(url, alt = 'Event image') {
    const safe = eventImageUrl(url);
    if (!safe) return;
    document.getElementById('vh-event-lightbox')?.remove();
    const overlay = document.createElement('div');
    overlay.id = 'vh-event-lightbox';
    overlay.className = 'vh-event-lightbox';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', alt);
    overlay.innerHTML = `<button type="button" class="vh-event-lightbox-close" aria-label="Close image">×</button><img src="${VoidUI.esc(safe)}" alt="${VoidUI.esc(alt)}" referrerpolicy="no-referrer">`;
    const close = () => { overlay.remove(); document.removeEventListener('keydown', onKey, true); };
    const onKey = event => { if (event.key === 'Escape') close(); };
    overlay.addEventListener('click', event => { if (event.target === overlay || event.target.closest('.vh-event-lightbox-close')) close(); });
    document.addEventListener('keydown', onKey, true);
    document.body.appendChild(overlay);
    overlay.querySelector('img')?.addEventListener('error', () => {
        const img = overlay.querySelector('img');
        if (img) img.alt = 'This image could not be loaded.';
    });
    overlay.querySelector('button')?.focus();
}

function canManageEvents() {
    if (!Auth?.isLoggedIn?.()) return Promise.resolve(false);
    return VoidHopDB.adminLeaderboard('whoami').then(result => !!result?.ok && !!result.role).catch(() => false);
}

async function showEvents() {
    const panel = VoidUI.openMenuPanel({
        id: 'update-panel-overlay', title: 'EVENTS', subtitle: 'VOIDHOP NEWS',
        icon: '✦', size: 'lg', panelClass: 'vh-menu-panel--update vh-menu-panel--events',
        bodyClass: 'vh-update-body vh-events-body',
        body: VoidUI.empty('Loading events', 'Checking for updates…', '✦'),
        showClose: false, footer: '<span class="vh-menu-footer-note">VOIDHOP NEWS</span>',
    });
    if (!panel) return null;
    panel.setFooter('<span class="vh-menu-footer-note">VOIDHOP NEWS</span><button type="button" class="vh-btn vh-btn--ghost" id="vh-close-events">CLOSE</button>');
    panel.overlay.querySelector('#vh-close-events')?.addEventListener('click', () => panel.close());
    const [result, isAdmin] = await Promise.all([getEvents(false), canManageEvents()]);
    if (!panel.overlay.isConnected) return panel;
    if (!result?.ok) {
        panel.setBody(VoidUI.empty('Events unavailable', result?.error || 'Could not load events. Please reconnect and try again.', '⚠️'));
        return panel;
    }
    const events = (Array.isArray(result.events) ? result.events : []).slice().sort((a, b) =>
        String(b.published_at || '').localeCompare(String(a.published_at || '')));
    let pageIndex = 0;
    const renderPage = () => {
        if (!events.length) {
            panel.setBody(VoidUI.empty('No events right now', 'Check back here for announcements, updates, and limited-time events.', '✦'));
            return;
        }
        const event = events[pageIndex];
        panel.setBody(`${buildEventArticle(event, pageIndex, events.length)}
            <nav class="vh-event-pagination" aria-label="Event pages">
                <button type="button" class="vh-btn vh-btn--secondary" data-event-page="newer" ${pageIndex === 0 ? 'disabled' : ''}>← NEWER</button>
                <label class="vh-event-page-jump">PAGE <input type="number" min="1" max="${events.length}" value="${pageIndex + 1}" aria-label="Go to page number" data-event-page-number> OF ${events.length}</label>
                <button type="button" class="vh-btn vh-btn--secondary" data-event-page="older" ${pageIndex >= events.length - 1 ? 'disabled' : ''}>OLDER →</button>
            </nav>`);
        panel.body.querySelector('[data-event-page="newer"]')?.addEventListener('click', () => { pageIndex = Math.max(0, pageIndex - 1); renderPage(); });
        panel.body.querySelector('[data-event-page="older"]')?.addEventListener('click', () => { pageIndex = Math.min(events.length - 1, pageIndex + 1); renderPage(); });
        const pageInput = panel.body.querySelector('[data-event-page-number]');
        const jumpToPage = () => { const requested = Number(pageInput?.value); if (!Number.isInteger(requested) || requested < 1 || requested > events.length) { if (pageInput) pageInput.value = String(pageIndex + 1); return; } pageIndex = requested - 1; renderPage(); };
        pageInput?.addEventListener('change', jumpToPage);
        pageInput?.addEventListener('keydown', event => { if (event.key === 'Enter') { event.preventDefault(); jumpToPage(); } });
    };
    const handleEventContentClick = event => {
        const imageLink = event.target.closest('a[data-show-image="true"]');
        const galleryButton = event.target.closest('[data-event-image]');
        if (imageLink) {
            event.preventDefault();
            showEventImage(imageLink.getAttribute('href'), imageLink.textContent.trim() || 'Event image');
        } else if (galleryButton) {
            event.preventDefault();
            showEventImage(galleryButton.getAttribute('data-event-image'), galleryButton.querySelector('img')?.alt || 'Event image');
        }
    };
    renderPage();
    panel.body.addEventListener('click', handleEventContentClick);
    const latest = latestEventTimestamp(events);
    if (latest) {
        try { localStorage.setItem(EVENTS_LAST_SEEN_KEY, latest); } catch { /* local storage may be disabled */ }
    }
    updateEventsBadge(events);
    panel.setFooter(`${isAdmin ? '<button type="button" class="vh-btn vh-btn--primary" id="vh-manage-events">MANAGE EVENTS</button>' : '<span class="vh-menu-footer-note">LATEST VOIDHOP ANNOUNCEMENTS</span>'}<button type="button" class="vh-btn vh-btn--ghost" id="vh-close-events">CLOSE</button>`);
    panel.overlay.querySelector('#vh-manage-events')?.addEventListener('click', () => showEventAdmin());
    panel.overlay.querySelector('#vh-close-events')?.addEventListener('click', () => panel.close());
    return panel;
}

function localDateTimeValue(value) {
    const date = value ? new Date(value) : new Date();
    if (!Number.isFinite(date.getTime())) return '';
    return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

function eventAdminRow(event) {
    const date = event.published_at ? new Date(event.published_at) : null;
    const dateText = date && Number.isFinite(date.getTime()) ? date.toLocaleDateString() : 'No date';
    return `<div class="vh-event-admin-row">
        <div><strong>${VoidUI.esc(event.title)}</strong><small>${VoidUI.esc(dateText)} - ${event.is_published ? '<span class="is-published">PUBLISHED</span>' : '<span class="is-draft">DRAFT</span>'}${Array.isArray(event.tags) && event.tags.length ? ` - ${event.tags.map(tag => VoidUI.esc(tag)).join(' - ')}` : ''}</small></div>
        <div class="vh-event-admin-actions"><button type="button" class="vh-btn vh-btn--secondary" data-edit-event="${VoidUI.esc(event.event_id)}">EDIT</button>${event.is_published ? `<button type="button" class="vh-btn vh-btn--ghost" data-archive-event="${VoidUI.esc(event.event_id)}">UNPUBLISH</button>` : `<button type="button" class="vh-btn vh-btn--primary" data-publish-event="${VoidUI.esc(event.event_id)}">PUBLISH</button>`}<button type="button" class="vh-btn vh-btn--danger" data-delete-event="${VoidUI.esc(event.event_id)}">DELETE</button></div>
    </div>`;
}

async function showEventAdmin() {
    const panel = VoidUI.openMenuPanel({
        id: 'vh-event-admin-overlay', title: 'EVENTS ADMIN', subtitle: 'CREATE AND PUBLISH PATCH NOTES',
        icon: '⚙', size: 'lg', panelClass: 'vh-menu-panel--event-admin', bodyClass: 'vh-event-admin-body',
        body: VoidUI.empty('Loading editor', 'Checking administrator access…', '⚙'),
        showClose: false, footer: '<span class="vh-menu-footer-note">ADMINISTRATOR ACCESS</span>',
    });
    if (!panel) return null;
    panel.setFooter('<span class="vh-menu-footer-note">ADMINISTRATOR ACCESS</span><button type="button" class="vh-btn vh-btn--ghost" id="vh-event-admin-back">← BACK TO EVENTS</button>');
    panel.overlay.querySelector('#vh-event-admin-back')?.addEventListener('click', () => panel.close());
    const result = await VoidHopDB.adminEvents('list');
    if (!panel.overlay.isConnected) return panel;
    if (!result?.ok) {
        panel.setBody(VoidUI.empty('Admin access unavailable', result?.error || 'Could not load event drafts.', '⚠️'));
        return panel;
    }
    const events = Array.isArray(result.events) ? result.events : [];
    const boardName = safeBoardFilename(result.boardImageAsset || eventBoardImageAsset);
    eventBoardImageAsset = boardName;
    updateBoardArtwork(boardName);
    panel.setBody(`<section class="vh-event-board-settings">
        <div class="vh-event-admin-section-head"><div><h3>EVENTS BOARD ARTWORK</h3><p>Enter a filename from <code>Textures/Menu/updateboards/</code> in your Git asset bundle.</p></div></div>
        <div class="vh-event-board-preview"><img id="vh-event-board-preview-img" src="${VoidUI.esc(boardImageUrl(boardName))}" alt="Current Events board artwork"></div>
        <div class="vh-event-board-controls"><input id="vh-event-board-filename" class="vh-input" type="text" maxlength="100" value="${VoidUI.esc(boardName)}" placeholder="vhub_v1.00.png" aria-label="Board artwork filename"><button type="button" class="vh-btn vh-btn--secondary" id="vh-preview-board">PREVIEW</button><button type="button" class="vh-btn vh-btn--primary" id="vh-save-board">SAVE BOARD IMAGE</button></div>
        <p class="vh-event-admin-hint">Only the filename is needed. The game loads it from your existing Git CDN at the updateboards folder.</p>
    </section>
    <section class="vh-event-admin-list-wrap"><div class="vh-event-admin-section-head"><div><h3>NEWS PAGES</h3><p>Newest published page appears first. Drafts are visible only to administrators.</p></div><button type="button" class="vh-btn vh-btn--primary" id="vh-new-event">+ NEW PAGE</button></div>
    <div class="vh-event-admin-list">${events.length ? events.map(eventAdminRow).join('') : VoidUI.empty('No news pages yet', 'Create your first patch-notes page.', '✦')}</div></section>`);
    panel.body.querySelector('#vh-preview-board')?.addEventListener('click', () => {
        const input = panel.body.querySelector('#vh-event-board-filename');
        const name = input?.value?.trim() || '';
        if (!/^[a-z0-9][a-z0-9._-]{0,99}\.(?:png|jpe?g|webp|gif)$/i.test(name) || name.includes('..')) {
            VoidUI.toast('Invalid image filename', { detail: 'Use a filename such as vhub_v1.00.png.', tone: 'warning' });
            return;
        }
        const img = panel.body.querySelector('#vh-event-board-preview-img');
        if (img) img.src = boardImageUrl(name);
    });
    panel.body.querySelector('#vh-save-board')?.addEventListener('click', async () => {
        const name = panel.body.querySelector('#vh-event-board-filename')?.value?.trim() || '';
        const button = panel.body.querySelector('#vh-save-board');
        if (button) { button.disabled = true; button.textContent = 'SAVING…'; }
        const saved = await VoidHopDB.adminEvents('save_settings', { boardImageAsset: name });
        if (button) { button.disabled = false; button.textContent = 'SAVE BOARD IMAGE'; }
        if (!saved?.ok) { VoidUI.toast('Could not save board image', { detail: saved?.error || 'Please try again.', tone: 'danger' }); return; }
        eventBoardImageAsset = safeBoardFilename(saved.boardImageAsset);
        updateBoardArtwork(eventBoardImageAsset);
        const img = panel.body.querySelector('#vh-event-board-preview-img');
        if (img) img.src = boardImageUrl(eventBoardImageAsset);
        VoidUI.toast('Events board updated', { detail: eventBoardImageAsset, tone: 'success' });
    });
    panel.body.querySelector('#vh-new-event')?.addEventListener('click', () => showEventEditor(null, () => { panel.close(); showEventAdmin(); }));
    panel.body.querySelectorAll('[data-edit-event]').forEach(button => button.addEventListener('click', () => {
        const event = events.find(item => item.event_id === button.dataset.editEvent);
        if (event) showEventEditor(event, () => { panel.close(); showEventAdmin(); });
    }));
    panel.body.querySelectorAll('[data-publish-event]').forEach(button => button.addEventListener('click', async () => {
        if (!confirm('Publish this page? It will become visible to all players.')) return;
        button.disabled = true;
        const published = await VoidHopDB.adminEvents('publish_event', { eventId: button.dataset.publishEvent });
        if (!published?.ok) { button.disabled = false; VoidUI.toast('Could not publish page', { detail: published?.error || 'Please try again.', tone: 'danger' }); return; }
        invalidateEventsCache();
        VoidUI.toast('Page published', { detail: published.event?.title || '', tone: 'success' });
        panel.close(); showEventAdmin();
    }));
    panel.body.querySelectorAll('[data-delete-event]').forEach(button => button.addEventListener('click', async () => {
        if (!confirm('Permanently delete this page? This cannot be undone.')) return;
        button.disabled = true;
        const deleted = await VoidHopDB.adminEvents('delete_event', { eventId: button.dataset.deleteEvent });
        if (!deleted?.ok) { button.disabled = false; VoidUI.toast('Could not delete page', { detail: deleted?.error || 'Please try again.', tone: 'danger' }); return; }
        invalidateEventsCache();
        VoidUI.toast('Page deleted', { tone: 'success' });
        panel.close(); showEventAdmin();
    }));
    panel.body.querySelectorAll('[data-archive-event]').forEach(button => button.addEventListener('click', async () => {
        const eventId = button.dataset.archiveEvent;
        if (!confirm('Unpublish this page? Players will no longer see it, but you can edit and publish it again later.')) return;
        button.disabled = true;
        const archived = await VoidHopDB.adminEvents('archive_event', { eventId });
        if (!archived?.ok) { button.disabled = false; VoidUI.toast('Could not unpublish page', { detail: archived?.error || 'Please try again.', tone: 'danger' }); return; }
        invalidateEventsCache();
        panel.close();
        showEventAdmin();
    }));
    panel.setFooter('<span class="vh-menu-footer-note">ADMINISTRATOR ACCESS - CHANGES ARE SERVER-SAVED</span><button type="button" class="vh-btn vh-btn--ghost" id="vh-event-admin-back">← BACK TO EVENTS</button>');
    panel.overlay.querySelector('#vh-event-admin-back')?.addEventListener('click', () => panel.close());
    return panel;
}

function showEventEditor(event = null, onSaved = null) {
    const isEditing = !!event?.event_id;
    const galleryImages = Array.isArray(event?.gallery_images) ? event.gallery_images.slice(0, 12) : [];
    const initialHtml = event?.content_html || (event?.content ? String(event.content).split('\n').map(line => `<p>${VoidUI.esc(line)}</p>`).join('') : '<p>Write your announcement here.</p><h2>Highlights</h2><ul><li>Add your first update.</li></ul>');
    let detachEditorListKeyHandler = null;
    const panel = VoidUI.openMenuPanel({
        id: 'vh-event-editor-overlay', title: isEditing ? 'EDIT NEWS PAGE' : 'CREATE NEWS PAGE',
        subtitle: 'PATCH NOTES - RICH TEXT EDITOR', icon: '✎', size: 'full',
        panelClass: 'vh-menu-panel--event-editor', bodyClass: 'vh-event-editor-body',
        showClose: false, closeOnBackdrop: false,
        footer: '<span class="vh-menu-footer-note">EDITING NEWS PAGE</span>',
        onClose: () => detachEditorListKeyHandler?.(),
        body: `<div class="vh-event-editor-form">
            <div class="vh-event-editor-meta">
                <label>PAGE TITLE<input id="vh-event-title" class="vh-input" maxlength="120" value="${VoidUI.esc(event?.title || '')}" placeholder="e.g. VoidHop v1.1 Patch Notes"></label>
                <label>PUBLISH DATE<input id="vh-event-date" class="vh-input" type="datetime-local" value="${VoidUI.esc(localDateTimeValue(event?.published_at))}"></label>
                <label>TAGS <span class="vh-event-editor-help">Optional - comma separated</span><input id="vh-event-tags" class="vh-input" maxlength="240" value="${VoidUI.esc((Array.isArray(event?.tags) ? event.tags : []).join(', '))}" placeholder="VoidHop, Patch Notes, Season 2"></label>
            </div>
            <div class="vh-event-format-toolbar" role="toolbar" aria-label="Text formatting">
                <button type="button" data-command="bold" title="Bold"><strong>B</strong></button>
                <button type="button" data-command="underline" title="Underline"><u>U</u></button>
                <button type="button" data-command="italic" title="Italic"><em>I</em></button>
                <button type="button" data-command="strikeThrough" title="Strikethrough"><s>S</s></button>
                <button type="button" data-command="formatBlock" data-value="BLOCKQUOTE" title="Quote">QUOTE</button>
                <button type="button" data-command="insertHorizontalRule" title="Horizontal rule">—</button>
                <button type="button" data-command="formatBlock" data-value="H2" title="Large heading">H2</button>
                <button type="button" data-command="formatBlock" data-value="H3" title="Heading">H3</button>
                <button type="button" data-command="insertUnorderedList" title="Bullet list">• LIST</button>
                <button type="button" data-command="insertOrderedList" title="Numbered list">1. LIST</button>
                <button type="button" id="vh-event-add-link" title="Insert clickable link">LINK</button>
                <button type="button" id="vh-event-add-image-link" title="Insert Show image link">SHOW IMAGE</button>
                <label class="vh-event-size-control">TEXT SIZE<select id="vh-event-text-size"><option value="12px">XS</option><option value="14px">S</option><option value="16px" selected>Normal</option><option value="18px">M</option><option value="20px">L</option><option value="24px">XL</option><option value="28px">2XL</option><option value="32px">3XL</option></select></label>
            </div>
            <div id="vh-event-content-editor" class="vh-event-content-editor" contenteditable="true" spellcheck="true" aria-label="Event page contents">${initialHtml}</div>
            <section class="vh-event-asset-tray"><div class="vh-event-admin-section-head"><div><h3>LINKS &amp; IMAGES IN THIS ARTICLE</h3><p>Preview every image and check every link currently used in this page.</p></div></div><div class="vh-event-assets-grid"><div class="vh-event-assets-column"><h4>IMAGES</h4><div id="vh-event-assets-images" class="vh-event-assets-images"></div></div><div class="vh-event-assets-column"><h4>LINKS</h4><div id="vh-event-assets-links" class="vh-event-assets-links"></div></div></div></section>
            <section class="vh-event-gallery-editor"><div class="vh-event-admin-section-head"><div><h3>IMAGES AT THE BOTTOM OF THIS PAGE</h3><p>Add direct HTTPS image links. They will appear in a gallery below your text.</p></div><button type="button" class="vh-btn vh-btn--secondary" id="vh-add-gallery-image">+ ADD IMAGE LINK</button></div><div id="vh-event-gallery-editor-list" class="vh-event-gallery-editor-list"></div></section>
            <p class="vh-event-editor-help">Links open in a new tab. “Show image” opens a full-screen image viewer with an X to close. Images added above appear at the bottom of the page.</p>
        </div>`,
    });
    if (!panel) return null;
    const editor = panel.body.querySelector('#vh-event-content-editor');
    let savedRange = null;
    const rememberRange = () => {
        const selection = window.getSelection();
        if (selection?.rangeCount && editor.contains(selection.anchorNode)) savedRange = selection.getRangeAt(0).cloneRange();
    };
    editor?.addEventListener('keyup', rememberRange);
    editor?.addEventListener('mouseup', rememberRange);
    editor?.addEventListener('input', rememberRange);
    // Normalize older nested lists into a single predictable list structure.
    // Indentation is represented by data-vh-indent on each LI, so Tab works
    // the same for the first item, middle items, and multi-item selections.
    const applyListDepth = (item, depth) => {
        const safeDepth = Math.max(0, Math.min(6, depth));
        if (safeDepth) {
            item.dataset.vhIndent = String(safeDepth);
            item.style.marginInlineStart = `${safeDepth * 24}px`;
        } else {
            delete item.dataset.vhIndent;
            item.style.removeProperty('margin-inline-start');
        }
    };
    const normalizeLists = root => {
        const rootLists = [...root.querySelectorAll('ul,ol')].filter(list => !list.parentElement?.closest('li'));
        rootLists.forEach(rootList => {
            const flattened = [];
            const collect = (list, depth) => {
                const items = [...list.children].filter(child => child.tagName === 'LI');
                for (const item of items) {
                    const nestedLists = [...item.children].filter(child => child.tagName === 'UL' || child.tagName === 'OL');
                    applyListDepth(item, depth);
                    flattened.push(item);
                    nestedLists.forEach(nested => collect(nested, depth + 1));
                    nestedLists.forEach(nested => nested.remove());
                }
            };
            collect(rootList, 0);
            flattened.forEach(item => rootList.appendChild(item));
        });
    };
    normalizeLists(editor);
    const closestListItem = node => {
        const element = node?.nodeType === Node.ELEMENT_NODE ? node : node?.parentElement;
        const item = element?.closest('li');
        return item && editor.contains(item) ? item : null;
    };
    const getSelectedListItems = range => {
        if (!range) return [];
        if (range.collapsed) {
            const item = closestListItem(range.startContainer);
            return item ? [item] : [];
        }
        return [...editor.querySelectorAll('li')].filter(item => {
            try { return range.intersectsNode(item); } catch { return false; }
        });
    };
    const saveRangeMarkers = range => {
        if (!range || !editor.contains(range.commonAncestorContainer)) return null;
        const end = document.createComment('vh-selection-end');
        const start = document.createComment('vh-selection-start');
        const endRange = range.cloneRange();
        endRange.collapse(false);
        endRange.insertNode(end);
        const startRange = range.cloneRange();
        startRange.collapse(true);
        startRange.insertNode(start);
        return { start, end };
    };
    const restoreRangeMarkers = markers => {
        if (!markers?.start?.parentNode || !markers?.end?.parentNode) return;
        const range = document.createRange();
        range.setStartAfter(markers.start);
        range.setEndBefore(markers.end);
        const selection = window.getSelection();
        selection?.removeAllRanges();
        selection?.addRange(range);
        markers.start.remove();
        markers.end.remove();
    };
    const onEditorListKeyDown = event => {
        if (event.key !== 'Tab' || !editor?.isConnected) return;
        // This handler is attached directly to the contenteditable, not window.
        // Outside list items, normal focus navigation remains untouched.
        const selection = window.getSelection();
        const range = selection?.rangeCount ? selection.getRangeAt(0).cloneRange() : null;
        const items = getSelectedListItems(range);
        if (!items.length) return;
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation();
        const markers = saveRangeMarkers(range);
        // A single consistent visual-depth model avoids the old mixture of
        // nested UL/OL nodes and margin fallbacks that made Tab unpredictable.
        for (const item of items) {
            const depth = Number(item.dataset.vhIndent || 0);
            applyListDepth(item, event.shiftKey ? depth - 1 : depth + 1);
        }
        restoreRangeMarkers(markers);
        rememberRange();
    };
    editor?.addEventListener('keydown', onEditorListKeyDown, true);
    detachEditorListKeyHandler = () => editor?.removeEventListener('keydown', onEditorListKeyDown, true);
    panel.body.querySelectorAll('[data-command]').forEach(button => {
        button.addEventListener('mousedown', e => e.preventDefault());
        button.addEventListener('click', () => {
            editor?.focus();
            const command = button.dataset.command;
            if (command === 'formatBlock') document.execCommand(command, false, button.dataset.value);
            else document.execCommand(command, false, null);
            rememberRange();
        });
    });
    const insertHtml = html => {
        editor?.focus();
        document.execCommand('insertHTML', false, html);
        rememberRange();
    };
    panel.body.querySelector('#vh-event-add-link')?.addEventListener('mousedown', e => e.preventDefault());
    panel.body.querySelector('#vh-event-add-link')?.addEventListener('click', () => {
        const url = prompt('Enter the link URL (https://, http://, or mailto:):', 'https://');
        if (!url) return;
        const label = prompt('What text should be clickable?', 'Read more') || 'Read more';
        insertHtml(`<a href="${VoidUI.esc(url.trim())}">${VoidUI.esc(label)}</a>`);
        renderAssetTray();
    });
    panel.body.querySelector('#vh-event-add-image-link')?.addEventListener('mousedown', e => e.preventDefault());
    panel.body.querySelector('#vh-event-add-image-link')?.addEventListener('click', () => {
        const url = prompt('Enter a direct HTTPS image URL:', 'https://');
        if (!url) return;
        const safe = eventImageUrl(url.trim());
        if (!safe) { VoidUI.toast('Invalid image URL', { detail: 'Use a valid HTTPS image link.', tone: 'warning' }); return; }
        const label = prompt('Text players click to open the image:', 'Show image') || 'Show image';
        insertHtml(`<a href="${VoidUI.esc(safe)}" data-show-image="true">${VoidUI.esc(label)}</a>`);
        if (!galleryImages.includes(safe) && galleryImages.length < 12) { galleryImages.push(safe); renderGallery(); }
        renderAssetTray();
    });
    const renderGallery = () => {
        const host = panel.body.querySelector('#vh-event-gallery-editor-list');
        if (!host) return;
        host.innerHTML = galleryImages.length ? galleryImages.map((url, index) => `<div class="vh-event-gallery-editor-item"><img src="${VoidUI.esc(url)}" alt="Gallery image ${index + 1}"><span>${VoidUI.esc(url)}</span><button type="button" class="vh-btn vh-btn--ghost" data-remove-gallery="${index}">REMOVE</button></div>`).join('') : '<p class="vh-event-editor-help">No bottom images added yet.</p>';
        host.querySelectorAll('[data-remove-gallery]').forEach(button => button.addEventListener('click', () => {
            galleryImages.splice(Number(button.dataset.removeGallery), 1);
            renderGallery();
            renderAssetTray();
        }));
    };
    const renderAssetTray = () => {
        const imagesHost = panel.body.querySelector('#vh-event-assets-images');
        const linksHost = panel.body.querySelector('#vh-event-assets-links');
        if (!imagesHost || !linksHost) return;
        const imageMap = new Map();
        const articleHero = eventImageUrl(event?.image_url);
        if (articleHero) imageMap.set(articleHero, 'Article header image');
        editor?.querySelectorAll('img[src]').forEach(img => {
            const url = eventImageUrl(img.getAttribute('src'));
            if (url) imageMap.set(url, img.getAttribute('alt') || 'Embedded image');
        });
        editor?.querySelectorAll('a[href]').forEach(link => {
            const href = String(link.getAttribute('href') || '').trim();
            const url = eventImageUrl(href);
            const isDirectImage = /\.(?:png|jpe?g|webp|gif)(?:[?#].*)?$/i.test(href);
            if (url && (link.dataset.showImage === 'true' || isDirectImage)) {
                imageMap.set(url, link.textContent.trim() || (link.dataset.showImage === 'true' ? 'Show image' : 'Linked image'));
            }
        });
        galleryImages.forEach(url => { if (eventImageUrl(url)) imageMap.set(url, 'Bottom gallery image'); });
        const images = [...imageMap.entries()];
        imagesHost.innerHTML = images.length ? images.map(([url, label], index) => `<div class="vh-event-asset-image-card"><button type="button" data-preview-asset="${VoidUI.esc(url)}" title="Preview ${VoidUI.esc(label)}"><img src="${VoidUI.esc(url)}" alt="${VoidUI.esc(label)}" loading="lazy" referrerpolicy="no-referrer"></button><span>${VoidUI.esc(label || `Image ${index + 1}`)}</span><small>${VoidUI.esc(url)}</small></div>`).join('') : '<p class="vh-event-editor-help">No images in this article yet.</p>';
        const links = [...(editor?.querySelectorAll('a[href]') || [])].map(link => {
            const href = String(link.getAttribute('href') || '').trim();
            let safe = '';
            try { const parsed = new URL(href, location.href); if (['https:', 'http:', 'mailto:'].includes(parsed.protocol)) safe = parsed.href; } catch { /* invalid link */ }
            return safe ? { href: safe, label: link.textContent.trim() || (link.dataset.showImage === 'true' ? 'Show image' : safe), isImage: link.dataset.showImage === 'true' } : null;
        }).filter(Boolean);
        const uniqueLinks = [...new Map(links.map(link => [link.href, link])).values()];
        linksHost.innerHTML = uniqueLinks.length ? uniqueLinks.map(link => `<a class="vh-event-asset-link" href="${VoidUI.esc(link.href)}" target="_blank" rel="noopener noreferrer"><span>${VoidUI.esc(link.label)}${link.isImage ? ' - IMAGE' : ''}</span><small>${VoidUI.esc(link.href)}</small></a>`).join('') : '<p class="vh-event-editor-help">No clickable links in this article yet.</p>';
        imagesHost.querySelectorAll('[data-preview-asset]').forEach(button => button.addEventListener('click', () => showEventImage(button.dataset.previewAsset, 'Article image preview')));
    };
    renderGallery();
    renderAssetTray();
    editor?.addEventListener('input', renderAssetTray);
    panel.body.querySelector('#vh-add-gallery-image')?.addEventListener('click', () => {
        if (galleryImages.length >= 12) { VoidUI.toast('Image limit reached', { detail: 'A page can have up to 12 gallery images.', tone: 'warning' }); return; }
        const url = prompt('Enter a direct HTTPS image URL:', 'https://');
        if (!url) return;
        const safe = eventImageUrl(url.trim());
        if (!safe) { VoidUI.toast('Invalid image URL', { detail: 'Use a valid HTTPS link to an image.', tone: 'warning' }); return; }
        galleryImages.push(safe);
        renderGallery();
        renderAssetTray();
    });
    const applyTextSize = size => {
        const range = savedRange?.cloneRange();
        if (!range || !editor.contains(range.commonAncestorContainer)) {
            VoidUI.toast('Select some text first', { detail: 'Highlight the text you want to resize.', tone: 'warning' });
            return;
        }
        editor.focus({ preventScroll: true });
        // Use absolute pixel sizes, not em. Nested em wrappers multiply their
        // size; a px value always sets the selected text to the chosen size.
        if (!/^\d{1,2}px$/.test(size)) return;
        if (range.collapsed) {
            const span = document.createElement('span');
            span.style.fontSize = size;
            span.textContent = '\u200B';
            range.insertNode(span);
            const caret = document.createRange();
            caret.setStart(span.firstChild, 1);
            caret.collapse(true);
            const selection = window.getSelection();
            selection?.removeAllRanges();
            selection?.addRange(caret);
            rememberRange();
            return;
        }
        const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT);
        const textNodes = [];
        let node;
        while ((node = walker.nextNode())) {
            if (!node.nodeValue?.length) continue;
            try { if (range.intersectsNode(node)) textNodes.push(node); } catch { /* detached text node */ }
        }
        const wrapped = [];
        // Split each selected text segment independently. This remains valid
        // across paragraphs, nested bold/italic markup, and partial selections.
        for (const textNode of textNodes) {
            const start = range.startContainer === textNode ? range.startOffset : 0;
            const end = range.endContainer === textNode ? range.endOffset : textNode.nodeValue.length;
            if (end <= start) continue;
            let selected = textNode;
            if (end < selected.nodeValue.length) selected.splitText(end);
            if (start > 0) selected = selected.splitText(start);
            const span = document.createElement('span');
            span.style.fontSize = size;
            span.dataset.vhSizeApplied = 'true';
            selected.parentNode.insertBefore(span, selected);
            span.appendChild(selected);
            wrapped.push(span);
        }
        if (!wrapped.length) {
            VoidUI.toast('Select some text first', { detail: 'Highlight the text you want to resize.', tone: 'warning' });
            return;
        }
        // If the selection covered all text in an older size span, remove its
        // old size so the HTML itself stays a single explicit size rather than
        // accumulating nested wrappers after repeated changes. Partial old
        // spans keep their size for the unselected text around the selection.
        const oldSizedAncestors = new Set();
        wrapped.forEach(span => {
            let parent = span.parentElement;
            while (parent && editor.contains(parent)) {
                if (parent.tagName === 'SPAN' && parent !== span && parent.style.fontSize) oldSizedAncestors.add(parent);
                parent = parent.parentElement;
            }
        });
        oldSizedAncestors.forEach(parent => {
            const walker = document.createTreeWalker(parent, NodeFilter.SHOW_TEXT);
            let textNode;
            let hasText = false;
            let allTextResized = true;
            while ((textNode = walker.nextNode())) {
                if (!textNode.nodeValue?.length) continue;
                hasText = true;
                const marker = textNode.parentElement?.closest('[data-vh-size-applied="true"]');
                if (!marker || !parent.contains(marker)) { allTextResized = false; break; }
            }
            if (hasText && allTextResized) {
                parent.style.removeProperty('font-size');
                if (!parent.getAttribute('style')?.trim()) parent.removeAttribute('style');
            }
        });
        wrapped.forEach(span => span.removeAttribute('data-vh-size-applied'));
        const next = document.createRange();
        next.setStartBefore(wrapped[0]);
        next.setEndAfter(wrapped[wrapped.length - 1]);
        const selection = window.getSelection();
        selection?.removeAllRanges();
        selection?.addRange(next);
        savedRange = next.cloneRange();
    };
    panel.body.querySelector('#vh-event-text-size')?.addEventListener('change', e => applyTextSize(e.target.value));
    panel.setFooter('<button type="button" class="vh-btn vh-btn--ghost" id="vh-cancel-event-page">CANCEL</button><span class="vh-menu-footer-note">NEW PAGES SAVE AS DRAFTS - PUBLISH THEM FROM THE ADMIN LIST</span><button type="button" class="vh-btn vh-btn--primary" id="vh-save-event-page">SAVE DRAFT</button>');
    panel.overlay.querySelector('#vh-cancel-event-page')?.addEventListener('click', () => panel.close());
    panel.overlay.querySelector('#vh-save-event-page')?.addEventListener('click', async () => {
        const title = panel.body.querySelector('#vh-event-title')?.value?.trim() || '';
        if (!title) { VoidUI.toast('Add a page title', { tone: 'warning' }); return; }
        const button = panel.overlay.querySelector('#vh-save-event-page');
        if (button) { button.disabled = true; button.textContent = 'SAVING…'; }
        const dateValue = panel.body.querySelector('#vh-event-date')?.value || '';
        const contentHtml = editor?.innerHTML || '';
        // Every Show image link is also included in the bottom-of-page gallery.
        const showImageUrls = [...(editor?.querySelectorAll('a[data-show-image="true"]') || [])]
            .map(link => eventImageUrl(link.getAttribute('href'))).filter(Boolean);
        for (const imageUrl of showImageUrls) {
            if (!galleryImages.includes(imageUrl) && galleryImages.length < 12) galleryImages.push(imageUrl);
        }
        const payload = {
            eventId: event?.event_id || null,
            title,
            tags: (panel.body.querySelector('#vh-event-tags')?.value || '').split(',').map(tag => tag.trim()).filter(Boolean).slice(0, 8),
            contentHtml,
            galleryImages,
            publishedAt: dateValue ? new Date(dateValue).toISOString() : new Date().toISOString(),
            isPublished: false,
        };
        const saved = await VoidHopDB.adminEvents('save_event', payload);
        if (button?.isConnected) { button.disabled = false; button.textContent = 'SAVE DRAFT'; }
        if (!saved?.ok) { VoidUI.toast('Could not save page', { detail: saved?.error || 'Please try again.', tone: 'danger' }); return; }
        invalidateEventsCache();
        VoidUI.toast('Draft saved', { detail: title, tone: 'success' });
        panel.close();
        onSaved?.();
    });
    return panel;
}



function showLegal(kind) {
    const normalized = kind === 'terms' ? 'terms' : 'privacy';
    const title = normalized === 'terms' ? 'TERMS OF SERVICE' : 'PRIVACY POLICY';
    const subtitle = normalized === 'terms' ? 'TERMS & CONDITIONS' : 'PRIVACY & YOUR DATA';
    const markup = normalized === 'terms' ? TERMS : PRIVACY;
    const body = renderDocument(markup);
    const existing = document.getElementById('vh-legal-overlay');
    if (existing) {
        const heading = existing.querySelector('.vh-panel__title');
        const sub = existing.querySelector('.vh-panel__subtitle');
        const content = existing.querySelector('[data-vh-menu-body]');
        if (heading) heading.textContent = title;
        if (sub) sub.textContent = subtitle;
        if (content) content.innerHTML = body;
        existing.setAttribute('aria-label', title);
        return existing;
    }
    const panel = VoidUI.openMenuPanel({
        id: 'vh-legal-overlay',
        title,
        subtitle,
        icon: 'ℹ️',
        size: 'lg',
        panelClass: 'vh-menu-panel--legal',
        bodyClass: 'vh-doc-body',
        body,
        footer: '<span class="vh-menu-footer-note">VOIDHOP INFORMATION</span>',
        closeText: 'CLOSE',
        closePlacement: 'footer',
    });
    return panel?.overlay || null;
}

window.InfoPanel = { showLegal, showInfoPanel, showEvents, showEventAdmin, showEventEditor, refreshEventIndicator, invalidateEventsCache };
