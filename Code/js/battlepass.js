// battlepass.js - VoidHop Battle Pass System
const BattlePass = (() => {

    const TOTAL_LEVELS = 50;

const SPECIAL_REWARDS = {
     1: [{ type: 'coins', coins: 100 }],
     2: [{ type: 'coins', coins: 100 }],
     3: [{ type: 'coins', coins: 100 }],
     4: [{ type: 'coins', coins: 100 }],
     5: [{ type: 'fragments', label: '10 Fragments', rarity: 'rare', amount: 10 }],
     6: [{ type: 'coins', coins: 100 }],
     7: [{ type: 'coins', coins: 100 }],
     8: [{ type: 'coins', coins: 100 }],
     9: [{ type: 'coins', coins: 100 }],
    10: [{ type: 'ball_skin', itemId: 'corn_ball', label: 'Corn Ball', rarity: 'rare' }],
    11: [{ type: 'coins', coins: 100 }],
    12: [{ type: 'coins', coins: 100 }],
    13: [{ type: 'coins', coins: 100 }],
    14: [{ type: 'coins', coins: 100 }],
    15: [{ type: 'fragments', label: '10 Fragments', rarity: 'rare', amount: 10 }],
    16: [{ type: 'coins', coins: 100 }],
    17: [{ type: 'coins', coins: 100 }],
    18: [{ type: 'coins', coins: 100 }],
    19: [{ type: 'coins', coins: 100 }],
20: [{ type: 'tile_bundle', itemId: 'trampoline_bundle', label: 'Trampoline Bundle', rarity: 'uncommon' }],    21: [{ type: 'coins', coins: 100 }],
    22: [{ type: 'coins', coins: 100 }],
    23: [{ type: 'coins', coins: 100 }],
    24: [{ type: 'coins', coins: 100 }],
    25: [
        { type: 'fragments', label: '10 Fragments', rarity: 'rare', amount: 10 },
        { type: 'badge', itemId: 'battle_veteran_badge', label: 'Battle Veteran Badge', rarity: 'epic' },
    ],
    26: [{ type: 'coins', coins: 100 }],
    27: [{ type: 'coins', coins: 100 }],
    28: [{ type: 'coins', coins: 100 }],
    29: [{ type: 'coins', coins: 100 }],
    30: [{ type: 'menu_song', itemId: 'voidhopffa', label: 'VoidFFA is FUN', rarity: 'epic' }],
    31: [{ type: 'coins', coins: 100 }],
    32: [{ type: 'coins', coins: 100 }],
    33: [{ type: 'coins', coins: 100 }],
    34: [{ type: 'coins', coins: 100 }],
    35: [{ type: 'fragments', label: '10 Fragments', rarity: 'rare', amount: 10 }],
    36: [{ type: 'coins', coins: 100 }],
    37: [{ type: 'coins', coins: 100 }],
    38: [{ type: 'coins', coins: 100 }],
    39: [{ type: 'coins', coins: 100 }],
    40: [{ type: 'ball_skin', itemId: 'void_collectors_ball', label: 'Void Collectors Ball', rarity: 'legendary' }],    41: [{ type: 'coins', coins: 100 }],
    42: [{ type: 'coins', coins: 100 }],
    43: [{ type: 'coins', coins: 100 }],
    44: [{ type: 'coins', coins: 100 }],
    45: [{ type: 'fragments', label: '10 Fragments', rarity: 'rare', amount: 10 }],
    46: [{ type: 'coins', coins: 100 }],
    47: [{ type: 'coins', coins: 100 }],
    48: [{ type: 'coins', coins: 100 }],
    49: [{ type: 'coins', coins: 100 }],
    50: [{ type: 'ball_skin_badge', itemId: 'saturn_ball', badgeId: 'saturn_orbit_badge', label: 'Saturn Ball', rarity: 'legendary' }],
};

function _buildRewards() {
    return Array.from({ length: TOTAL_LEVELS }, (_, i) => {
        const lvl = i + 1;
        const items = SPECIAL_REWARDS[lvl].map(r =>
            r.type === 'coins' ? { label: '100 Coins', rarity: 'common', coins: 0, ...r } : { coins: 0, ...r }
        );
        return { level: lvl, items };
    });
}

    function _coinRarity(amt) {
        if (amt >= 9000) return 'legendary';
        if (amt >= 6000) return 'epic';
        if (amt >= 4000) return 'rare';
        if (amt >= 2000) return 'uncommon';
        return 'common';
    }

    const REWARDS = _buildRewards();

    // ─── Save Helpers ──────────────────────────────────────────────────────────
function getBPLevel(saveData)   { return saveData.bpLevel || 0; }

    // If bpClaimed has never been initialized on this save (e.g. an older
    // save that already had a bpLevel before we started tracking claims),
    // seed it as "everything up to the CURRENT level is already claimed"
    // instead of empty — otherwise checkLevelReward() would see every level
    // 1..bpLevel as unclaimed and grant them all at once on the next run.
    function getClaimedLevels(saveData) {
        if (!saveData.bpClaimed) {
            const lvl = getBPLevel(saveData);
            saveData.bpClaimed = Array.from({ length: lvl }, (_, i) => i + 1);
        }
        return saveData.bpClaimed;
    }

    function setBPLevel(saveData, lvl) {
        saveData.bpLevel = Math.min(TOTAL_LEVELS, lvl);
    }

    // ─── Reward Claiming ───────────────────────────────────────────────────────
    // Queue for pending rewards to show when player returns to menu
    let _pendingPopups = [];

function checkLevelReward(saveData) {
    const bpLvl = getBPLevel(saveData);
    const claimed = getClaimedLevels(saveData);
    REWARDS.forEach(r => {
        if (r.level <= bpLvl && !claimed.includes(r.level)) {
            r.items.forEach(item => _grantReward(saveData, item));
            claimed.push(r.level);
        }
    });
    saveData.bpClaimed = claimed;
}

// _grantReward is the LOCAL PREVIEW granting function — called only by
// checkLevelReward, which itself is only ever called from the local preview
// path (RunEnd.commitPreview). It mutates saveData in memory and requests a
// local profile-cache write (SaveData.saveNow); that write is skipped while
// offline and is NEVER an authoritative database grant. Only save-rewards
// can persist the reward to the cloud. AchievementSystem.unlock and InventorySystem.grantItem no
// longer exist (both were local-grant functions removed when this system
// was split into preview vs. real), so ownership/badges are pushed directly
// onto saveData's arrays here instead, matching what commitPreview's other
// reward paths already do.
function _grantReward(saveData, reward) {
if (reward.type === 'coins') {
    saveData.coins = (saveData.coins || 0) + reward.coins;
    document.querySelectorAll('.coin-count').forEach(el => {
        el.textContent = `${saveData.coins} VOID COINS`;
    });
    SaveData.saveNow(saveData);
} else if (reward.type === 'fragments') {
    saveData.fragments = (saveData.fragments || 0) + (reward.amount || 0);
    document.querySelectorAll('.menu-fragments-value').forEach(el => {
        el.textContent = saveData.fragments;
    });
    SaveData.saveNow(saveData);
} else if (reward.type === 'ball_skin') {
        saveData.ownedBalls = saveData.ownedBalls || [];
        if (!saveData.ownedBalls.includes(reward.itemId)) saveData.ownedBalls.push(reward.itemId);
    } else if (reward.type === 'tile_bundle') {
        saveData.ownedTileBundles = saveData.ownedTileBundles || [];
        if (!saveData.ownedTileBundles.includes(reward.itemId)) saveData.ownedTileBundles.push(reward.itemId);
    } else if (reward.type === 'badge') {
        saveData.unlockedBadges = saveData.unlockedBadges || [];
        saveData.ownedBadges = saveData.ownedBadges || [];
        if (!saveData.unlockedBadges.includes(reward.itemId)) saveData.unlockedBadges.push(reward.itemId);
        if (!saveData.ownedBadges.includes(reward.itemId)) saveData.ownedBadges.push(reward.itemId);
    } else if (reward.type === 'menu_song') {
        if (!saveData.ownedSongs) saveData.ownedSongs = [];
        if (!saveData.ownedSongs.includes(reward.itemId))
            saveData.ownedSongs.push(reward.itemId);
    } else if (reward.type === 'ball_skin_badge') {
        saveData.ownedBalls = saveData.ownedBalls || [];
        if (!saveData.ownedBalls.includes(reward.itemId)) saveData.ownedBalls.push(reward.itemId);
        saveData.unlockedBadges = saveData.unlockedBadges || [];
        saveData.ownedBadges = saveData.ownedBadges || [];
        if (!saveData.unlockedBadges.includes(reward.badgeId)) saveData.unlockedBadges.push(reward.badgeId);
        if (!saveData.ownedBadges.includes(reward.badgeId)) saveData.ownedBadges.push(reward.badgeId);
    }
    _pendingPopups.push({ ...reward });
}
// ─── Pending Popup Queue ────────────────────────────────────────────────────

function showPendingRewards(immediate) {
    if (!_pendingPopups.length) return;
    const rewards = _pendingPopups.slice();
    _pendingPopups = [];

    // If called with immediate=true, show right now.
    // If called without it (e.g. returning from game), also show right now —
    // because we're already confirmed to be in the menu context.
    _displayRewardPopup(rewards);
}

function _displayRewardPopup(rewards) {
    const rc = RARITY_COLORS;
    const cardsHtml = rewards.map(r => {
        const rInfo = rc[r.rarity] || rc.common;
        const skinDef = (r.type === 'ball_skin' || r.type === 'ball_skin_badge')
            && typeof SKINS !== 'undefined' ? SKINS.getBallSkin(r.itemId) : null;
        const imgUrl = skinDef?.shopImage || null;
        const emoji = { coins:'⬡', ball_skin:'🔮', tile_bundle:'🟪', platform_pair:'✨', badge:'🏆', ball_skin_badge:'👑' }[r.type] || '📦';
        const imgContent = imgUrl ? `<img src="${VoidUI.esc(imgUrl)}" alt="" loading="lazy">` : `<span>${emoji}</span>`;
        return `<article class="bp-reward-card" style="--item-color:${VoidUI.esc(rInfo.color)};--item-glow:${VoidUI.esc(rInfo.glow)}">
            <div class="bp-reward-icon">${imgContent}</div>
            <div class="bp-reward-kicker">NEW REWARD</div>
            <div class="bp-reward-name">${VoidUI.esc(r.label)}</div>
            <div class="bp-reward-rarity">${VoidUI.esc((r.rarity || '').charAt(0).toUpperCase() + (r.rarity || '').slice(1))}</div>
        </article>`;
    }).join('');
    const panel = VoidUI.openMenuPanel({
        id: 'bp-reward-popup-overlay',
        title: 'VOID PASS REWARDS',
        subtitle: 'EARNED WHILE YOU PLAYED',
        icon: '🎁', size: 'md',
        bodyClass: 'bp-reward-menu-body',
        body: `<div class="bp-reward-grid">${cardsHtml}</div>`,
        footer: VoidUI.button('CLAIM REWARDS', { variant: 'primary', attrs: 'id="bp-reward-close"' }),
        closeText: '', showClose: false, closeOnBackdrop: true,
    });
    if (!panel) return;
    panel.overlay.querySelector('#bp-reward-close')?.addEventListener('click', () => panel.close());
    panel.overlay.querySelector('#bp-reward-close')?.focus({ preventScroll: true });
}

const RARITY_COLORS = VOIDHOP.RARITY;

const TYPE_EMOJI = {
    coins: '⬡', ball_skin: '🔮', tile_bundle: '🟪',
    platform_pair: '✨', badge: '🏆', ball_skin_badge: '👑', fragments: '◈',
    menu_song: '🎵',
};

function showPanel(saveData) {
if (VoidUI.closeExistingPanel('bp-panel-overlay')) return;

    let currentPage = 0;
    let selectedLevel = null;
    let _panelWasDragging = false;
    const _onPanelMouseMove = () => { _panelWasDragging = true; };
    const _onPanelMouseUp = () => { setTimeout(() => { _panelWasDragging = false; }, 50); };

let _panelViewer = null;
    let previewResizeObserver = null;

    let overlay = null;
    let panel = null;
    let onPanelMouseMove = null;
    let onPanelMouseUp = null;
    const bpLvl = getBPLevel(saveData);
    const pages = Math.ceil(TOTAL_LEVELS / 10);

    panel = VoidUI.openMenuPanel({
        id: 'bp-panel-overlay',
        title: 'VOID PASS',
        subtitle: `LEVEL ${bpLvl} / ${TOTAL_LEVELS}`,
        icon: '⚔️',
        size: 'full',
        panelClass: 'vh-menu-panel--voidpass',
        bodyClass: 'bpp-menu-body',
        body: `<div class="bpp-stage" id="bpp-stage"><canvas id="bpp-viewer-canvas"></canvas></div>
            <div class="bpp-stage-info" id="bpp-stage-info">
                <div class="bpp-preview-name" id="bpp-preview-name">SELECT A TIER</div>
                <div class="bpp-preview-rarity" id="bpp-preview-rarity"></div>
                <div class="bpp-stage-hint" id="bpp-stage-hint"></div>
            </div>
            <div class="bpp-body" id="bpp-grid"></div>`,
        closeText: 'CLOSE',
        closePlacement: 'footer',
        closeOnBackdrop: false,
        onClose() {
            if (onPanelMouseMove) window.removeEventListener('mousemove', onPanelMouseMove);
            if (onPanelMouseUp) window.removeEventListener('mouseup', onPanelMouseUp);
            if (previewResizeObserver) { previewResizeObserver.disconnect(); previewResizeObserver = null; }
            if (_panelViewer) { _panelViewer.destroy(); _panelViewer = null; }
            if (overlay) overlay._bpViewerApp = null;
        },
    });
    if (!panel) return;
    overlay = panel.overlay;
    const closePanel = () => panel.close();
    overlay.addEventListener('mousedown', () => { _panelWasDragging = false; });
    onPanelMouseMove = () => { _panelWasDragging = true; };
    onPanelMouseUp = () => { setTimeout(() => { _panelWasDragging = false; }, 50); };
    window.addEventListener('mousemove', onPanelMouseMove, { passive: true });
    window.addEventListener('mouseup', onPanelMouseUp, { passive: true });
    overlay.addEventListener('click', event => {
        if (event.target === overlay && !_panelWasDragging) closePanel();
    });

    // ── Init PlayCanvas viewer in the square stage canvas ──
    const canvas = document.getElementById('bpp-viewer-canvas');
    const stage  = document.getElementById('bpp-stage');
    const previewSize = () => {
        const rect = stage.getBoundingClientRect();
        return Math.max(1, Math.round(Math.min(rect.width, rect.height) || 240));
    };
    const initialSize = previewSize();
    canvas.width  = initialSize;
    canvas.height = initialSize;

    try {
        _panelViewer = SkinViewer.initPanel('bpp-viewer-canvas', {
            width: initialSize,
            height: initialSize,
        });
        overlay._bpViewerApp = _panelViewer;
    } catch(e) {
        console.warn('BP viewer failed:', e);
    }

    if (typeof ResizeObserver !== 'undefined' && stage) {
        previewResizeObserver = new ResizeObserver(() => {
            const size = previewSize();
            _panelViewer?.resize(size, size);
        });
        previewResizeObserver.observe(stage);
    }

function _loadPreviewModel(reward) {
    if (!_panelViewer) return;

    // Remove platform switcher when previewing non-tile rewards
const existingSwitcher = document.getElementById('bpp-tile-platform-switcher');
if (existingSwitcher) existingSwitcher.remove();

let bundle = null;

    const SONG_PREVIEWS = {
        voidhopffa:    ASSET_URLS.preview_song_ffa,
        voidhop_menu:  ASSET_URLS.preview_song_menu,
        voidhop_theme: ASSET_URLS.preview_song_first,
    };

    // 1. Ball skins — load 3D model
if (reward.type === 'ball_skin' || reward.type === 'ball_skin_badge') {
    const skinDef = typeof SKINS !== 'undefined' ? SKINS.getBallSkin(reward.itemId) : null;
    if (skinDef && (skinDef.model || skinDef.ringModel)) {
        return _panelViewer.load({
            name: skinDef.name,
            model: skinDef.model,
            ringModel: skinDef.ringModel || null,
        });
    }
    }

    // 2. Fragments — show 3D model
    if (reward.type === 'fragments') {
        return _panelViewer.load({ name: 'Fragment', model: ASSET_URLS.fragment });
    }

// 3. Coins — show 3D coin model
if (reward.type === 'coins') {
    return _panelViewer.load({ name: 'Coins', model: ASSET_URLS.coin });
}

    // 4. Songs — show song image on 2D plane
    if (reward.type === 'menu_song') {
        const imgUrl = SONG_PREVIEWS[reward.itemId] || null;
        if (imgUrl) return _panelViewer.loadImagePlane(imgUrl);
    }

// 5. Tile bundles — show 3D models with platform switcher
if (reward.type === 'tile_bundle') {
    bundle = typeof SKINS !== 'undefined' ? SKINS.getTileBundle(reward.itemId) : null;
    if (bundle && bundle.tiles) {
        // Build or refresh platform switcher
        let switcher = document.getElementById('bpp-tile-platform-switcher');
        if (!switcher) {
            switcher = document.createElement('div');
            switcher.id = 'bpp-tile-platform-switcher';
            switcher.className = 'vh-tabs viewer-switcher';
            const stageInfo = document.getElementById('bpp-stage-info') || document.querySelector('.bpp-stage-info');
            if (stageInfo) stageInfo.appendChild(switcher);
        }

        let initialPreviewPromise = Promise.resolve([]);
        const platformLabels = [
            { key: 'platform',        label: 'Platform 1' },
            { key: 'platform2',       label: 'Platform 2' },
            { key: 'powerupPlatform', label: 'Powerup Platform' },
            { key: 'coinPlatform',    label: 'Triple Coin Platform' },
        ];

        switcher.innerHTML = '';
        platformLabels.forEach(({ key, label }) => {
            const tileData = bundle.tiles[key];
            if (!tileData || !tileData.tileUrl) return; // skip missing tile types
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'vh-tab viewer-switcher-btn';
            btn.textContent = label;
            btn.onclick = (e) => {
                e.stopPropagation();
                switcher.querySelectorAll('button').forEach(b => b.classList.remove('is-active'));
                btn.classList.add('is-active');
                // Pass tileUrl as model so SkinViewer knows how to load it
                const loadPromise = _panelViewer.load({ name: bundle.name, model: tileData.tileUrl });
                if (btn === switcher.querySelector('button')) initialPreviewPromise = loadPromise;
                loadPromise.catch(error => {
                    console.warn('[VoidHop] Battle Pass platform preview failed after retries:', error);
                    const hint = document.getElementById('bpp-stage-hint');
                    if (hint) hint.textContent = 'PREVIEW UNAVAILABLE · PLEASE TRY AGAIN LATER';
                });
            };
            switcher.appendChild(btn);
        });

        // Auto-click Platform 1
        switcher.querySelectorAll('button')[0]?.click();
        return initialPreviewPromise;
    }
}

    _panelViewer.clear();
}

function _fallbackSphere(skinDef) {
    if (_panelViewer) _panelViewer.clear();
}

    // ── Update stage text + load model ──
    let _previewLoadSerial = 0;
    function setPreview(reward) {
        const rc = RARITY_COLORS[reward.rarity] || RARITY_COLORS.common;
        const nameEl   = document.getElementById('bpp-preview-name');
        const rarityEl = document.getElementById('bpp-preview-rarity');
        const hintEl   = document.getElementById('bpp-stage-hint');
        if (nameEl)   { nameEl.textContent = reward.label; nameEl.style.setProperty('--bpp-glow', rc.glow); }
        if (rarityEl) { rarityEl.textContent = reward.rarity; rarityEl.style.setProperty('--bpp-color', rc.color); }

        const needs3D = ['ball_skin', 'ball_skin_badge', 'fragments', 'coins', 'tile_bundle'].includes(reward.type);
        const serial = ++_previewLoadSerial;
        if (hintEl) hintEl.textContent = needs3D ? 'LOADING 3D PREVIEW…' : '';
        let previewPromise;
        try { previewPromise = Promise.resolve(_loadPreviewModel(reward)); }
        catch (error) { previewPromise = Promise.reject(error); }
        previewPromise.then(() => {
            if (serial === _previewLoadSerial && hintEl) {
                hintEl.textContent = needs3D ? 'Drag to rotate · Scroll to zoom' : '';
            }
        }).catch(error => {
            console.warn('[VoidHop] Battle Pass preview failed after retries:', error);
            if (serial === _previewLoadSerial && hintEl) {
                hintEl.textContent = 'PREVIEW UNAVAILABLE · PLEASE TRY AGAIN LATER';
            }
        });
    }

    // ── Card strip ──
    const bpBody = overlay.querySelector('.bpp-body');
    bpBody.addEventListener('wheel', e => {
        e.preventDefault(); bpBody.scrollLeft += e.deltaX + e.deltaY;
    }, { passive: false });

function renderAll() {
    const grid = document.getElementById('bpp-grid');
    if (!grid) return;

    const bpLvlNow = getBPLevel(saveData);
    const claimed  = getClaimedLevels(saveData);
    const totalPages = Math.ceil(TOTAL_LEVELS / 10);
    const RARITY_ORDER = ['common', 'uncommon', 'rare', 'epic', 'legendary', 'void'];

    function primaryItem(r) {
        return r.items.slice().sort(
            (a, b) => RARITY_ORDER.indexOf(b.rarity) - RARITY_ORDER.indexOf(a.rarity)
        )[0];
    }

    if (!selectedLevel) {
        const autoSelect = REWARDS.find(r => r.level === bpLvlNow + 1) || REWARDS[REWARDS.length - 1];
        if (autoSelect) { selectedLevel = autoSelect.level; setPreview(primaryItem(autoSelect)); }
    }

    const pageRewards = REWARDS.slice(currentPage * 10, currentPage * 10 + 10);

    const SONG_IMAGES = {
        voidhopffa:    ASSET_URLS.preview_song_ffa,
        voidhop_menu:  ASSET_URLS.preview_song_menu,
        voidhop_theme: ASSET_URLS.preview_song_first,
    };
    const TYPE_FALLBACK_IMAGES = {
        coins:     ASSET_URLS.preview_bp_coin,
        fragments: ASSET_URLS.preview_bp_fragment,
    };

    const cardsHtml = pageRewards.map(r => {
        const prime       = primaryItem(r);
        const rc          = RARITY_COLORS[prime.rarity] || RARITY_COLORS.common;
        const isClaimed   = claimed.includes(r.level);
        const isLocked    = r.level > bpLvlNow;
        const isMilestone = [10, 20, 25, 30, 40, 50].includes(r.level);
        const isActive    = r.level === selectedLevel;
        const statusText  = isClaimed ? '✓ CLAIMED' : isLocked ? '🔒' : '✓';
        const borderColor = isLocked && !isActive ? 'rgba(68,51,102,0.4)' : rc.color + '66';

const skinDef = (prime.type === 'ball_skin' || prime.type === 'ball_skin_badge')
            && typeof SKINS !== 'undefined' ? SKINS.getBallSkin(prime.itemId) : null;

        const SONG_CARD_IMAGES = {
            voidhopffa:    ASSET_URLS.preview_song_ffa,
            voidhop_menu:  ASSET_URLS.preview_song_menu,
            voidhop_theme: ASSET_URLS.preview_song_first,
        };

        let imgUrl = null;
        if (skinDef && skinDef.shopImage) {
            imgUrl = skinDef.shopImage;
        } else if (prime.type === 'menu_song') {
            imgUrl = SONG_CARD_IMAGES[prime.itemId] || null;
        } else if (prime.type === 'coins') {
            imgUrl = ASSET_URLS.preview_bp_coin;
        } else if (prime.type === 'fragments') {
            imgUrl = ASSET_URLS.preview_bp_fragment;
        } else if (prime.type === 'tile_bundle') {
            const b = typeof SKINS !== 'undefined' ? SKINS.getTileBundle(prime.itemId) : null;
            imgUrl = b && b.shopImage ? b.shopImage : null;
        }

        const emoji   = TYPE_EMOJI[prime.type] || '📦';
        const imgHtml = imgUrl
            ? `<img src="${VoidUI.esc(imgUrl)}" alt="">` : emoji;
        const multiTag = r.items.length > 1
            ? `<div class="bpp-card-multi">×${r.items.length}</div>`
            : '';

        return `
            <div class="bpp-card vh-card ${isMilestone ? 'milestone' : ''} ${isClaimed ? 'claimed' : isLocked ? 'locked' : ''} ${isActive ? 'active-card' : ''}"
                 data-level="${r.level}" tabindex="0" data-actionable="true"
                 aria-label="Tier ${r.level} — ${VoidUI.esc(statusText)}"
                 style="--bpc-color:${isLocked ? '#443366' : rc.color};--bpc-glow:${rc.glow};--bpc-border:${borderColor};">
                <div class="bpp-card-tier">TIER ${r.level}</div>
                <div class="bpp-card-thumb">${imgHtml}${multiTag}</div>
                <div class="bpp-card-status">${statusText}</div>
            </div>
        `;
    }).join('');

    grid.innerHTML = `
        <button type="button" class="bpp-nav-arrow ${currentPage === 0 ? 'hidden' : ''}" id="bpp-prev-arrow" aria-label="Previous page">
            <span class="bpp-nav-icon">‹</span>
            <span class="bpp-nav-label">PREV</span>
        </button>
        <div id="bpp-cards-row" class="bpp-cards-row">
            ${cardsHtml}
        </div>
        <button type="button" class="bpp-nav-arrow ${currentPage >= totalPages - 1 ? 'hidden' : ''}" id="bpp-next-arrow" aria-label="Next page">
            <span class="bpp-nav-icon">›</span>
            <span class="bpp-nav-label">NEXT</span>
        </button>
    `;

    grid.querySelectorAll('.bpp-card').forEach(card => {
        card.onclick = e => {
            if (e.target.classList.contains('bpp-debug-btn')) return;
            const lvl = parseInt(card.dataset.level);
            const reward = REWARDS.find(r => r.level === lvl);
            if (!reward) return;
            selectedLevel = lvl;
            grid.querySelectorAll('.bpp-card').forEach(c => c.classList.remove('active-card'));
            card.classList.add('active-card');
            setPreview(primaryItem(reward));
        };
    });

    document.getElementById('bpp-prev-arrow').onclick = () => { currentPage--; renderAll(); };
    document.getElementById('bpp-next-arrow').onclick = () => { currentPage++; renderAll(); };
    VoidUI.enhanceClickables(grid);
}
renderAll();
}

    return {
        REWARDS,
        TOTAL_LEVELS,
        getBPLevel,
        getClaimedLevels,
        setBPLevel,
        checkLevelReward,
        showPanel,
        showPendingRewards,
    };
})();
window.BattlePass = BattlePass;