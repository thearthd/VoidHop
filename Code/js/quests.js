// quests.js - Daily Quest System for VoidHop
const QuestSystem = (() => {

    // ─── Quest Templates ───────────────────────────────────────────────────────
    const SCORE_TARGETS  = [2000, 3000, 4000, 5000];
    const POWERUP_TARGETS = [10, 15, 20, 25, 30];
    const COIN_TARGETS    = [50, 75, 100, 125, 150];
    const RESET_INTERVAL_MINUTES = 120; 

function _seededRand(seed) {
    let s = seed >>> 0; // force unsigned from the start
    return function() {
        // Mulberry32 — well-distributed, no signed integer issues
        s += 0x6D2B79F5;
        let t = Math.imul(s ^ (s >>> 15), 1 | s);
        t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
        return ((t ^ (t >>> 14)) >>> 0) / 0x100000000;
    };
}

function _getPeriodSeed() {
        const periodMs = RESET_INTERVAL_MINUTES * 60 * 1000;
        return Math.floor(Date.now() / periodMs);
    }

// Live progress PREVIEW only — used for HUD/in-run display. Does NOT mark
// anything completed and does NOT persist. Real completion happens in
// RunEnd.commitPreview() at death (local, disposable) and for real in
// save-rewards when Save is clicked.
function previewLiveProgress(saveData, runScore, runPowerups, runCoins) {
    const quests = saveData.quests?.list;
    if (!quests) return [];
    return quests.map(q => {
        if (q.completed) return { ...q };
        let liveProgress = q.progress;
        if (q.type === 'score') liveProgress = Math.min(q.target, Math.max(q.progress, runScore));
        else if (q.type === 'powerups') liveProgress = Math.min(q.target, q.progress + runPowerups);
        else if (q.type === 'coins') liveProgress = Math.min(q.target, q.progress + runCoins);
        return { ...q, progress: liveProgress };
    });
}
function generateDailyQuests() {
        const seed = _getPeriodSeed();
        const rand = _seededRand(seed);

        const scoreTarget = SCORE_TARGETS[Math.floor(rand() * SCORE_TARGETS.length)];
        const powerupTarget = POWERUP_TARGETS[Math.floor(rand() * POWERUP_TARGETS.length)];
        const coinTarget = COIN_TARGETS[Math.floor(rand() * COIN_TARGETS.length)];

        return [
            {
                id: 'quest_score',
                type: 'score',
                label: `Reach ${scoreTarget.toLocaleString()} score in any mode`,
                icon: '🎯',
                target: scoreTarget,
                xpReward: 2000,
            },
            {
                id: 'quest_powerups',
                type: 'powerups',
                label: `Collect ${powerupTarget} powerups`,
                icon: '⚡',
                target: powerupTarget,
                xpReward: 2000,
            },
            {
                id: 'quest_coins',
                type: 'coins',
                label: `Collect ${coinTarget} coins`,
                icon: '⬡',
                target: coinTarget,
                xpReward: 2000,
            },
        ];
    }

function getNextResetTimestamp() {
        const periodMs = RESET_INTERVAL_MINUTES * 60 * 1000;
        const periodIndex = Math.floor(Date.now() / periodMs);
        return (periodIndex + 1) * periodMs;
    }

    function getTodayKey() {
        return String(_getPeriodSeed());
    }

// load() generates/regenerates the local quest list. It no longer claims
// XP (that function has been removed) — completion/XP is handled by
// RunEnd.commitPreview() (local preview) and save-rewards (real, on Save).
function load(saveData) {
    const todayKey = getTodayKey();
    if (!saveData.quests || saveData.quests.dayKey !== todayKey) {
        const quests = generateDailyQuests();
        saveData.quests = {
            dayKey: todayKey,
            list: quests.map(q => ({ ...q, progress: 0, completed: false, xpClaimed: false })),
        };
        SaveData.save(saveData);
    } else {
        // Always re-merge icon/label/target from the canonical generated quest defs,
        // in case the stored data is from an older save that didn't persist those fields.
        const freshDefs = generateDailyQuests();
        saveData.quests.list = saveData.quests.list.map(stored => {
            const def = freshDefs.find(d => d.id === stored.id);
            return def ? { ...def, ...stored } : stored;
        });
    }
    return saveData.quests.list;
}
// onRunEnd, onRunQuit, and claimPendingXP have all been REMOVED.
// Quest completion is now decided by RunEnd.commitPreview() (local,
// disposable preview shown right after a run) and, for real, by the
// save-rewards edge function when the player clicks Save. Nothing in this
// file mutates saveData.quests.list's completion state anymore — load()
// only ever creates a fresh list when the day/period rolls over.

    // ─── XP / Level ───────────────────────────────────────────────────────────
    // addXP has been REMOVED — nothing calls it anymore. Local XP/level math
    // for the preview lives in RunEnd.commitPreview(); real XP/level math
    // lives in save-rewards. XP_PER_LEVEL is kept here only for display math
    // (progress bar percentage) elsewhere in this file.
    const XP_PER_LEVEL = 10000;

    function getXPForCurrentLevel(saveData) {
        return XP_PER_LEVEL;
    }

    function getProgress(quest) {
        return Math.min(1, quest.progress / quest.target);
    }

    // ─── Skip XP Helper ───────────────────────────────────────────────────────
    // Call in game.js when a skip occurs; returns XP earned
    const SKIP_XP = [5, 10, 20, 35, 65, 100]; // indices 0-5 = skip through ultra
    function getSkipXP(tier) {
        return SKIP_XP[Math.min(tier - 1, SKIP_XP.length - 1)] || 5;
    }

    // ─── UI Panel ──────────────────────────────────────────────────────────────
    // liveRunData: optional { score, powerups, coins } from current run (not yet saved)
function showPanel(saveData, liveRunData) {
const quests = load(saveData);

        // Merge live run data into display-only progress (never write to saveData here)
        const displayQuests = quests.map(q => {
            if (q.completed || !liveRunData) return q;
            let liveProgress = q.progress;
            if (q.type === 'score') {
                liveProgress = Math.min(q.target, Math.max(q.progress, liveRunData.score || 0));
            } else if (q.type === 'powerups') {
                liveProgress = Math.min(q.target, q.progress + (liveRunData.powerups || 0));
            } else if (q.type === 'coins') {
                liveProgress = Math.min(q.target, q.progress + (liveRunData.coins || 0));
            }
            return { ...q, progress: liveProgress, _isLive: liveProgress > q.progress };
        });


        const level = saveData.level || 1;

function _formatResetStr() {
            const msLeft = getNextResetTimestamp() - Date.now();
            const hLeft = Math.floor(msLeft / 3600000);
            const mLeft = Math.floor((msLeft % 3600000) / 60000);
            const sLeft = Math.floor((msLeft % 60000) / 1000);
            return `RESETS IN ${hLeft}H ${mLeft}M ${sLeft}S`;
        }
        const resetStr = _formatResetStr();

        let _liveInterval = null;
        let _resetTimerInterval = null;
        const questCards = displayQuests.map(q => {
            const target = Math.max(1, Math.min(100000, Number(q.target) || 1));
            const progress = Math.max(0, Math.min(target, Number(q.progress) || 0));
            const percent = Math.min(100, Math.floor((progress / target) * 100));
            const xpReward = Math.max(0, Math.min(100000, Number(q.xpReward) || 0));
            const label = VoidUI.esc(String(q.label || 'Daily quest').slice(0, 120));
            const icon = VoidUI.esc(String(q.icon || '🎯').slice(0, 8));
            const completed = q.completed === true;
            return `<article class="qp-quest${completed ? ' done' : ''}">
                <div class="qp-quest-header">
                    <span class="qp-quest-icon">${icon}</span>
                    <span class="qp-quest-label">${label}</span>
                    <span class="qp-quest-badge${completed ? '' : ' incomplete'}">${completed ? '✓ DONE' : q._isLive ? '▶ ACTIVE' : 'IN PROGRESS'}</span>
                </div>
                <div class="qp-bar-wrap" role="progressbar" aria-label="${label} progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${percent}">
                    <div class="qp-bar-fill" style="width:${percent}%"></div>
                </div>
                <div class="qp-prog-text"><span>${progress.toLocaleString()} / ${target.toLocaleString()}${q._isLive ? ' ▶' : ''}</span><span>${percent}%</span></div>
                <div class="qp-reward">🌟 REWARD: +${xpReward.toLocaleString()} XP${q.xpClaimed ? ' ✓ CLAIMED' : completed ? ' — CLAIMING...' : ''}</div>
            </article>`;
        }).join('');
        const panel = VoidUI.openMenuPanel({
            id: 'quest-panel-overlay',
            title: 'QUESTS',
            subtitle: `COMPLETE FOR XP`,
            icon: '⚡',
            size: 'md',
            panelClass: 'vh-menu-panel--quests',
            headerRight: `<div class="qp-reset" id="qp-reset-timer" aria-live="polite">${VoidUI.esc(resetStr)}</div>`,
            bodyClass: 'qp-menu-body',
            body: `<div class="qp-quest-list">${questCards}</div>`,
            closeText: 'CLOSE',
            closePlacement: 'footer',
            onClose() {
                if (_liveInterval) clearInterval(_liveInterval);
                if (_resetTimerInterval) clearInterval(_resetTimerInterval);
            },
        });
        if (!panel) return;
        const overlay = panel.overlay;
        const closePanel = () => panel.close();

        _resetTimerInterval = setInterval(() => {
            const timer = overlay.querySelector('#qp-reset-timer');
            if (!timer || !overlay.isConnected) { clearInterval(_resetTimerInterval); return; }
            timer.textContent = _formatResetStr();
            if (getTodayKey() !== saveData.quests.dayKey) {
                closePanel();
                showPanel(saveData, liveRunData);
            }
        }, 1000);

        // Poll for live score/powerup/coin updates while panel is open during a run
        if (liveRunData?._getLive) {
            _liveInterval = setInterval(() => {
                if (!overlay.isConnected) { clearInterval(_liveInterval); return; }
                const live = liveRunData._getLive();
                overlay.querySelectorAll('.qp-quest').forEach((card, i) => {
                    const q = quests[i];
                    if (!q || q.completed) return;
                    let liveProgress = q.progress;
                    if (q.type === 'score')    liveProgress = Math.min(q.target, live.score || 0);
                    if (q.type === 'powerups') liveProgress = Math.min(q.target, q.progress + (live.powerups || 0));
                    if (q.type === 'coins')    liveProgress = Math.min(q.target, q.progress + (live.coins || 0));
                    const pct = Math.min(100, (liveProgress / q.target) * 100);
                    card.querySelector('.qp-bar-fill').style.width = pct + '%';
                    card.querySelector('.qp-bar-wrap')?.setAttribute('aria-valuenow', String(Math.floor(pct)));
                    card.querySelector('.qp-prog-text span:first-child').textContent = liveProgress.toLocaleString() + ' / ' + q.target.toLocaleString();
                    card.querySelector('.qp-prog-text span:last-child').textContent = Math.floor(pct) + '%';
                });
            }, 500);
        }
    }

    return {
        load,
        previewLiveProgress,
        getSkipXP,
        getXPForCurrentLevel,
        getProgress,
        showPanel,
        XP_PER_LEVEL,
    };
})();
window.QuestSystem = QuestSystem;