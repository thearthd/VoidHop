// achievements.js - VoidHop Achievement Badge System
window.AchievementSystem = (() => {


// ─── Rarity ────────────────────────────────────────────────────────────────
    const RARITY = VOIDHOP.RARITY;

    // ─── Badge Definitions ─────────────────────────────────────────────────────
    const BADGES = [
        // ── EASY SCORE ──
        { id: 'easy_1k',     label: '1,000 in Easy',       desc: 'Reach a score of 1,000 in Easy mode.',    icon: null, rarity: 'common',    type: 'score_easy',  threshold: 1000  },
        { id: 'easy_10k',    label: '10,000 in Easy',      desc: 'Reach a score of 10,000 in Easy mode.',   icon: null, rarity: 'uncommon',  type: 'score_easy',  threshold: 10000 },
        { id: 'easy_20k',    label: '20,000 in Easy',      desc: 'Reach a score of 20,000 in Easy mode.',   icon: null, rarity: 'uncommon',  type: 'score_easy',  threshold: 20000 },
        { id: 'easy_30k',    label: '30,000 in Easy',      desc: 'Reach a score of 30,000 in Easy mode.',   icon: null, rarity: 'rare',      type: 'score_easy',  threshold: 30000 },
        { id: 'easy_40k',    label: '40,000 in Easy',      desc: 'Reach a score of 40,000 in Easy mode.',   icon: null, rarity: 'rare',      type: 'score_easy',  threshold: 40000 },
        { id: 'easy_50k',    label: '50,000 in Easy',      desc: 'Reach a score of 50,000 in Easy mode.',   icon: null, rarity: 'epic',      type: 'score_easy',  threshold: 50000 },
        { id: 'easy_100k',   label: '100,000 in Easy',     desc: 'Reach a score of 100,000 in Easy mode.',  icon: null, rarity: 'legendary', type: 'score_easy',  threshold: 100000 },
        // ── MEDIUM SCORE ──
        { id: 'med_1k',      label: '1,000 in Medium',     desc: 'Reach a score of 1,000 in Medium mode.',  icon: null, rarity: 'common',    type: 'score_medium', threshold: 1000  },
        { id: 'med_10k',     label: '10,000 in Medium',    desc: 'Reach a score of 10,000 in Medium mode.', icon: null, rarity: 'uncommon',  type: 'score_medium', threshold: 10000 },
        { id: 'med_20k',     label: '20,000 in Medium',    desc: 'Reach a score of 20,000 in Medium mode.', icon: null, rarity: 'uncommon',  type: 'score_medium', threshold: 20000 },
        { id: 'med_30k',     label: '30,000 in Medium',    desc: 'Reach a score of 30,000 in Medium mode.', icon: null, rarity: 'rare',      type: 'score_medium', threshold: 30000 },
        { id: 'med_40k',     label: '40,000 in Medium',    desc: 'Reach a score of 40,000 in Medium mode.', icon: null, rarity: 'rare',      type: 'score_medium', threshold: 40000 },
        { id: 'med_50k',     label: '50,000 in Medium',    desc: 'Reach a score of 50,000 in Medium mode.', icon: null, rarity: 'epic',      type: 'score_medium', threshold: 50000 },
        { id: 'med_100k',    label: '100,000 in Medium',   desc: 'Reach a score of 100,000 in Medium.',     icon: null, rarity: 'legendary', type: 'score_medium', threshold: 100000 },
        // ── HARD SCORE ──
        { id: 'hard_1k',     label: '1,000 in Hard',       desc: 'Reach a score of 1,000 in Hard mode.',    icon: null, rarity: 'uncommon',  type: 'score_hard',  threshold: 1000  },
        { id: 'hard_10k',    label: '10,000 in Hard',      desc: 'Reach a score of 10,000 in Hard mode.',   icon: null, rarity: 'rare',      type: 'score_hard',  threshold: 10000 },
        { id: 'hard_20k',    label: '20,000 in Hard',      desc: 'Reach a score of 20,000 in Hard mode.',   icon: null, rarity: 'rare',      type: 'score_hard',  threshold: 20000 },
        { id: 'hard_30k',    label: '30,000 in Hard',      desc: 'Reach a score of 30,000 in Hard mode.',   icon: null, rarity: 'epic',      type: 'score_hard',  threshold: 30000 },
        { id: 'hard_40k',    label: '40,000 in Hard',      desc: 'Reach a score of 40,000 in Hard mode.',   icon: null, rarity: 'epic',      type: 'score_hard',  threshold: 40000 },
        { id: 'hard_50k',    label: '50,000 in Hard',      desc: 'Reach a score of 50,000 in Hard mode.',   icon: null, rarity: 'legendary', type: 'score_hard',  threshold: 50000 },
        { id: 'hard_100k',   label: '100,000 in Hard',     desc: 'Reach a score of 100,000 in Hard mode.',  icon: null, rarity: 'void',      type: 'score_hard',  threshold: 100000 },
        // ── POWERUPS COLLECTED ──
        { id: 'pu_100',      label: '100 Powerups',        desc: 'Collect 100 total powerups ever.',         icon: null, rarity: 'common',    type: 'total_powerups', threshold: 100    },
        { id: 'pu_1k',       label: '1,000 Powerups',      desc: 'Collect 1,000 total powerups ever.',       icon: null, rarity: 'uncommon',  type: 'total_powerups', threshold: 1000   },
        { id: 'pu_10k',      label: '10,000 Powerups',     desc: 'Collect 10,000 total powerups ever.',      icon: null, rarity: 'rare',      type: 'total_powerups', threshold: 10000  },
        { id: 'pu_100k',     label: '100,000 Powerups',    desc: 'Collect 100,000 total powerups ever.',     icon: null, rarity: 'legendary', type: 'total_powerups', threshold: 100000 },
        // ── COINS COLLECTED ──
        { id: 'coin_100',    label: '100 Coins',           desc: 'Collect 100 total coins ever.',            icon: null, rarity: 'common',    type: 'total_coins', threshold: 100    },
        { id: 'coin_1k',     label: '1,000 Coins',         desc: 'Collect 1,000 total coins ever.',          icon: null, rarity: 'uncommon',  type: 'total_coins', threshold: 1000   },
        { id: 'coin_10k',    label: '10,000 Coins',        desc: 'Collect 10,000 total coins ever.',         icon: null, rarity: 'rare',      type: 'total_coins', threshold: 10000  },
        { id: 'coin_100k',   label: '100,000 Coins',       desc: 'Collect 100,000 total coins ever.',        icon: null, rarity: 'legendary', type: 'total_coins', threshold: 100000 },
        // ── BOOST USED ──
        { id: 'boost_100',   label: 'Boost ×100',          desc: 'Use Boost 100 times.',                     icon: null, rarity: 'common',    type: 'total_boosts', threshold: 100    },
        { id: 'boost_1k',    label: 'Boost ×1,000',        desc: 'Use Boost 1,000 times.',                   icon: null, rarity: 'uncommon',  type: 'total_boosts', threshold: 1000   },
        { id: 'boost_10k',   label: 'Boost ×10,000',       desc: 'Use Boost 10,000 times.',                  icon: null, rarity: 'rare',      type: 'total_boosts', threshold: 10000  },
        { id: 'boost_100k',  label: 'Boost ×100,000',      desc: 'Use Boost 100,000 times.',                 icon: null, rarity: 'legendary', type: 'total_boosts', threshold: 100000 },
        // ── JUMP USED ──
        { id: 'jump_1k',     label: 'Jump ×1,000',         desc: 'Jump 1,000 times.',                        icon: null, rarity: 'common',    type: 'total_jumps', threshold: 1000    },
        { id: 'jump_10k',    label: 'Jump ×10,000',        desc: 'Jump 10,000 times.',                       icon: null, rarity: 'uncommon',  type: 'total_jumps', threshold: 10000   },
        { id: 'jump_100k',   label: 'Jump ×100,000',       desc: 'Jump 100,000 times.',                      icon: null, rarity: 'rare',      type: 'total_jumps', threshold: 100000  },
        { id: 'jump_1m',     label: 'Jump ×1,000,000',     desc: 'Jump 1,000,000 times.',                    icon: null, rarity: 'void',      type: 'total_jumps', threshold: 1000000 },
        // ── TILES JUMPED ON ──
        { id: 'tiles_1k',    label: '1,000 Tiles',         desc: 'Land on 1,000 total tiles.',               icon: null, rarity: 'common',    type: 'total_tiles', threshold: 1000    },
        { id: 'tiles_10k',   label: '10,000 Tiles',        desc: 'Land on 10,000 total tiles.',              icon: null, rarity: 'uncommon',  type: 'total_tiles', threshold: 10000   },
        { id: 'tiles_100k',  label: '100,000 Tiles',       desc: 'Land on 100,000 total tiles.',             icon: null, rarity: 'rare',      type: 'total_tiles', threshold: 100000  },
        { id: 'tiles_1m',    label: '1,000,000 Tiles',     desc: 'Land on 1,000,000 total tiles.',           icon: null, rarity: 'void',      type: 'total_tiles', threshold: 1000000 },
        // ── SPECIAL ──
        { id: 'hyper_vv50',  label: 'Hyperdrive at VV50',  desc: 'Survive Hyperdrive at 50+ Void Velocity.', icon: null, rarity: 'epic',      type: 'special',   specialId: 'hyper_vv50'  },
        { id: 'hyper_vv100', label: 'Hyperdrive at VV100', desc: 'Survive Hyperdrive at 100 Void Velocity.', icon: null, rarity: 'void',      type: 'special',   specialId: 'hyper_vv100' },
        { id: 'lunar_vv50',  label: 'Lunar Drift at VV50', desc: 'Survive Lunar Drift at 50+ Void Velocity.', icon: null, rarity: 'epic',     type: 'special',   specialId: 'lunar_vv50'  },
        { id: 'lunar_vv100', label: 'Lunar Drift at VV100', desc: 'Survive Lunar Drift at 100 Void Velocity.', icon: null, rarity: 'void',    type: 'special',   specialId: 'lunar_vv100' },
        // ── BATTLE PASS ──
        { id: 'battle_veteran_badge', label: 'Battle Veteran', desc: 'Reached Tier 25 in the Void Pass.', icon: null, rarity: 'epic', type: 'battlepass', threshold: 25 },
        { id: 'saturn_orbit_badge', label: 'Saturn’s Orbit', desc: 'Reached the final Void Pass tier.', icon: null, rarity: 'void', type: 'battlepass', threshold: 50 },

// ── EASY COINLESS SCORE ──
{ id: 'easy_coinless_5k',   label: '5,000 Coinless (Easy)',   desc: 'Reach 5,000 score in Easy without collecting any coins.',   icon: null, rarity: 'uncommon',  type: 'score_easy_coinless',  threshold: 5000   },
{ id: 'easy_coinless_10k',  label: '10,000 Coinless (Easy)',  desc: 'Reach 10,000 score in Easy without collecting any coins.',  icon: null, rarity: 'rare',      type: 'score_easy_coinless',  threshold: 10000  },
{ id: 'easy_coinless_20k',  label: '20,000 Coinless (Easy)',  desc: 'Reach 20,000 score in Easy without collecting any coins.',  icon: null, rarity: 'rare',      type: 'score_easy_coinless',  threshold: 20000  },
{ id: 'easy_coinless_30k',  label: '30,000 Coinless (Easy)',  desc: 'Reach 30,000 score in Easy without collecting any coins.',  icon: null, rarity: 'epic',      type: 'score_easy_coinless',  threshold: 30000  },
{ id: 'easy_coinless_40k',  label: '40,000 Coinless (Easy)',  desc: 'Reach 40,000 score in Easy without collecting any coins.',  icon: null, rarity: 'epic',      type: 'score_easy_coinless',  threshold: 40000  },
{ id: 'easy_coinless_50k',  label: '50,000 Coinless (Easy)',  desc: 'Reach 50,000 score in Easy without collecting any coins.',  icon: null, rarity: 'legendary', type: 'score_easy_coinless',  threshold: 50000  },
{ id: 'easy_coinless_100k', label: '100,000 Coinless (Easy)', desc: 'Reach 100,000 score in Easy without collecting any coins.', icon: null, rarity: 'void',      type: 'score_easy_coinless',  threshold: 100000 },

    ];

    function getBadges() { return BADGES; }

    // Badge ownership is stored in both arrays for compatibility with older
    // inventory/save versions. Always treat them as one deduplicated set.
    function _getUnlocked(saveData) {
        return [...new Set([...(saveData?.unlockedBadges || []), ...(saveData?.ownedBadges || [])])];
    }

    function isUnlocked(saveData, badgeId) {
        return _getUnlocked(saveData).includes(badgeId);
    }

    const _shownToastIds = new Set();
    let _toastContainer = null;

    function _ensureToastContainer() {
        if (typeof document === 'undefined') return null;
        let container = document.getElementById('voidhop-badge-toast-stack');
        if (container) {
            _toastContainer = container;
            return container;
        }
        container = document.createElement('div');
        container.id = 'voidhop-badge-toast-stack';
        container.className = 'badge-toast-stack';
        container.setAttribute('role', 'status');
        container.setAttribute('aria-live', 'polite');
        document.body.appendChild(container);
        _toastContainer = container;
        return container;
    }

    function _showUnlockPopup(badgeId) {
        const badge = BADGES.find(b => b.id === badgeId);
        if (!badge || _shownToastIds.has(badgeId) || typeof document === 'undefined') return;
        const container = _ensureToastContainer();
        if (!container) return;
        _shownToastIds.add(badgeId);
        const r = RARITY[badge.rarity] || RARITY.common;
        const toast = document.createElement('div');
        toast.className = 'badge-toast';
        toast.dataset.badgeId = badgeId;
        toast.style.setProperty('--item-color', r.color);
        toast.style.setProperty('--item-glow', r.glow);
        const icon = badge.icon
            ? `<img src="${VoidUI.esc(badge.icon)}" alt="">`
            : '<span>🏅</span>';
        toast.innerHTML = `
            <div class="badge-toast__icon">${icon}</div>
            <div class="badge-toast__copy">
                <div class="badge-toast__kicker">VOIDHOP // BADGE UNLOCKED</div>
                <div class="badge-toast__name">${VoidUI.esc(badge.label)}</div>
                <div class="badge-toast__desc">${VoidUI.esc(badge.desc)}</div>
            </div>
            <div class="badge-toast__rarity">${VoidUI.esc(r.label)}</div>
        `;
        container.appendChild(toast);
        requestAnimationFrame(() => {
            toast.style.opacity = '1';
            toast.style.transform = 'translateX(0)';
        });
        setTimeout(() => {
            toast.style.opacity = '0';
            toast.style.transform = 'translateX(24px)';
            setTimeout(() => {
                toast.remove();
                if (container && !container.children.length) container.remove();
                if (_toastContainer === container && !container?.isConnected) _toastContainer = null;
            }, 280);
        }, 4400);
    }

    // Use one notification path for local run unlocks and server-confirmed
    // unlocks. The session set prevents a local toast being repeated when the
    // server later confirms the exact same badge.
    function showServerUnlocks(newlyUnlockedIds) {
        [...new Set(newlyUnlockedIds || [])].forEach(_showUnlockPopup);
    }

    function _number(value) {
        const n = Number(value);
        return Number.isFinite(n) ? n : 0;
    }

    // Special powerup milestones are queued by the gameplay subsystem and
    // evaluated on the next live badge pass (and again safely at run end).
    function queueSpecialTrigger(saveData, specialId) {
        const badge = BADGES.find(item => item.specialId === specialId);
        if (!badge || isUnlocked(saveData, badge.id)) return;
        if (!Array.isArray(saveData._pendingSpecialTriggers)) saveData._pendingSpecialTriggers = [];
        if (!saveData._pendingSpecialTriggers.includes(specialId)) {
            saveData._pendingSpecialTriggers.push(specialId);
        }
    }

    // Returns every badge whose conditions are satisfied by this profile plus
    // the explicitly supplied run deltas. It never mutates the profile.
    function evaluateEarned(saveData, metrics = {}) {
        if (!saveData) return [];
        const stats = saveData.stats || {};
        const difficulty = ['easy', 'medium', 'hard'].includes(metrics.difficulty)
            ? metrics.difficulty : (saveData.difficulty || 'medium');
        const score = _number(metrics.score);
        const highScores = saveData.highScores || {};
        const easyScore = Math.max(_number(highScores.easy), difficulty === 'easy' ? score : 0);
        const mediumScore = Math.max(_number(highScores.medium), difficulty === 'medium' ? score : 0);
        const hardScore = Math.max(_number(highScores.hard), difficulty === 'hard' ? score : 0);
        const coinlessEasyScore = Math.max(
            _number(saveData.coinlessHighScoreEasy),
            difficulty === 'easy' && _number(metrics.coinsThisRun ?? metrics.coins) <= 0 ? score : 0
        );
        const coinsThisRun = _number(metrics.coinsThisRun ?? metrics.coins);
        const coinDelta = metrics.totalsCommitted ? 0 : _number(metrics.coinsDelta ?? metrics.coins);
        const tileDelta = metrics.totalsCommitted ? 0 : _number(metrics.tilesDelta ?? metrics.tiles);
        const runCountersAlreadyInStats = !!metrics.runCountersAlreadyInStats;
        const powerups = _number(stats.totalPowerups) + (runCountersAlreadyInStats ? 0 : _number(metrics.powerups));
        const boosts = _number(stats.totalBoosts) + (runCountersAlreadyInStats ? 0 : _number(metrics.boosts));
        const jumps = _number(stats.totalJumps) + (runCountersAlreadyInStats ? 0 : _number(metrics.jumps));
        const lifetimeCoins = _number(stats.lifetimeCoins) + coinDelta;
        const totalTiles = _number(saveData.totalTiles) + tileDelta;
        const speed = Math.max(_number(metrics.speed), _number(stats.maxSpeed));
        const specialTriggers = new Set(Array.isArray(metrics.specialTriggers) ? metrics.specialTriggers : []);
        const unlocked = new Set(_getUnlocked(saveData));
        const earned = [];

        for (const badge of BADGES) {
            if (unlocked.has(badge.id)) continue;
            const threshold = _number(badge.threshold) || 1;
            let qualifies = false;
            switch (badge.type) {
                case 'score_easy':
                    qualifies = easyScore >= threshold;
                    break;
                case 'score_medium':
                    qualifies = mediumScore >= threshold;
                    break;
                case 'score_hard':
                    qualifies = hardScore >= threshold;
                    break;
                case 'score_easy_coinless':
                    qualifies = coinlessEasyScore >= threshold;
                    break;
                case 'total_powerups':
                    qualifies = powerups >= threshold;
                    break;
                case 'total_coins':
                    qualifies = lifetimeCoins >= threshold;
                    break;
                case 'total_boosts':
                    qualifies = boosts >= threshold;
                    break;
                case 'total_jumps':
                    qualifies = jumps >= threshold;
                    break;
                case 'max_speed':
                    qualifies = speed >= threshold;
                    break;
                case 'total_tiles':
                    qualifies = totalTiles >= threshold;
                    break;
                case 'battlepass':
                    qualifies = _number(saveData.bpLevel) >= threshold;
                    break;
                case 'special':
                    qualifies = !!badge.specialId && specialTriggers.has(badge.specialId);
                    break;
            }
            if (qualifies) earned.push(badge.id);
        }
        return earned;
    }

    // Idempotent local grant. Badges are permanent trophies, so both legacy
    // ownership arrays are always repaired together.
    function unlockEarned(saveData, badgeIds, options = {}) {
        if (!saveData) return [];
        if (!Array.isArray(saveData.unlockedBadges)) saveData.unlockedBadges = [];
        if (!Array.isArray(saveData.ownedBadges)) saveData.ownedBadges = [];
        const newlyAdded = [];
        [...new Set(badgeIds || [])].forEach(id => {
            if (!BADGES.some(b => b.id === id)) return;
            const already = saveData.unlockedBadges.includes(id) || saveData.ownedBadges.includes(id);
            if (!saveData.unlockedBadges.includes(id)) saveData.unlockedBadges.push(id);
            if (!saveData.ownedBadges.includes(id)) saveData.ownedBadges.push(id);
            if (!already) newlyAdded.push(id);
        });
        if (options.showPopup !== false) showServerUnlocks(newlyAdded);
        if (options.persist && newlyAdded.length && typeof SaveData !== 'undefined') SaveData.saveNow(saveData);
        return newlyAdded;
    }

    // Called continuously by the gameplay loop. When a threshold is crossed,
    // the badge is previewed and toasted immediately—no death screen is
    // required. The local profile-cache write is skipped while offline.
    function _grantEvaluated(saveData, earned) {
        if (!earned.length) return [];
        const newlyAdded = unlockEarned(saveData, earned, { showPopup: true, persist: false });
        if (newlyAdded.length) {
            if (typeof SaveData !== 'undefined') SaveData.saveNow(saveData);
            if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function' && typeof CustomEvent !== 'undefined') {
                window.dispatchEvent(new CustomEvent('voidhopBadgesUnlocked', { detail: { badgeIds: newlyAdded } }));
            }
        }
        return newlyAdded;
    }

    function processLiveRun(saveData, metrics = {}) {
        return _grantEvaluated(saveData, evaluateEarned(saveData, metrics));
    }

    // Run once after loading a profile. This backfills badges whose thresholds
    // were already reached before the live-award pipeline was installed, and
    // repairs profiles where the two legacy ownership arrays got out of sync.
    function processProfile(saveData) {
        if (!saveData) return [];
        // Profile backfill runs during startup, before a remote profile may
        // finish loading. Repair ownership silently: startup reconciliation is
        // not a new unlock event and must never replay an old badge popup.
        unlockEarned(saveData, _getUnlocked(saveData), { showPopup: false, persist: false });
        const earned = evaluateEarned(saveData, {
            difficulty: saveData.difficulty || 'medium',
            score: 0,
            coinsThisRun: 0,
            runCountersAlreadyInStats: true,
            totalsCommitted: true,
            specialTriggers: [],
        });
        const newlyRestored = unlockEarned(saveData, earned, { showPopup: false, persist: false });
        if (newlyRestored.length && typeof SaveData !== 'undefined') SaveData.saveNow(saveData);
        return newlyRestored;
    }

    // Compatibility/read-only preview API used by the badge panel and older
    // call sites. No unlock or profile writes happen here.
    function previewLive(saveData, score, difficulty, currentSpeed, currentCoins, extraMetrics = {}) {
        if (saveData) saveData._coinlessInvalidated = difficulty === 'easy' && _number(currentCoins) > 0;
        return evaluateEarned(saveData, {
            ...extraMetrics,
            score,
            difficulty,
            speed: currentSpeed,
            coins: currentCoins,
            coinsThisRun: currentCoins,
            runCountersAlreadyInStats: true,
        });
    }

    // Progress for a badge (0-1), based on committed profile values.
    function getProgress(saveData, badge) {
        if (isUnlocked(saveData, badge.id)) return 1;
        const hs = saveData.highScores || {};
        const stats = saveData.stats || {};
        let val = 0;
        if (badge.type === 'score_easy') val = hs.easy || 0;
        else if (badge.type === 'score_medium') val = hs.medium || 0;
        else if (badge.type === 'score_hard') val = hs.hard || 0;
        else if (badge.type === 'score_easy_coinless') val = saveData.coinlessHighScoreEasy || 0;
        else if (badge.type === 'total_powerups') val = stats.totalPowerups || 0;
        else if (badge.type === 'total_coins') val = stats.lifetimeCoins || 0;
        else if (badge.type === 'total_boosts') val = stats.totalBoosts || 0;
        else if (badge.type === 'total_jumps') val = stats.totalJumps || 0;
        else if (badge.type === 'max_speed') val = stats.maxSpeed || 0;
        else if (badge.type === 'total_tiles') val = saveData.totalTiles || 0;
        else if (badge.type === 'battlepass') val = saveData.bpLevel || 0;
        else if (badge.type === 'special') return 0;
        return Math.min(1, val / (badge.threshold || 1));
    }

function showPanel(saveData, liveRunData) {
        const unlockedIds = _getUnlocked(saveData);
        const totalUnlocked = unlockedIds.length;
        let _liveInterval = null;
        const panel = VoidUI.openMenuPanel({
            id: 'badge-panel-overlay',
            title: 'BADGES',
            subtitle: `${totalUnlocked} / ${BADGES.length} UNLOCKED`,
            icon: '🏆',
            size: 'lg',
            panelClass: 'vh-menu-panel--badges',
            headerRight: `<div class="vh-menu-header-tools">
                <span id="badge-live-note" class="bp-live-note" hidden>⚡ LIVE RUN PROGRESS</span>
                ${VoidUI.searchInput('badge-search-input', 'Search badges…', 'Search badges')}
                <label class="vh-sr-only" for="badge-rarity-filter">Filter by rarity</label>
                ${VoidUI.selectInput('badge-rarity-filter', [
                    { value: '', label: 'ALL RARITIES' },
                    { value: 'common', label: 'Common' },
                    { value: 'uncommon', label: 'Uncommon' },
                    { value: 'rare', label: 'Rare' },
                    { value: 'epic', label: 'Epic' },
                    { value: 'legendary', label: 'Legendary' },
                    { value: 'void', label: 'Void' },
                ], '', 'Filter badges by rarity')}
            </div>`,
            bodyId: 'badge-grid',
            bodyClass: 'bp-body',
            body: '',
            footer: `<span class="bp-count">${totalUnlocked} / ${BADGES.length} UNLOCKED</span>`,
            closeText: 'CLOSE',
            closePlacement: 'footer',
            onClose() { if (_liveInterval) clearInterval(_liveInterval); },
        });
        if (!panel) return;
        const overlay = panel.overlay;
        const getSearch = () => overlay.querySelector('#badge-search-input')?.value || '';
        const getRarity = () => overlay.querySelector('#badge-rarity-filter')?.value || '';
        const getSnap = () => liveRunData?._getLive ? liveRunData._getLive() : null;

        setTimeout(() => {
            if (overlay.isConnected) renderBadgeGrid(saveData, '', '', getSnap());
        }, 0);
        const liveNote = overlay.querySelector('#badge-live-note');
        if (liveNote) liveNote.hidden = !liveRunData?._getLive;

        if (liveRunData?._getLive) {
            _liveInterval = setInterval(() => {
                if (!overlay.isConnected) { clearInterval(_liveInterval); return; }
                const live = liveRunData._getLive() || {};
                const newlyUnlocked = processLiveRun(saveData, {
                    ...live,
                    coinsDelta: live.coins || 0,
                    coinsThisRun: live.coins || 0,
                    tilesDelta: live.tiles || 0,
                    runCountersAlreadyInStats: true,
                });
                if (newlyUnlocked.length) {
                    const count = overlay.querySelector('.bp-count');
                    const text = `${_getUnlocked(saveData).length} / ${BADGES.length} UNLOCKED`;
                    if (count) count.textContent = text;
                    panel.head.querySelector('.vh-panel__subtitle')?.replaceChildren(document.createTextNode(text));
                }
                overlay.querySelectorAll('.badge-card[data-badge-id]').forEach(card => {
                    const id = card.getAttribute('data-badge-id');
                    const badge = BADGES.find(item => item.id === id);
                    if (!badge) return;
                    if (isUnlocked(saveData, id)) {
                        if (card.classList.contains('locked')) {
                            const rarity = RARITY[badge.rarity] || RARITY.common;
                            card.classList.remove('locked');
                            card.classList.add('unlocked');
                            card.querySelector('.badge-prog-wrap')?.remove();
                            const label = card.querySelector('.badge-prog-label');
                            if (label) { label.textContent = '✓ UNLOCKED'; label.classList.add('badge-prog-label--done'); }
                            const name = card.querySelector('.badge-name');
                            if (name) name.style.color = rarity.color;
                            const iconWrap = card.querySelector('.badge-icon-wrap');
                            if (iconWrap) { iconWrap.style.filter = ''; iconWrap.style.boxShadow = `0 0 12px ${rarity.glow}`; }
                        }
                        return;
                    }
                    const pct = Math.min(99, Math.floor(getLiveProgress(saveData, badge, live) * 100));
                    const fill = card.querySelector('.badge-prog-fill');
                    const label = card.querySelector('.badge-prog-label');
                    if (fill) { fill.style.width = pct + '%'; fill.classList.add('badge-prog-fill--live'); }
                    card.querySelector('.badge-prog-wrap')?.setAttribute('aria-valuenow', String(pct));
                    if (label) label.textContent = pct + '% ▶';
                });
            }, 500);
        }

        overlay.querySelector('#badge-search-input').addEventListener('input', event => {
            renderBadgeGrid(saveData, event.target.value, getRarity(), getSnap());
        });
        overlay.querySelector('#badge-rarity-filter').addEventListener('change', event => {
            renderBadgeGrid(saveData, getSearch(), event.target.value, getSnap());
        });
    }

    // Get live-aware progress value for a badge using the same counters as
    // the award evaluator. Run-local jumps/boosts/powerups are already reflected
    // in stats by their collection callbacks; coins and tiles are run deltas.
    function getLiveProgress(saveData, badge, liveRunData) {
        if (isUnlocked(saveData, badge.id)) return 1;
        if (!liveRunData) return getProgress(saveData, badge);

        const stats = saveData.stats || {};
        const diff = liveRunData.difficulty || saveData.difficulty || '';
        let val = 0;
        if (badge.type === 'score_easy') val = diff === 'easy' ? _number(liveRunData.score) : 0;
        else if (badge.type === 'score_medium') val = diff === 'medium' ? _number(liveRunData.score) : 0;
        else if (badge.type === 'score_hard') val = diff === 'hard' ? _number(liveRunData.score) : 0;
        else if (badge.type === 'score_easy_coinless') {
            val = diff === 'easy' && _number(liveRunData.coins) === 0 ? _number(liveRunData.score) : 0;
        } else if (badge.type === 'total_powerups') val = _number(stats.totalPowerups);
        else if (badge.type === 'total_coins') val = _number(stats.lifetimeCoins) + _number(liveRunData.coins);
        else if (badge.type === 'total_boosts') val = _number(stats.totalBoosts);
        else if (badge.type === 'total_jumps') val = _number(stats.totalJumps);
        else if (badge.type === 'max_speed') val = Math.max(_number(stats.maxSpeed), _number(liveRunData.speed));
        else if (badge.type === 'total_tiles') val = _number(saveData.totalTiles) + _number(liveRunData.tiles);
        else if (badge.type === 'battlepass') val = _number(saveData.bpLevel);
        else if (badge.type === 'special') return 0;
        // Progress must never move backwards when the current run is below a
        // previously achieved profile high-water mark.
        return Math.max(getProgress(saveData, badge), Math.min(1, val / (badge.threshold || 1)));
    }

function renderBadgeGrid(saveData, searchStr, rarityFilter, liveRunData) {
    const grid = document.getElementById('badge-grid');
    if (!grid) return;

    const unlockedIds = _getUnlocked(saveData);
    const search = searchStr.toLowerCase();

    const CATEGORIES = [
        { label: '⭐ SCORE — EASY',        types: ['score_easy'] },
        { label: '🚫 COINLESS — EASY',      types: ['score_easy_coinless'] },
        { label: '⭐ SCORE — MEDIUM',       types: ['score_medium'] },
        { label: '⭐ SCORE — HARD',         types: ['score_hard'] },
        { label: '⬡ COINS COLLECTED',       types: ['total_coins'] },
        { label: '⚡ POWERUPS COLLECTED',   types: ['total_powerups'] },
        { label: '💨 BOOST USED',           types: ['total_boosts'] },
        { label: '↑ JUMPS',                 types: ['total_jumps'] },
        { label: '🟦 TILES LANDED',         types: ['total_tiles'] },
        { label: '🌀 SPECIAL',              types: ['special'] },
        { label: '🎖️ BATTLE PASS',         types: ['battlepass'] },
    ];

    const liveNote = document.getElementById('badge-live-note');
    if (liveNote) liveNote.style.display = liveRunData ? 'block' : 'none';

    const filtered = BADGES.filter(b => {
        if (rarityFilter && b.rarity !== rarityFilter) return false;
        if (search && !b.label.toLowerCase().includes(search) && !b.desc.toLowerCase().includes(search)) return false;
        return true;
    });

    const isFlatView = !!(searchStr || rarityFilter);

    grid.classList.toggle('badge-grid--flat', isFlatView);
    grid.classList.toggle('badge-grid--grouped', !isFlatView);
    if (isFlatView) {
        grid.innerHTML = filtered.map(b => _badgeCardHTML(b, saveData, unlockedIds, liveRunData)).join('');
    } else {
        grid.innerHTML = CATEGORIES.map(cat => {
            const badges = filtered.filter(b => cat.types.includes(b.type));
            if (!badges.length) return '';
            return `
                <div class="badge-category">
                    <div class="badge-cat-label">${cat.label}</div>
                    <div class="badge-cat-grid">
                        ${badges.map(b => _badgeCardHTML(b, saveData, unlockedIds, liveRunData)).join('')}
                    </div>
                </div>
            `;
        }).join('');
    }
}



function _badgeCardHTML(b, saveData, unlockedIds, liveRunData) {
    const r = RARITY[b.rarity] || RARITY.common;
    const unlocked = unlockedIds.includes(b.id);
    const prog = getLiveProgress(saveData, b, liveRunData);
    const pct = Math.min(99, Math.floor(prog * 100));
    const savedProg = getProgress(saveData, b);
    const isLiveGain = liveRunData && !unlocked && prog > savedProg + 0.001;
    return `
        <div class="badge-card ${unlocked ? 'unlocked' : 'locked'}"
             data-badge-id="${b.id}"
             style="--badge-color:${r.color};--badge-glow:${r.glow}">
            <div class="badge-icon-wrap">
                ${b.icon ? `<img src="${VoidUI.esc(b.icon)}" alt="">` : `<span>🏅</span>`}
            </div>
            <div class="badge-name">${VoidUI.esc(b.label)}</div>
            <div class="badge-desc">${VoidUI.esc(b.desc)}</div>
            <div class="badge-rarity">${VoidUI.esc(r.label)}</div>
            ${!unlocked ? `
                <div class="badge-prog-wrap" role="progressbar" aria-label="${VoidUI.esc(b.label)} progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}">
                    <div class="badge-prog-fill ${isLiveGain ? 'badge-prog-fill--live' : ''}" style="width:${pct}%"></div>
                </div>
                <div class="badge-prog-label">${pct}%${isLiveGain ? ' ▶' : ''}</div>
            ` : `<div class="badge-prog-label badge-prog-label--done">✓ UNLOCKED</div>`}
        </div>
    `;
}

    function getRarity() { return RARITY; }

return {
        BADGES,
        RARITY,
        getBadges,
        getRarity,
        isUnlocked,
        showServerUnlocks,
        evaluateEarned,
        unlockEarned,
        processLiveRun,
        processProfile,
        previewLive,
        queueSpecialTrigger,
        getProgress,
        showPanel,
    };
})();