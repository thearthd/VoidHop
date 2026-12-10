// UI - All HTML overlay UI management
class UI {
    constructor() {
        this._panels = {};
        this._hud = null;
        this._boostBar = null;
        this._scoreEl = null;
        this._coinsEl = null;
        this._tilesEl = null;
        this._speedEl = null;
        this._speedPopup = null;
        this._boostCooldownEl = null;
    }

buildHUD(saveData) {
    if (this._hud) this._hud.remove();
    this._saveData = saveData || {};

    const defLayout = SaveData.defaults().hudLayout;
    const savedLayout = SaveData.getActiveHudLayout(this._saveData);
    const layout = {};
    Object.keys(defLayout).forEach(k => {
        layout[k] = Object.assign({}, defLayout[k], savedLayout[k] || {});
    });

    const px = (key) => {
        const pos = layout[key];
        if (!pos || pos.x == null || pos.y == null) {
            console.error(`[HUD] Missing layout position for key: "${key}"`, layout);
            return 'position:absolute;left:0%;top:0%;outline:3px solid red;';
        }
        return `left:${(pos.x * 100).toFixed(2)}%;top:${(pos.y * 100).toFixed(2)}%;`;
    };

    const COIN_ICON = `<img class="hud-coin-icon" src="${VoidUI.esc(ASSET_URLS.tex_coin)}" alt="">`;

    this._hud = document.createElement('div');
    this._hud.id = 'hud';
    this._hud.className = 'vh-game-hud';
    this._hud.innerHTML = `
        <div id="hud-score" style="${px('scoreHud')}">
            <span class="hud-label">SCORE</span>
            <span id="score-val">0</span>
        </div>
        <div id="hud-coins" style="${px('coinHud')}">
            <span class="hud-label">${COIN_ICON} VOID COINS</span>
            <span id="coin-val">0</span>
        </div>
        <div id="hud-speed" style="${px('voidMult')}">
            <div id="speed-display">VOID×<span id="speed-val">1.0</span></div>
        </div>
        <div id="boost-wrap" style="${px('boost')}">
            <div id="boost-label">BOOST</div>
            <div id="boost-bar-bg"><div id="boost-bar"></div></div>
            <div id="boost-cd">READY</div>
        </div>
        <div id="speed-popup" class="speed-popup hidden" style="${px('popup')}">⚡ VOID VELOCITY INCREASED</div>
        <div id="hud-powerup-reel" style="${px('powerupReel')}"></div>
        <div id="hud-powerup-countdown" style="${px('powerupCountdown')}"></div>
    `;
    document.body.appendChild(this._hud);

    this._scoreEl = document.getElementById('score-val');
    this._coinsEl = document.getElementById('coin-val');
    this._speedEl = document.getElementById('speed-val');
    this._boostBar = document.getElementById('boost-bar');
    this._boostCooldownEl = document.getElementById('boost-cd');
    this._boostWrap = document.getElementById('boost-wrap');
    this._speedPopup = document.getElementById('speed-popup');
    this._tilesEl = null;
}

updateHUD(score, coins, tiles, boostCooldown, speed) {
    if (this._scoreEl) this._scoreEl.textContent = score.toLocaleString();
if (this._coinsEl) this._coinsEl.textContent = coins.toFixed(1);
    if (this._tilesEl) this._tilesEl.textContent = tiles;
if (this._speedEl) this._speedEl.textContent = (speed - VOIDHOP.SPEED.BASE + 1).toFixed(1) + 'x';


    const ready = boostCooldown <= 0;
    if (this._boostBar) {
        const pct = Math.max(0, 1 - boostCooldown / VOIDHOP.PLAYER.BOOST_COOLDOWN);
        this._boostBar.style.width = `${(pct * 100).toFixed(2)}%`;
    }
    if (this._boostCooldownEl) {
        this._boostCooldownEl.textContent = ready ? 'READY!' : boostCooldown.toFixed(1) + 's';
    }
    if (this._boostWrap) {
        this._boostWrap.classList.toggle('boost-ready', ready);
    }
}

