// Public leaderboards and private, server-authorized manual run review.
// All admin privileges are verified by leaderboard-admin on every request.
(() => {
    'use strict';

    const CONSENT_VERSION = '2026-11-23-v2';
    const THRESHOLDS = { easy: 30000, medium: 20000, hard: 10000, coinless_easy: 30000 };
    const LABELS = { easy: 'EASY', medium: 'MEDIUM', hard: 'HARD', coinless_easy: 'COINLESS EASY' };
    // Public standings are held in memory for this game launch. Reopening the
    // panel uses the last result; a deliberate refresh is throttled and capped.
    const leaderboardCache = new Map();
    const leaderboardInFlight = new Map();
    const REFRESH_COOLDOWN_MS = 10_000;
    const MAX_MANUAL_REFRESHES_PER_LAUNCH = 20;
    let refreshesThisLaunch = 0;
    let nextManualRefreshAt = 0;

    async function getLeaderboardCached(category, force = false) {
        if (!force && leaderboardCache.has(category)) {
            return { ...leaderboardCache.get(category), cached: true };
        }
        if (leaderboardInFlight.has(category)) return leaderboardInFlight.get(category);
        const request = (async () => {
            const result = await VoidHopDB.getLeaderboard(category);
            if (result?.ok) leaderboardCache.set(category, { ...result, cached: false });
            return result?.ok ? { ...result, cached: false } : result;
        })();
        leaderboardInFlight.set(category, request);
        try { return await request; }
        finally { leaderboardInFlight.delete(category); }
    }
    const POWERUP_LABELS = {
        void_wings: 'Void Wings',
        lunar_drift: 'Lunar Drift',
        coin_heaven: 'Stardust Ascent',
        rift_step: 'Rift Step',
        hyperdrive: 'Hyperdrive',
        big_tiles: 'Giant Tiles',
        coin_frenzy: 'Coin Frenzy',
        score_surge: 'Score Surge',
    };
    const esc = value => VoidUI.esc(value == null ? '' : String(value));
    const fmt = value => Number.isFinite(Number(value)) ? Number(value).toLocaleString() : '—';
    const time = value => {
        const date = value ? new Date(value) : null;
        return date && Number.isFinite(date.getTime()) ? date.toLocaleString() : '—';
    };
    const jsonDetails = (label, value) => `<details class="vh-admin-raw"><summary>${esc(label)}</summary><pre>${esc(JSON.stringify(value ?? null, null, 2))}</pre></details>`;

    function metric(label, value) {
        return `<div class="vh-admin-metric"><span>${esc(label)}</span><strong>${esc(value)}</strong></div>`;
    }

    function renderRunCard(run) {
        const review = run.review || {};
        const evidence = run.evidenceSummary || {};
        const status = review.integrityLevel || 'needs_review';
        const label = status === 'low_concern' ? 'LOW CONCERN' : status === 'high_concern' ? 'HIGH CONCERN' : 'NEEDS REVIEW';
        const evidenceLine = run.evidenceSummary
            ? `${fmt(evidence.inputEventCount)} inputs · ${fmt(evidence.sampleCount)} samples · ${fmt(evidence.actionCount)} actions${evidence.truncated ? ' · TRUNCATED' : ''}`
            : 'No opt-in evidence';
        return `<article class="vh-admin-run-card">
            <div class="vh-admin-run-main">
                <div class="vh-admin-run-player"><strong>${esc(run.username)}</strong><span>${esc(String(run.difficulty || '').toUpperCase())} · ${esc((run.categories || []).join(' / ').toUpperCase())}</span></div>
                <div class="vh-admin-run-score"><strong>${fmt(run.score)}</strong><span>SCORE</span></div>
                <div class="vh-admin-integrity vh-admin-integrity--${esc(status)}"><strong>${fmt(review.integrityScore)}/100</strong><span>SCREENING · ${label}</span></div>
            </div>
            <div class="vh-admin-run-meta"><span>SUBMITTED ${esc(time(run.submittedAt))}</span><span>${esc(run.runId)}</span></div>
            <p class="vh-admin-evidence-meta">${esc(evidenceLine)}</p>
            <button type="button" class="vh-btn vh-btn--secondary vh-btn--sm" data-review-run="${esc(run.runId)}">INSPECT RUN</button>
        </article>`;
    }

    function renderQueue(panel, runs, role) {
        const ownerTools = role === 'owner'
            ? '<button type="button" class="vh-btn vh-btn--ghost vh-btn--sm" data-admin-manage>MANAGE ADMINS</button>' : '';
        panel.setBody(`<div class="vh-admin-toolbar"><div><strong>${runs.length} PENDING RUN${runs.length === 1 ? '' : 'S'}</strong><p>Private evidence is only visible to authorized administrators.</p></div><div><button type="button" class="vh-btn vh-btn--ghost vh-btn--sm" data-admin-refresh>REFRESH</button>${ownerTools}</div></div>
            ${runs.length ? `<div class="vh-admin-run-list">${runs.map(renderRunCard).join('')}</div>` : VoidUI.empty('No pending submissions', 'New qualifying runs will appear here after players submit them.', '🏆')}`);
        panel.body.querySelector('[data-admin-refresh]')?.addEventListener('click', () => loadQueue(panel, role));
        panel.body.querySelector('[data-admin-manage]')?.addEventListener('click', () => loadAdminAccounts(panel));
        panel.body.querySelectorAll('[data-review-run]').forEach(button => button.addEventListener('click', () => {
            loadRunDetail(panel, button.dataset.reviewRun, role);
        }));
    }

    async function loadRunDetail(panel, runId, role) {
        panel.setBody(VoidUI.empty('Loading run evidence', "Fetching this submission's private telemetry and server facts…", '🔎'));
        const result = await VoidHopDB.adminLeaderboard('inspect', { runId });
        if (!panel.overlay.isConnected) return;
        if (!result.ok || !result.run) {
            panel.setBody(VoidUI.empty('Could not inspect run', result.error || 'The run evidence could not be loaded.', '⚠️'));
            return;
        }
        renderRunDetail(panel, result.run, role);
    }

    async function loadQueue(panel, role) {
        panel.setBody(VoidUI.empty('Loading submissions', 'Retrieving private run evidence…', '🔎'));
        const result = await VoidHopDB.adminLeaderboard('queue');
        if (!panel.overlay.isConnected) return;
        if (!result.ok) {
            panel.setBody(VoidUI.empty('Could not load submissions', result.error || 'The review queue is unavailable.', '⚠️'));
            return;
        }
        renderQueue(panel, Array.isArray(result.runs) ? result.runs : [], role);
    }

    function renderRunDetail(panel, run, role) {
        const evidenceRow = run.evidence || null;
        const evidence = evidenceRow?.evidence || null;
        const validated = run.validated || null;
        const facts = validated?.validation_facts || {};
        const review = run.review || {};
        const summary = evidence?.run_summary || {};
        const events = Array.isArray(evidence?.events) ? evidence.events : [];
        const samples = Array.isArray(evidence?.samples) ? evidence.samples : [];
        const actions = Array.isArray(evidence?.actions) ? evidence.actions : [];
        const powerups = Array.isArray(evidence?.powerups) ? evidence.powerups : [];
        const serverPowerupLog = Array.isArray(facts.powerups) ? facts.powerups : null;
        const powerupRecords = serverPowerupLog || powerups;
        const hasPowerupLog = serverPowerupLog !== null || Array.isArray(evidence?.powerups);
        const powerupCounts = powerupRecords.reduce((out, item) => {
            const id = String(item?.id || 'unknown');
            out[id] = (out[id] || 0) + 1;
            return out;
        }, {});
        const namedPowerupRecords = powerupRecords.map(item => ({
            ...item,
            name: POWERUP_LABELS[item?.id] || item?.id || 'Unknown power-up',
        }));
        const powerupCaptureVersion = Number(facts?.submitted?.powerupCaptureVersion || 0);
        const skips = Array.isArray(evidence?.skips) ? evidence.skips : [];
        const inputDowns = events.filter(item => Array.isArray(item) && item[3] === 1).length;
        const inputUps = events.filter(item => Array.isArray(item) && item[3] === 0).length;
        const actionCounts = actions.reduce((out, item) => { out[item.type] = (out[item.type] || 0) + 1; return out; }, {});
        const flags = Array.isArray(review.flags) ? review.flags : [];
        const checks = Array.isArray(review.checks) ? review.checks : [];
        const level = review.integrityLevel || 'needs_review';
        const levelLabel = level === 'low_concern' ? 'LOW CONCERN' : level === 'high_concern' ? 'HIGH CONCERN' : 'NEEDS REVIEW';
        const server = facts.serverDerived || {};
        const buckets = facts.coinBreakdown || {};
        const pending = (run.entries || []).some(entry => entry.status === 'pending');

        panel.setBody(`<div class="vh-admin-detail-head">
            <button type="button" class="vh-btn vh-btn--ghost vh-btn--sm" data-admin-back>← BACK TO QUEUE</button>
            <div><span class="vh-admin-kicker">RUN SUBMISSION · ${esc(run.runId)}</span><h3>${esc(run.username)} · ${fmt(run.score)} POINTS</h3><p>${esc(String(run.difficulty || '').toUpperCase())} · ${esc((run.categories || []).join(' / ').toUpperCase())} · Submitted ${esc(time(run.submittedAt))}</p></div>
        </div>
        <section class="vh-admin-integrity-panel vh-admin-integrity-panel--${esc(level)}">
            <div class="vh-admin-integrity-number"><strong>${fmt(review.integrityScore)}/100</strong><span>SCREENING · ${levelLabel}</span></div>
            <p>${esc(review.disclaimer || 'Heuristic screening indicator; not proof of fair play.')}</p>
        </section>
        <section class="vh-admin-section"><h3>REVIEW FLAGS</h3>
            ${flags.length ? `<div class="vh-admin-flags">${flags.map(flag => `<div class="vh-admin-flag vh-admin-flag--${esc(flag.severity)}"><strong>${esc(flag.code)}</strong><span>${esc(flag.message)}</span><small>Indicator adjustment: −${fmt(flag.penalty)}</small></div>`).join('')}</div>` : '<p class="vh-admin-clean">No automated consistency flags were raised. This does not establish that the run is legitimate.</p>'}
        </section>
        <section class="vh-admin-section"><h3>CHECK RESULTS</h3>
            ${checks.length ? `<div class="vh-admin-checks">${checks.map(item => `<div class="vh-admin-check vh-admin-check--${esc(item.status)}"><strong>${esc(item.name.replaceAll('_', ' '))}</strong><span>${esc(item.detail)}</span><small>${esc(item.status.toUpperCase())}</small></div>`).join('')}</div>` : '<p class="vh-admin-clean">No additional automated checks were available.</p>'}
        </section>
        <section class="vh-admin-section"><h3>SERVER-VALIDATED RUN FACTS</h3>
            <p class="vh-admin-clean">These totals passed the reward service's server-side ticket, timing, rate, score, speed, skip, power-up, and coin checks. The underlying gameplay actions were still reported by the player's client; the server did not independently observe every frame.</p>
            <div class="vh-admin-metrics">
                ${metric('SERVER SCORE', fmt(validated?.score))}${metric('RUN SEED', facts.submitted?.seed == null ? '—' : String(facts.submitted.seed))}${metric('SERVER DURATION', `${fmt(validated?.elapsed)} sec`)}
                ${metric('LANDINGS', fmt(validated?.tiles_landed))}${metric('SERVER COINS', fmt(validated?.coins_collected))}
                ${metric('POWER-UPS RECORDED', hasPowerupLog ? fmt(validated?.powerups_collected) : 'NOT RECORDED')}${metric('BOOSTS', fmt(validated?.boosts_used))}
                ${metric('JUMPS', fmt(validated?.jumps_used))}${metric('REWARD COMMIT', run.processed?.processed_at ? time(run.processed.processed_at) : 'NOT FOUND')}
                ${metric('TICKET ISSUED', time(run.ticket?.started_at))}${metric('TICKET CONSUMED', time(run.ticket?.consumed_at))}
                ${metric('SPEED CADENCE', `${fmt(run.ticket?.speed_milestone_tiles)} tiles`)}${metric('EVIDENCE RECEIVED', time(evidenceRow?.submitted_at))}
            </div>
        </section>
        <section class="vh-admin-section"><h3>SERVER CALCULATIONS</h3>
            <div class="vh-admin-metrics">
                ${metric('TILES PASSED', fmt(server.tilesPassed))}${metric('TOTAL SKIPPED', fmt(server.totalSkipped))}
                ${metric('RECONSTRUCTED / MAX SCORE', fmt(server.maxScoreBeforeSlack))}${metric('SCORE SLACK', fmt(server.scoreSlack))}
                ${metric('SCORE VALIDATION MODE', server.scoreEventValidation?.mode || 'LEGACY')}${metric('SCORE EVENTS', fmt(server.scoreEventValidation?.eventCount ?? facts.scoreEvents?.length ?? 0))}
                ${metric('LEDGER POINTS CAPTURED', server.scoreEventValidation?.awardedPoints != null ? fmt(server.scoreEventValidation.awardedPoints) : 'NOT COMPLETE')}${metric('SCORE EVENT CHECK', server.scoreEventValidation?.valid === true ? 'MATCHED' : server.scoreEventValidation?.captured ? 'MISMATCH' : 'LEGACY')}${metric('SCORE LEDGER TRUNCATED', facts.submitted?.scoreEventCaptureTruncated ? 'YES · LEGACY FALLBACK' : 'NO')}
                ${metric('SPEED MILESTONES', fmt(server.speedMilestonesReached))}${metric('EXPECTED MAX SPEED', fmt(server.maxAllowedSpeed))}
                ${metric('ACCEPTED SPEED + TOLERANCE', fmt(server.maximumAcceptedSpeed))}${metric('TIME-BASED TILE LIMIT', fmt(server.maxTilesForTime))}
                ${metric('MAX POWER-UPS ALLOWED', fmt(server.maxPowerupsForProgress))}${metric('MAX BOOSTS ALLOWED', fmt(server.maxBoostsForTime))}
                ${metric('MAX JUMPS ALLOWED', fmt(server.maxJumpsForLandings))}${metric('MAX SKIPS ALLOWED', fmt(server.maxSkipsForLandings))}
                ${metric('RUN XP GRANTED', fmt(server.runXpGranted))}${metric('XP MULTIPLIER', fmt(server.xpMultiplier))}
                ${metric('XP FROM SCORE', fmt(server.xpFromScoreRaw))}${metric('XP FROM SKIPS', fmt(server.xpFromSkipsRaw))}
                ${metric('XP FROM POWER-UPS', fmt(server.xpFromPowerupsRaw))}${metric('SERVER CHECKS RECORDED', fmt((facts.serverChecks || []).length))}
            </div>
            ${Array.isArray(facts.serverChecks) ? `<div class="vh-admin-action-counts">${facts.serverChecks.map(value => `<span><strong>PASS</strong> ${esc(String(value).replaceAll('_', ' '))}</span>`).join('')}</div>` : ''}
            ${jsonDetails('Full server validation facts', facts)}
        </section>
        <section class="vh-admin-section"><h3>COIN BREAKDOWN</h3>
            <div class="vh-admin-metrics">
                ${metric('TILE COINS', fmt(buckets.coinsFromTiles))}${metric('STARDUST ASCENT COINS', fmt(buckets.coinsFromCoinHeaven))}${metric('SKIP COINS', fmt(buckets.coinsFromSkips))}
                ${metric('MILESTONE COINS', fmt(buckets.coinsFromMilestones))}${metric('HYPERDRIVE COINS', fmt(buckets.coinsFromHyperdrive))}
                ${metric('FRENZY COINS', fmt(buckets.coinsFromFrenzy))}
                ${metric('TOTAL SERVER COINS', fmt(validated?.coins_collected))}
            </div>
        </section>
        <section class="vh-admin-section"><h3>POWER-UP BREAKDOWN</h3>
            <p class="vh-admin-clean">Collection IDs are translated into their player-facing names. Stardust Ascent is stored internally as <code>coin_heaven</code>.</p>
            <div class="vh-admin-metrics">
                ${Object.entries(POWERUP_LABELS).map(([id, label]) => metric(label, hasPowerupLog ? fmt(powerupCounts[id] || 0) : 'NOT RECORDED')).join('')}
            </div>
            ${powerupCaptureVersion >= 1
                ? '<p class="vh-admin-clean">Power-up capture marker v1 is present. The server also compares the independent collection counter against the event log.</p>'
                : '<p class="vh-admin-clean">Legacy capture warning: this run has no v31 capture marker. Earlier builds could increment the gameplay counter while omitting the per-run event log, so a displayed zero must not be treated as proof that no power-up was collected.</p>'}
            ${jsonDetails('Server-validated power-up collection timeline', namedPowerupRecords)}
        </section>
        <section class="vh-admin-section"><h3>GAMEPLAY TELEMETRY</h3>
            <div class="vh-admin-metrics">
                ${metric('INPUT EVENTS', fmt(events.length))}${metric('KEY DOWN / UP', `${inputDowns} / ${inputUps}`)}
                ${metric('TIME SAMPLES', fmt(samples.length))}${metric('ACTION EVENTS', fmt(actions.length))}
                ${metric('POWER-UP RECORDS', hasPowerupLog ? fmt(powerupRecords.length) : 'NOT RECORDED')}${metric('SKIP RECORDS', fmt(skips.length))}
                ${metric('CAPTURE TRUNCATED', evidence?.truncated ? 'YES' : 'NO')}${metric('CONSENT VERSION', evidenceRow?.consent_version || '—')}
            </div>
            ${evidence?.capture_diagnostics ? `<p class="vh-admin-clean">Evidence sanitation: ${evidence.capture_diagnostics.sanitized ? 'some optional records were filtered' : 'no records filtered'}; ${fmt(evidence.capture_diagnostics.droppedInputEvents)} input events, ${fmt(evidence.capture_diagnostics.droppedSamples)} samples, ${fmt(evidence.capture_diagnostics.droppedActions)} actions, ${fmt(evidence.capture_diagnostics.droppedSkips)} skips, and ${fmt(evidence.capture_diagnostics.droppedPowerups)} power-up records dropped.</p>` : ''}
            <div class="vh-admin-action-counts">${Object.entries(actionCounts).map(([name, count]) => `<span>${esc(name.replaceAll('_', ' '))}: <strong>${fmt(count)}</strong></span>`).join('') || '<span>No actions recorded.</span>'}</div>
            ${jsonDetails('Opt-in power-up collection evidence', powerups.map(item => ({ ...item, name: POWERUP_LABELS[item?.id] || item?.id || 'Unknown power-up' })))}
            ${jsonDetails('Detailed skip log', skips)}
            ${jsonDetails('Input key-down / key-up timeline', events)}
            ${jsonDetails('Position and held-control time samples', samples)}
            ${jsonDetails('All gameplay actions (coins, jumps, boosts, pickups, etc.)', actions)}
            ${jsonDetails('Client run-end summary', summary)}
            ${jsonDetails('Run ticket and reward commit', { ticket: run.ticket, processed: run.processed, validatedAt: validated?.validated_at, evidenceConsentedAt: evidenceRow?.consented_at, evidenceExpiresAt: evidenceRow?.expires_at })}
        </section>
        ${pending ? `<section class="vh-admin-section vh-admin-decision"><h3>MODERATOR DECISION</h3>
            <label for="vh-admin-review-note">PRIVATE REVIEW NOTE</label><textarea id="vh-admin-review-note" maxlength="1000" placeholder="Optional reason or notes for the audit log…"></textarea>
            <div class="vh-admin-decision-actions"><button type="button" class="vh-btn vh-btn--danger" data-admin-decision="rejected">REJECT RUN</button><button type="button" class="vh-btn vh-btn--primary" data-admin-decision="approved">APPROVE RUN</button></div>
            <p class="vh-field__hint" id="vh-admin-decision-status">A decision applies to all pending leaderboard categories for this run.</p>
        </section>` : '<p class="vh-admin-clean">This run has already been reviewed.</p>'}`);

        panel.body.querySelector('[data-admin-back]')?.addEventListener('click', () => loadQueue(panel, role));
        panel.body.querySelectorAll('[data-admin-decision]').forEach(button => button.addEventListener('click', async () => {
            const decision = button.dataset.adminDecision;
            const note = panel.body.querySelector('#vh-admin-review-note')?.value || '';
            if (!window.confirm(`${decision === 'approved' ? 'Approve' : 'Reject'} this run for all pending categories?`)) return;
            panel.body.querySelectorAll('[data-admin-decision]').forEach(el => { el.disabled = true; });
            const status = panel.body.querySelector('#vh-admin-decision-status');
            status.textContent = 'Saving moderation decision…';
            const result = await VoidHopDB.adminLeaderboard('review', { runId: run.runId, decision, note });
            if (!result.ok) {
                status.textContent = result.error || 'The decision could not be saved.';
                panel.body.querySelectorAll('[data-admin-decision]').forEach(el => { el.disabled = false; });
                return;
            }
            status.textContent = `Run ${decision}. Returning to the review queue…`;
            if (result.notificationCreated !== true) {
                VoidUI.toast('Decision saved; notification failed', { detail: 'The moderation decision was recorded, but the player inbox notification could not be created. Check the notifications migration and Edge Function logs.', tone: 'warning', icon: '⚠' });
            } else {
                VoidUI.toast('Player notified', { detail: `The ${String(run.difficulty || '').toUpperCase()} run decision was added to the player's in-game inbox.`, tone: 'success', icon: '🔔' });
            }
            await loadQueue(panel, role);
        }));
    }

    async function loadAdminAccounts(panel) {
        panel.setBody(VoidUI.empty('Loading administrators', 'Checking owner-managed accounts…', '🛡️'));
        const result = await VoidHopDB.adminLeaderboard('admins');
        if (!panel.overlay.isConnected) return;
        if (!result.ok) {
            panel.setBody(VoidUI.empty('Could not load administrators', result.error || 'Administrator list unavailable.', '⚠️'));
            return;
        }
        const admins = Array.isArray(result.admins) ? result.admins : [];
        panel.setBody(`<div class="vh-admin-toolbar"><div><strong>ADMINISTRATOR ACCESS</strong><p>Only the owner can grant or revoke administrator access.</p></div><button type="button" class="vh-btn vh-btn--ghost vh-btn--sm" data-admin-queue>← REVIEW QUEUE</button></div>
            <form class="vh-admin-grant-form" id="vh-admin-grant-form"><label for="vh-admin-username">PLAYER USERNAME</label><div><input id="vh-admin-username" name="username" autocomplete="off" minlength="1" maxlength="17" pattern="[A-Za-z0-9_]{1,17}" placeholder="Enter an existing username" required><button class="vh-btn vh-btn--primary" type="submit">GRANT ADMIN</button></div><p class="vh-field__hint" id="vh-admin-grant-status">The account must already exist. Admins cannot grant roles to other players.</p></form>
            <div class="vh-admin-role-list">${admins.map(item => `<div class="vh-admin-role-row"><div><strong>${esc(item.username)}</strong><span>${esc(String(item.role).toUpperCase())} · Added ${esc(time(item.created_at))}${item.created_by ? ` · By ${esc(item.created_by)}` : ''}</span></div>${item.role === 'admin' ? `<button type="button" class="vh-btn vh-btn--danger vh-btn--sm" data-revoke-admin="${esc(item.username)}">REVOKE</button>` : '<span class="vh-pill vh-pill--gold">OWNER</span>'}</div>`).join('')}</div>`);
        panel.body.querySelector('[data-admin-queue]')?.addEventListener('click', () => loadQueue(panel, 'owner'));
        panel.body.querySelector('#vh-admin-grant-form')?.addEventListener('submit', async event => {
            event.preventDefault();
            const input = panel.body.querySelector('#vh-admin-username');
            const button = event.currentTarget.querySelector('button[type="submit"]');
            const status = panel.body.querySelector('#vh-admin-grant-status');
            button.disabled = true;
            status.textContent = 'Granting administrator access…';
            const response = await VoidHopDB.adminLeaderboard('grant_admin', { username: input.value.trim() });
            if (!response.ok) {
                status.textContent = response.error || 'Could not grant access.';
                button.disabled = false;
                return;
            }
            await loadAdminAccounts(panel);
        });
        panel.body.querySelectorAll('[data-revoke-admin]').forEach(button => button.addEventListener('click', async () => {
            const username = button.dataset.revokeAdmin;
            if (!window.confirm(`Revoke administrator access from ${username}?`)) return;
            button.disabled = true;
            const response = await VoidHopDB.adminLeaderboard('revoke_admin', { username });
            if (!response.ok) {
                VoidUI.toast('Could not revoke admin', { detail: response.error, tone: 'danger' });
                button.disabled = false;
                return;
            }
            await loadAdminAccounts(panel);
        }));
    }

    async function showAdminPanel(role) {
        const panel = VoidUI.openMenuPanel({
            id: 'vh-lb-admin-overlay', title: 'LEADERBOARD ADMIN', subtitle: `${String(role).toUpperCase()} ACCESS · PRIVATE REVIEW QUEUE`,
            icon: '🛡️', size: 'full', panelClass: 'vh-menu-panel--leaderboards vh-menu-panel--admin',
            bodyClass: 'vh-admin-body', body: VoidUI.empty('Loading submissions', 'Retrieving private run evidence…', '🔎'),
            closeText: 'CLOSE', closePlacement: 'footer',
        });
        if (!panel) return;
        await loadQueue(panel, role);
    }

    async function showBoard(initial = 'easy') {
        if (!Object.prototype.hasOwnProperty.call(LABELS, initial)) initial = 'easy';
        const categories = Object.entries(LABELS).map(([key, label]) => ({ key, label, active: key === initial }));
        const panel = VoidUI.openMenuPanel({
            id: 'vh-lb-overlay', title: 'LEADERBOARDS', subtitle: 'GLOBAL RANKINGS · APPROVED SCORES ONLY',
            icon: '🏆', size: 'lg', panelClass: 'vh-menu-panel--leaderboards',
            tabs: categories, tabsClass: 'vh-tabs vh-leaderboard-tabs', tabClass: 'vh-tab',
            tabActiveClass: 'is-active', tabDataAttribute: 'data-category', tabsLabel: 'Leaderboard category',
            bodyId: 'vh-lb-content', bodyClass: 'vh-leaderboard-body',
            body: VoidUI.empty('Loading leaderboard', 'Fetching approved scores…', '🏆'),
            closeText: 'CLOSE', closePlacement: 'footer',
        });
        if (!panel) return;
        const content = panel.body;
        let activeCategory = initial;
        let refreshTimer = null;
        let loadToken = 0;

        const refreshState = () => {
            const button = content.querySelector('[data-lb-refresh]');
            const info = content.querySelector('[data-lb-cache-info]');
            if (info) info.textContent = `CACHED UNTIL RELOAD · ${Math.max(0, MAX_MANUAL_REFRESHES_PER_LAUNCH - refreshesThisLaunch)} MANUAL REFRESHES LEFT`;
            if (!button) return;
            const remainingMs = Math.max(0, nextManualRefreshAt - Date.now());
            const exhausted = refreshesThisLaunch >= MAX_MANUAL_REFRESHES_PER_LAUNCH;
            button.disabled = remainingMs > 0 || exhausted;
            button.textContent = exhausted ? 'REFRESH LIMIT REACHED' : remainingMs > 0
                ? `REFRESH · ${Math.ceil(remainingMs / 1000)}s` : '↻ REFRESH STATS';
            button.title = exhausted
                ? 'The manual refresh limit resets when the game is relaunched.'
                : remainingMs > 0 ? 'You can refresh again when the 10-second cooldown ends.' : 'Fetch the latest approved scores.';
        };

        const render = (category, result, extraMessage = '') => {
            const cached = result?.cached === true;
            const entries = Array.isArray(result?.entries) ? result.entries : [];
            const resultMarkup = !result?.ok
                ? (entries.length ? '' : VoidUI.empty('Leaderboard unavailable', result.error || 'The leaderboard could not be loaded. Please try again.', '⚠️'))
                : !entries.length
                    ? VoidUI.empty(`No approved ${LABELS[category]} scores yet`, 'Qualifying submissions appear here after manual review.', '🏆')
                    : `<div class="vh-menu-list-heading">TOP ${Math.min(entries.length, 100)} · ${LABELS[category]}</div>
                        <div class="vh-leaderboard-list" role="list">${entries.slice(0, 100).map((entry, index) => {
                            const submitted = entry.submitted_at ? new Date(entry.submitted_at) : null;
                            const date = submitted && Number.isFinite(submitted.getTime())
                                ? submitted.toLocaleDateString(undefined, { timeZone: 'UTC', year: 'numeric', month: 'short', day: 'numeric' }) : '—';
                            return `<div class="vh-row vh-leaderboard-row" role="listitem">
                                <span class="vh-pill ${index === 0 ? 'vh-pill--gold' : 'vh-pill--muted'}">#${index + 1}</span>
                                <span class="vh-row__label vh-leaderboard-name">${esc(entry.username)}</span>
                                <strong class="vh-row__value vh-row__value--gold">${fmt(entry.score)}</strong>
                                <span class="vh-menu-date">${esc(date)}<br><small>SEED ${esc(entry.seed == null ? '—' : String(entry.seed))}</small></span>
                            </div>`;
                        }).join('')}</div>`;
            content.innerHTML = `<div class="vh-leaderboard-toolbar">
                    <span data-lb-cache-info></span>
                    <button type="button" class="vh-btn vh-btn--secondary vh-btn--sm" data-lb-refresh>↻ REFRESH STATS</button>
                </div>
                ${extraMessage ? `<p class="vh-leaderboard-refresh-note">${esc(extraMessage)}</p>` : ''}
                ${resultMarkup}`;
            refreshState();
            content.querySelector('[data-lb-refresh]')?.addEventListener('click', async () => {
                const now = Date.now();
                if (refreshesThisLaunch >= MAX_MANUAL_REFRESHES_PER_LAUNCH) {
                    VoidUI.toast('Refresh limit reached', { detail: 'The limit resets when you relaunch VoidHop.', tone: 'warning' });
                    return;
                }
                if (now < nextManualRefreshAt) return;
                refreshesThisLaunch += 1;
                nextManualRefreshAt = now + REFRESH_COOLDOWN_MS;
                refreshState();
                const old = leaderboardCache.get(category) || null;
                const button = content.querySelector('[data-lb-refresh]');
                if (button) { button.disabled = true; button.textContent = 'REFRESHING…'; }
                const latest = await getLeaderboardCached(category, true);
                if (!panel.overlay.isConnected || activeCategory !== category) return;
                if (latest?.ok) render(category, latest, 'Standings updated from the server.');
                else if (old?.entries) render(category, { ...old, ok: true, cached: true }, `Refresh failed; showing your previous cached standings. ${latest?.error || ''}`.trim());
                else render(category, latest || { ok: false, error: 'The leaderboard could not be refreshed.' });
            });
            refreshState();
        };

        const load = async (category) => {
            if (!Object.prototype.hasOwnProperty.call(LABELS, category)) return;
            activeCategory = category;
            const token = ++loadToken;
            panel.overlay.querySelectorAll('[data-category]').forEach(button => {
                const active = button.dataset.category === category;
                button.classList.toggle('is-active', active);
                button.setAttribute('aria-selected', String(active));
            });
            const cached = leaderboardCache.get(category);
            if (cached) render(category, { ...cached, ok: true, cached: true });
            else content.innerHTML = `<div class="vh-leaderboard-toolbar"><span data-lb-cache-info>LOADING APPROVED SCORES…</span></div>${VoidUI.empty(`Loading ${LABELS[category]}`, 'Fetching approved scores…', '🏆')}`;
            const result = await getLeaderboardCached(category, false);
            if (!panel.overlay.isConnected || token !== loadToken) return;
            if (result?.ok) render(category, result);
            else if (cached) render(category, { ...cached, ok: true, cached: true }, `Could not update this category; showing cached standings. ${result?.error || ''}`.trim());
            else render(category, result || { ok: false, error: 'The leaderboard could not be loaded.' });
        };

        panel.tabs?.addEventListener('click', event => {
            const tab = event.target.closest('[data-category]');
            if (tab) load(tab.dataset.category);
        });
        // The cooldown label visibly counts down; stop the timer when the panel closes.
        refreshTimer = setInterval(() => {
            if (!panel.overlay.isConnected) { clearInterval(refreshTimer); return; }
            refreshState();
        }, 1000);
        // This button is added only after the authenticated server reports a role.
        // The Edge Function still checks the role on every private request.
        VoidHopDB.adminLeaderboard('whoami').then(result => {
            if (!panel.overlay.isConnected || !result.ok || !['owner', 'admin'].includes(result.role)) return;
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'vh-btn vh-btn--secondary vh-btn--sm vh-admin-open-button';
            button.textContent = '🛡 ADMIN';
            button.addEventListener('click', () => showAdminPanel(result.role));
            panel.head.querySelector('.vh-menu-header-right')?.appendChild(button) || panel.head.appendChild(button);
        }).catch(() => {});
        await load(initial);
    }

    function showRunEnd(run, evidence) {
        const difficulty = String(run?.difficulty || '').toLowerCase();
        const coins = Number(run?.coinsCollected ?? run?.totalCoins ?? 0);
        const category = difficulty === 'easy' && coins === 0 ? 'coinless_easy' : difficulty;
        const threshold = THRESHOLDS[category] || Infinity;
        const eligible = Number(run?.score) > threshold;
        const ticketed = !!(run?.runId && run?.runTicketId === run.runId && !String(run.runId).startsWith('pending-'));
        const signedIn = !!window.Auth?.isLoggedIn?.();
        const canSubmit = eligible && ticketed && signedIn && !!evidence;
        const reason = !eligible
            ? `This score must be above ${threshold.toLocaleString()} to qualify for ${VoidUI.esc(LABELS[category] || 'this leaderboard')}.`
            : !signedIn ? 'Sign in to submit leaderboard scores.'
            : !ticketed ? 'This run did not receive a secure online run ticket, so it cannot be submitted.'
            : !evidence ? 'Run review data is unavailable for this session.'
            : 'Your run qualifies. You can choose to submit its gameplay evidence for manual review.';
        const consent = canSubmit ? `<label class="vh-review-consent"><input id="vh-lb-consent" type="checkbox"><span>I agree to the <a href="#" id="vh-lb-terms">Terms of Service</a> and confirm I have read the <a href="#" id="vh-lb-privacy">Privacy Policy</a>. I consent to sending configured gameplay keyboard inputs (key down/up and held-key snapshots), movement samples, tile landings, lane changes, coin pickups and coin sources, skips, and each power-up collected, activated, consumed, or ended, plus gameplay action state snapshots, for leaderboard manual review. No passwords, account-form typing, chat, mouse/touch/gamepad input, or text entered outside gameplay is recorded.</span></label>` : '';
        const panel = VoidUI.openMenuPanel({
            id: 'vh-lb-submit-overlay', title: canSubmit ? 'SUBMIT SCORE' : 'RUN SUMMARY',
            subtitle: 'RUN COMPLETE', icon: canSubmit ? '🏆' : '📊', size: 'md', bodyClass: 'vh-run-submit-body',
            body: `<div class="vh-row"><span class="vh-row__label">SCORE</span><strong class="vh-row__value vh-row__value--gold">${fmt(run?.score)}</strong></div>
                <div class="vh-row"><span class="vh-row__label">RUN SEED</span><strong class="vh-row__value">${esc(run?.seed == null ? '—' : String(run.seed))}</strong></div>
                <div class="vh-row"><span class="vh-row__label">DIFFICULTY</span><strong class="vh-row__value">${esc(difficulty.toUpperCase())}</strong></div>
                <div class="vh-row"><span class="vh-row__label">DURATION</span><strong class="vh-row__value">${Math.round(Number(run?.elapsed) || 0)} SECONDS</strong></div>
                <div class="vh-run-submit-reason">${esc(reason)}</div>${consent}
                <p class="vh-field__hint" id="vh-lb-submit-status">${canSubmit ? 'Evidence remains in this browser until you press Submit.' : 'You can still view the leaderboards from the main menu.'}</p>`,
            footer: `<button type="button" class="vh-btn vh-btn--secondary" data-view-boards>LEADERBOARDS</button>
                ${canSubmit ? '<button type="button" class="vh-btn vh-btn--primary" id="vh-lb-submit" disabled>SUBMIT FOR REVIEW</button>' : ''}`,
            closeText: 'CLOSE', closePlacement: 'footer',
        });
        if (!panel) return;
        const root = panel.overlay;
        root.querySelector('#vh-lb-terms')?.addEventListener('click', event => { event.preventDefault(); window.InfoPanel?.showLegal('terms'); });
        root.querySelector('#vh-lb-privacy')?.addEventListener('click', event => { event.preventDefault(); window.InfoPanel?.showLegal('privacy'); });
        root.querySelector('[data-view-boards]')?.addEventListener('click', () => {
            panel.close();
            showBoard(category === 'coinless_easy' ? 'coinless_easy' : (LABELS[difficulty] ? difficulty : 'easy'));
        });
        const checkbox = root.querySelector('#vh-lb-consent');
        const submit = root.querySelector('#vh-lb-submit');
        if (checkbox && submit) checkbox.addEventListener('change', () => { submit.disabled = !checkbox.checked; });
        submit?.addEventListener('click', async () => {
            if (!checkbox?.checked) return;
            VoidUI.setLoading(submit, true, { busyLabel: 'SUBMITTING…' });
            const status = root.querySelector('#vh-lb-submit-status');
            status.textContent = 'Validating the run ticket and uploading evidence…';
            try {
                const sync = window.__VOIDHOP_SYNC_PENDING_RUNS__;
                if (typeof sync === 'function') {
                    const syncResult = await sync();
                    if (!syncResult?.ok) {
                        status.textContent = syncResult?.error
                            ? `Run reward validation has not succeeded yet: ${syncResult.error} Your run remains queued; retry after the reward sync is fixed.`
                            : 'Run reward validation has not completed yet. Your run remains queued; retry shortly.';
                        submit.disabled = false;
                        submit.textContent = 'RETRY SUBMISSION';
                        submit.classList.remove('is-loading');
                        return;
                    }
                }
                const response = await VoidHopDB.submitLeaderboard(run, evidence, {
                    version: CONSENT_VERSION, accepted: true, consentedAt: new Date().toISOString(),
                });
                if (!response.ok) {
                    status.textContent = response.error || 'Submission failed. Your evidence has not been accepted.';
                    submit.disabled = false;
                    submit.textContent = 'RETRY SUBMISSION';
                    submit.classList.remove('is-loading');
                    return;
                }
                status.textContent = 'Score submitted and is PENDING MANUAL REVIEW. It will appear publicly only after approval.';
                submit.remove();
            } catch (error) {
                status.textContent = 'Submission failed. Check your connection and try again.';
                submit.disabled = false;
                submit.textContent = 'RETRY SUBMISSION';
                submit.classList.remove('is-loading');
            }
        });
    }

    window.LeaderboardUI = { showBoard, showRunEnd, thresholds: THRESHOLDS, consentVersion: CONSENT_VERSION };
})();