    showBoostRescueQTE(remaining = 0.5, boostMode = 'button') {
        let panel = document.getElementById('vh-boost-rescue-qte');
        if (!panel) {
            panel = document.createElement('div');
            panel.id = 'vh-boost-rescue-qte';
            panel.className = 'vh-boost-rescue-qte';
            panel.setAttribute('role', 'alert');
            panel.setAttribute('aria-live', 'assertive');
            panel.innerHTML = '<div class="vh-boost-rescue-qte__card"><strong>BOOST TO SURVIVE!</strong><span class="vh-boost-rescue-qte__hint"></span><div class="vh-boost-rescue-qte__track"><i></i></div><b class="vh-boost-rescue-qte__time">500 ms</b></div>';
            document.body.appendChild(panel);
        }
        panel.querySelector('.vh-boost-rescue-qte__hint').textContent = boostMode === 'doubleTap' ? 'DOUBLE TAP · OR PRESS BOOST' : 'PRESS BOOST NOW';
        const pct = Math.max(0, Math.min(1, remaining / 0.5));
        panel.querySelector('.vh-boost-rescue-qte__track i').style.transform = `scaleX(${pct})`;
        panel.querySelector('.vh-boost-rescue-qte__time').textContent = `${Math.ceil(remaining * 1000)} ms`;
        panel.hidden = false;
    }

    hideBoostRescueQTE() {
        document.getElementById('vh-boost-rescue-qte')?.remove();
    }

    showSpeedIncrease() {
        if (!this._speedPopup) return;
        this._speedPopup.classList.remove('hidden');
        this._speedPopup.classList.add('animate');
        setTimeout(() => {
            if (this._speedPopup) {
                this._speedPopup.classList.add('hidden');
                this._speedPopup.classList.remove('animate');
            }
        }, 2500);
    }

removeHUD() {
    this.hideBoostRescueQTE();
    if (this._hud) { this._hud.remove(); this._hud = null; }
    // Null out all refs so stale timeouts don't touch detached nodes
    this._scoreEl = this._coinsEl = this._tilesEl = this._speedEl = null;
    this._boostBar = this._boostCooldownEl = this._boostWrap = null;
    this._speedPopup = null;
}

    // Show a named panel
    show(id) {
        const el = document.getElementById(id);
        if (el) { el.classList.remove('hidden'); el.classList.add('visible'); }
    }

    hide(id) {
        const el = document.getElementById(id);
        if (el) { el.classList.remove('visible'); el.classList.add('hidden'); }
    }

    showLoseScreen(stats) {
        this.hideLoseScreen();

        const mins = Math.floor(stats.time / 60);
        const secs = Math.floor(stats.time % 60);
        const difficulty = String(stats.difficulty || 'medium').toUpperCase();
        const xpMult = stats.difficulty === 'hard' ? 2 : stats.difficulty === 'medium' ? 1.5 : 1;
        const xpFromScore = Math.floor((stats.score / 10) * xpMult);
        const xpFromPowerups = Math.floor((stats.powerupsCollected || 0) * 50 * xpMult);
        const xpFromSkips = Math.floor((stats.skipXp || 0) * xpMult);
        const totalXp = xpFromScore + xpFromPowerups + xpFromSkips;
        const xpSubtotal = Math.floor(stats.score / 10) + (stats.powerupsCollected || 0) * 50 + (stats.skipXp || 0);
        const level = stats.level || 1;
        const xpNow = stats.xpNow || 0;
        const xpNeeded = 10000;
        const xpAfterInLevel = (xpNow + totalXp) % xpNeeded;
        const coinIcon = `<img class="hud-coin-icon hud-coin-icon--summary" src="${VoidUI.esc(ASSET_URLS.tex_coin)}" alt="">`;

        const statusNote = stats.cloudSaveStatus === 'ticket-pending'
            ? 'VERIFYING CLOUD RUN TICKET — keep this page open until the server confirms it. If no ticket is issued, this run will remain local-only.'
            : 'LOCAL RUN ONLY — this run has no server ticket and will not count toward cloud coins, XP, quests, badges or Battle Pass progress.';

        const statRows = [
            VoidUI.row('SCORE', Number(stats.score || 0).toLocaleString(), { tone: 'cyan' }),
            VoidUI.row(`BEST (${difficulty})`, Number(stats.diffHighScore || 0).toLocaleString()),
            VoidUI.row('TILES LANDED', Number(stats.tiles || 0).toLocaleString()),
            VoidUI.row('COINS COLLECTED', `${coinIcon}${Number(stats.coins || 0).toLocaleString()}`, { tone: 'gold' }),
            VoidUI.row('TIME SURVIVED', `${mins}:${String(secs).padStart(2, '0')}`),
            VoidUI.row('RUN SEED', stats.seed == null ? '—' : String(stats.seed)),
        ].join('');

        const xpRows = [
            VoidUI.row('Score (÷10)', `+${xpFromScore.toLocaleString()} XP`),
            xpFromPowerups > 0 ? VoidUI.row('Powerups', `+${xpFromPowerups.toLocaleString()} XP`) : '',
            xpFromSkips > 0 ? VoidUI.row('Skip Bonuses', `+${xpFromSkips.toLocaleString()} XP`) : '',
            xpMult > 1 ? VoidUI.row(`Subtotal ${xpSubtotal.toLocaleString()} XP × ${xpMult}`, stats.difficulty === 'hard' ? 'Hard' : 'Medium') : '',
            VoidUI.row('TOTAL', `+${totalXp.toLocaleString()} XP`, { tone: 'gold' }),
        ].join('');

        const panel = VoidUI.openMenuPanel({
            id: 'lose-screen',
            title: 'VOID CLAIMED YOU',
            subtitle: `${difficulty} RUN SUMMARY`,
            icon: '☄',
            size: 'sm',
            panelClass: 'vh-menu-panel--lose',
            overlayClass: 'vh-menu-overlay--lose',
            bodyClass: 'lose-menu-body',
            body: `
                ${stats.cloudSaveStatus === 'ticket-pending' || stats.cloudSaveStatus === 'local-only' ? `<div class="vh-run-save-note">${VoidUI.esc(statusNote)}</div>` : ''}
                ${stats.score >= stats.highScore && stats.score > 0 ? `<div class="lose-high-score">${VoidUI.pill('★ NEW HIGH SCORE ★', 'gold')}</div>` : ''}
                <section class="lose-stats" aria-label="Run statistics">${statRows}</section>
                <section class="vh-card lose-xp-panel" aria-label="Experience earned this run">
                    <h3 class="lose-xp-title">⭐ XP EARNED THIS RUN</h3>
                    <div class="lose-xp-rows">${xpRows}</div>
                    <div class="lose-xp-bar-label">
                        <span>LVL ${Number(level).toLocaleString()}</span>
                        <span>${xpAfterInLevel.toLocaleString()} / ${xpNeeded.toLocaleString()} XP</span>
                    </div>
                    ${VoidUI.progress(xpAfterInLevel, xpNeeded, { tone: 'purple', label: 'Experience progress' })}
                </section>`,
            footer: `${VoidUI.button('SUBMIT LEADERBOARD', { variant: 'secondary', icon: '🏆', attrs: 'id="lose-lb-btn"' })}
                ${VoidUI.button('RETRY', { variant: 'primary', attrs: 'id="retry-btn"' })}
                ${VoidUI.button('MAIN MENU', { variant: 'secondary', attrs: 'id="lose-menu-btn"' })}`,
            footerClass: 'lose-menu-footer',
            showClose: false,
            closeOnBackdrop: false,
            closeOnEscape: false,
        });
        this._losePanel = panel;
        return panel?.overlay || null;
    }

    hideLoseScreen() {
        const panel = this._losePanel;
        this._losePanel = null;
        if (panel) panel.close();
        else VoidUI.closeExistingPanel('lose-screen');
        document.getElementById('lose-screen')?.remove();
    }

}