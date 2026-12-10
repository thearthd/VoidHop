// inventory.js - VoidHop Inventory & Equip System
// Skin definitions live exclusively in skins.js — inventory.js reads from SKINS at runtime.
const InventorySystem = (() => {

    // ─── Rarity Config ─────────────────────────────────────────────────────────
// ─── Rarity Config ─────────────────────────────────────────────────────────
    const RARITY = VOIDHOP.RARITY;
    // ─── Item Catalogue (derived from SKINS at runtime) ────────────────────────
    // Ball skins get type:'ball_skin'; platform skins get their type from the
    // PLATFORM_SKINS key. This is the single source of truth — edit skins.js only.
    function _buildCatalogue() {
        const items = [];

        // Ball skins
        SKINS.getAllBallSkins().forEach(s => {
            items.push({
                id:       s.id,
                name:     s.name,
                type:     'ball_skin',
                rarity:   s.rarity   || 'common',
                source:   s.source   || (s.owned ? 'default' : 'shop'),
                unlockTier: s.unlockTier || null,
                desc:     s.desc     || '',
                skinUrl:  s.model    || null,
                ringModel: s.ringModel || null,
                shopImage: s.shopImage || null,
            });
        });

        // Platform skins — keyed by their type string in PLATFORM_SKINS
        const platSkins = SKINS.getAllPlatformSkins();
        Object.entries(platSkins).forEach(([type, skins]) => {
            skins.forEach(s => {
                items.push({
                    id:        s.id,
                    name:      s.name,
                    type:      type,
                    rarity:    s.rarity   || 'common',
                    source:    s.source   || (s.owned ? 'default' : 'shop'),
                    unlockTier: s.unlockTier || null,
                    desc:      s.desc     || '',
                    tileUrl:   s.tileUrl  || null,
                    tileColor: s.tileColor || null,
                });
            });
        });

        return items;
    }

    // Lazily built once on first access so SKINS is guaranteed to be loaded
    let _catalogue = null;
    function _getCatalogue() {
        if (!_catalogue) _catalogue = _buildCatalogue();
        return _catalogue;
    }

    // ─── Category definitions ───────────────────────────────────────────────────
    const CATEGORIES = [
        { id: 'balls',  label: '🔮 BALLS',  types: ['ball_skin'] },
        { id: 'tiles',  label: '🟪 TILES',  types: ['platform_skin', 'platform2_skin', 'coin_platform_skin', 'powerup_platform_skin'] },
        { id: 'badges', label: '🏆 BADGES', types: ['badge'] },
        { id: 'songs', label: '🎵 SONGS', types: ['menu_song'] },
    ];

    const TILE_SECTION_LABELS = {
        platform_skin:          'Platform 1',
        platform2_skin:         'Platform 2',
        coin_platform_skin:     '3-Coin Platform',
        powerup_platform_skin:  'Powerup Platform',
    };

    function getCatalogue() { return _getCatalogue(); }
    function getRarity()    { return RARITY; }

function _getOwned(saveData) {
    return [
        ...(saveData.ownedBalls        || []),
        ...(saveData.ownedTileBundles  || []),
        ...(saveData.ownedBadges       || []),
        ...(saveData.ownedSongs        || []),
    ];
}

function owns(saveData, itemId) {
    return _getOwned(saveData).includes(itemId);
}

function showGrantedPopup(itemId) {
    _showGrantPopup(itemId);
}

function _showGrantPopup(itemId) {
    const bundle = (typeof SKINS !== 'undefined') && SKINS.getTileBundle(itemId);
    const item = bundle
        ? { name: bundle.name, rarity: bundle.rarity, desc: bundle.desc }
        : _getCatalogue().find(i => i.id === itemId);
    if (!item) return;
    const r = RARITY[item.rarity] || RARITY.common;
    const popup = document.createElement('div');
    popup.className = 'unlock-popup';
    popup.setAttribute('role', 'status');
    popup.setAttribute('aria-live', 'polite');
    popup.style.setProperty('--item-color', r.color);
    popup.style.setProperty('--item-glow', r.glow);
    popup.innerHTML = `
        <div class="unlock-kicker">📦 ${bundle ? 'BUNDLE' : 'ITEM'} UNLOCKED</div>
        <div class="unlock-name">${VoidUI.esc(item.name)}</div>
        <div class="unlock-desc">${VoidUI.esc(item.desc || '')}</div>
        <div class="unlock-rarity">${VoidUI.esc(r.label)}</div>
    `;
    document.body.appendChild(popup);
    setTimeout(() => {
        popup.style.transition = 'opacity 0.5s';
        popup.style.opacity = '0';
        setTimeout(() => popup.remove(), 500);
    }, 3200);
}

function equip(saveData, itemId) {
    if (!owns(saveData, itemId)) return false;

    const bundle = (typeof SKINS !== 'undefined') && SKINS.getTileBundle(itemId);
    if (bundle) {
        SaveData.setEquipped(saveData, 'platform_bundle', itemId);
        SaveData.save(saveData);
        return true;
    }

    if (typeof SKINS !== 'undefined' && SKINS.getMenuSong(itemId)) {
        SaveData.setEquipped(saveData, 'menu_song', itemId);
        SaveData.save(saveData);
        return true;
    }

    const item = _getCatalogue().find(i => i.id === itemId);
    if (!item) return false;

    SaveData.setEquipped(saveData, item.type, itemId);
    if (item.type === 'ball_skin') saveData.equippedSkin = itemId;
    SaveData.save(saveData);
    return true;
}

async function _completeInventoryEquip(saveData, itemId, onEquipCallback, onBeforeEquipCallback, onRefresh, afterEquip) {
    try {
        if (!owns(saveData, itemId)) return false;
        if (typeof onBeforeEquipCallback === 'function') {
            const ready = await onBeforeEquipCallback(itemId);
            if (ready === false) {
                if (window.VoidUI?.toast) VoidUI.toast('Item was not equipped', {
                    detail: 'Required files could not be loaded. Your previous equipment was kept.',
                    tone: 'warning', icon: '⚠'
                });
                return false;
            }
        }

        if (!equip(saveData, itemId)) return false;
        if (typeof afterEquip === 'function') afterEquip();
        if (typeof onEquipCallback === 'function') {
            Promise.resolve().then(() => onEquipCallback(itemId)).catch(error => {
                console.warn('[Inventory] Equipment was applied locally, but its follow-up action failed:', error);
            });
        }
        if (typeof onRefresh === 'function') onRefresh();
        return true;
    } catch (error) {
        console.warn('[Inventory] Equipment was not changed because its required files failed:', error);
        if (window.VoidUI?.toast) VoidUI.toast('Item was not equipped', {
            detail: 'A required model or sound could not be loaded after several attempts. Your previous equipment was kept. Try again later.',
            tone: 'danger', icon: '⚠'
        });
        return false;
    }
}

    function getEquipped(saveData, type) {
        if (!saveData.equipped) return null;
        return saveData.equipped[type] || null;
    }

function getTileSkinUrl(saveData, type) {
    const typeToSlot = {
        platform_skin:         'platform',
        platform2_skin:        'platform2',
        coin_platform_skin:    'coinPlatform',
        powerup_platform_skin: 'powerupPlatform',
    };
    const bundleId = (saveData.equipped && saveData.equipped['platform_bundle'])
        || SKINS.getDefaultEquipped()['platform_bundle'];
    const bundle = SKINS.getTileBundle(bundleId);
    const slot = typeToSlot[type];
    return (bundle && slot && bundle.tiles[slot] && bundle.tiles[slot].tileUrl) || null;
}

function getTileSkinColor(saveData, type) {
    const typeToSlot = {
        platform_skin:         'platform',
        platform2_skin:        'platform2',
        coin_platform_skin:    'coinPlatform',
        powerup_platform_skin: 'powerupPlatform',
    };
    const bundleId = (saveData.equipped && saveData.equipped['platform_bundle'])
        || SKINS.getDefaultEquipped()['platform_bundle'];
    const bundle = SKINS.getTileBundle(bundleId);
    const slot = typeToSlot[type];
    return (bundle && slot && bundle.tiles[slot] && bundle.tiles[slot].tileColor) || null;
}
    // ─── UI Panel ──────────────────────────────────────────────────────────────
function showPanel(saveData, onEquipCallback, liveRunData, onBeforeEquipCallback) {
        let activeCategory = 'balls';
        let searchStr = '';
        const ownedCount = _getOwned(saveData).filter(id => !id.includes('__')).length;
        const panel = VoidUI.openMenuPanel({
            id: 'inventory-panel-overlay',
            title: 'INVENTORY',
            subtitle: `${ownedCount} ITEM${ownedCount !== 1 ? 'S' : ''} OWNED`,
            icon: '🎒',
            size: 'lg',
            panelClass: 'vh-menu-panel--inventory',
            headerRight: VoidUI.searchInput('inv-search-input', 'Search items…', 'Search inventory items'),
            tabs: CATEGORIES.map(cat => ({ key: cat.id, label: cat.label, active: cat.id === activeCategory })),
            tabsClass: 'vh-tabs',
            tabClass: 'vh-tab',
            tabActiveClass: 'is-active',
            tabDataAttribute: 'data-cat',
            tabsLabel: 'Inventory categories',
            bodyId: 'inv-body',
            bodyClass: 'inv-body',
            body: '',
            footer: VoidUI.button('BADGES', { variant: 'secondary', icon: '🏆', attrs: 'id="inv-badges-btn"' }),
            closeText: 'CLOSE',
            closePlacement: 'footer',
        });
        if (!panel) return;
        const { overlay, close } = panel;
        overlay.querySelector('#inv-badges-btn').onclick = () => {
            close();
            AchievementSystem.showPanel(saveData, liveRunData || null);
        };
        overlay.querySelector('.vh-tabs').addEventListener('click', event => {
            const tab = event.target.closest('[data-cat]');
            if (!tab) return;
            activeCategory = tab.dataset.cat;
            overlay.querySelectorAll('[data-cat]').forEach(button => {
                const active = button.dataset.cat === activeCategory;
                button.classList.toggle('is-active', active);
                button.setAttribute('aria-selected', String(active));
            });
            renderBody();
        });
        overlay.querySelector('#inv-search-input').addEventListener('input', event => {
            searchStr = event.target.value;
            renderBody();
        });
        function renderBody() {
            renderInventoryBody(saveData, activeCategory, searchStr, onEquipCallback, renderBody, onBeforeEquipCallback);
        }
        renderBody();
    }

    function renderInventoryBody(saveData, categoryId, searchStr, onEquipCallback, onRefresh, onBeforeEquipCallback) {
        const body = document.getElementById('inv-body');
        if (!body) return;

        const cat = CATEGORIES.find(c => c.id === categoryId);
        if (!cat) return;

        const owned = _getOwned(saveData);
        const equipped = saveData.equipped || {};
        const search = searchStr.toLowerCase();
        const catalogue = _getCatalogue();

        if (categoryId === 'badges') {
            const earnedBadges = [...new Set([...(saveData.unlockedBadges || []), ...(saveData.ownedBadges || [])])].filter(id => id);
            if (!earnedBadges.length) {
                body.innerHTML = `<div class="inv-empty">NO BADGES EARNED YET<br><br><span class="inv-empty-hint">Complete achievements to earn badges</span></div>`;
            } else {
                const allBadges = (typeof AchievementSystem !== 'undefined' && AchievementSystem.getBadges)
                    ? AchievementSystem.getBadges()
                    : [];
                const badgeRarity = (typeof AchievementSystem !== 'undefined' && AchievementSystem.getRarity)
                    ? AchievementSystem.getRarity()
                    : RARITY;
                body.innerHTML = `<div class="inv-grid">${earnedBadges.map(id => {
                    const badge = allBadges.find(b => b.id === id);
                    const r = badgeRarity[(badge && badge.rarity) || 'legendary'] || badgeRarity.legendary;
                    const icon = (badge && badge.icon) ? badge.icon : '🏆';
                    const label = (badge && badge.label) ? badge.label : id;
                    const desc  = (badge && badge.desc)  ? badge.desc  : '';
                    return `
                    <div class="inv-card" style="--item-color:${r.color};--item-glow:${r.glow};--item-border:${r.border}">
                        <div class="inv-icon">${icon}</div>
                        <div class="inv-item-name">${VoidUI.esc(label)}</div>
                        <div class="inv-item-rarity">${VoidUI.esc(r.label || 'Badge')}</div>
                        ${desc ? `<div class="inv-item-desc">${VoidUI.esc(desc)}</div>` : ''}
                    </div>`;
                }).join('')}</div>`;
            }
            return;
        }

        if (categoryId === 'balls') {
            const items = catalogue.filter(item =>
                item.type === 'ball_skin' && owned.includes(item.id) &&
                (!search || item.name.toLowerCase().includes(search) || (item.desc||'').toLowerCase().includes(search))
            );
            body.innerHTML = `<div class="inv-grid" id="inv-grid-balls"></div>`;
            const grid = body.querySelector('#inv-grid-balls');
            grid.innerHTML = items.length
                ? items.map(item => _cardHTML(item, equipped)).join('')
                : `<div class="inv-empty inv-empty--wide">NO BALLS FOUND</div>`;
            _attachEquipHandlers(grid, saveData, onEquipCallback, onRefresh, onBeforeEquipCallback);
            return;
        }

        if (categoryId === 'tiles') {
            const bundles = SKINS.getAllTileBundles();
            const ownedBundles = bundles.filter(b => {
                // A bundle is owned if the player owns any of its slot ids or the bundle id itself
                return owned.includes(b.id) ||
                    Object.keys(b.tiles).some(slot => owned.includes(b.id + '__' + slot));
            });
            const filtered = ownedBundles.filter(b =>
                !search || b.name.toLowerCase().includes(search) || (b.desc||'').toLowerCase().includes(search)
            );
            body.innerHTML = filtered.length
                ? `<div class="inv-grid" id="inv-grid-tiles"></div>`
                : `<div class="inv-empty inv-empty--padded">NO TILE BUNDLES OWNED</div>`;
            if (filtered.length) {
                const grid = body.querySelector('#inv-grid-tiles');
                grid.innerHTML = filtered.map(bundle => _bundleCardHTML(bundle, equipped)).join('');
                _attachBundleEquipHandlers(grid, saveData, onEquipCallback, onRefresh, onBeforeEquipCallback);
            }
            return;
        }

if (categoryId === 'songs') {
    const allSongs = (typeof SKINS !== 'undefined') ? SKINS.getAllMenuSongs() : [];
    const ownedSongs = saveData.ownedSongs || ['voidhopmenusong1'];
    const filtered = allSongs.filter(s =>
        ownedSongs.includes(s.id) &&
        (!search || s.name.toLowerCase().includes(search) || (s.desc||'').toLowerCase().includes(search))
    );
    const equippedSong = (saveData.equipped && saveData.equipped['menu_song']) || 'voidhopmenusong1';
    const RARITY_COLS = Object.fromEntries(Object.entries(VOIDHOP.RARITY).map(([k, v]) => [k, v.color]));
        body.innerHTML = filtered.length
        ? `<div class="inv-grid" id="inv-grid-songs"></div>`
        : `<div class="inv-empty">NO SONGS OWNED</div>`;
    if (filtered.length) {
        const grid = body.querySelector('#inv-grid-songs');
        const r = InventorySystem.getRarity ? InventorySystem.getRarity() : {};
        grid.innerHTML = filtered.map(song => {
            const isEquipped = equippedSong === song.id;
            const rc = RARITY_COLS[song.rarity] || '#aaaaaa';
            return `
                <div class="inv-card vh-card ${isEquipped ? 'equipped-card' : ''}"
                     style="--item-color:${rc};--item-glow:rgba(150,80,255,0.3);--item-border:${rc}66"
                     tabindex="0" data-actionable="true" aria-label="Preview ${VoidUI.esc(song.name)}"
                     data-song="${song.id}">
                    <div class="inv-icon inv-icon--song" style="${song.image ? `background:url(${song.image}) center/cover no-repeat` : ''}">
                        ${song.image ? '' : '🎵'}
                    </div>
                    <div class="inv-item-name">${VoidUI.esc(song.name)}</div>
                    <div class="inv-item-rarity">${VoidUI.esc(song.rarity)}</div>
                    <button type="button" class="inv-equip-btn ${isEquipped ? 'equipped-btn' : ''}" data-song="${song.id}">
                        ${isEquipped ? '\u2713 EQUIPPED' : 'EQUIP'}
                    </button>
                </div>
            `;
        }).join('');
        grid.querySelectorAll('.inv-card[data-song]').forEach(card => {
            card.onclick = () => {
                const song = allSongs.find(entry => entry.id === card.dataset.song);
                if (!song) return;
                try {
                    SkinViewer.openFullscreen({ ...song, type: 'menu_song' });
                } catch (error) {
                    console.warn('[Inventory] Could not open song preview:', error);
                    window.VoidUI?.toast?.('Preview could not open', {
                        detail: 'The song artwork could not be loaded. Please try again later.',
                        tone: 'warning', icon: '⚠'
                    });
                }
            };
        });
        grid.querySelectorAll('.inv-equip-btn[data-song]').forEach(btn => {
            btn.onclick = async e => {
                e.stopPropagation();
                if (btn.disabled) return;
                btn.disabled = true;
                const songId = btn.dataset.song;
                await _completeInventoryEquip(
                    saveData, songId, onEquipCallback, onBeforeEquipCallback, onRefresh,
                    () => window._voidhopAudio?.playMenuMusic(saveData)
                );
                btn.disabled = false;
            };
        });
        VoidUI.enhanceClickables(grid);
    }
    return;
}
    }

function _bundleCardHTML(bundle, equipped) {
    const r = RARITY[bundle.rarity] || RARITY.common;

    const defaultEquipped = SKINS.getDefaultEquipped();
    const effectiveEquipped = Object.assign({}, defaultEquipped, equipped);

    // Check against the single bundle key, not four slot keys
    const isEquipped = effectiveEquipped['platform_bundle'] === bundle.id;

    const bg     = bundle.shopImage ? `url('${bundle.shopImage}')` : SKINS.getPreviewBackground(bundle.id);
    const hasImg = !!bundle.shopImage;
    return `
        <div class="inv-card vh-card ${isEquipped ? 'equipped-card' : ''}"
             style="--item-color:${r.color};--item-glow:${r.glow};--item-border:${r.border}"
             tabindex="0" data-actionable="true" aria-label="Preview ${VoidUI.esc(bundle.name)}"
             data-bundle="${bundle.id}">
            <div class="inv-icon inv-icon--image" style="background-image:${bg}"></div>
            <div class="inv-item-name">${VoidUI.esc(bundle.name)}</div>
            <div class="inv-item-rarity">${r.label}</div>
            <button type="button" class="inv-equip-btn ${isEquipped ? 'equipped-btn' : ''}" data-bundle="${bundle.id}">
                ${isEquipped ? '\u2713 EQUIPPED' : 'EQUIP'}
            </button>
        </div>
    `;
}
function _attachBundleEquipHandlers(grid, saveData, onEquipCallback, onRefresh, onBeforeEquipCallback) {
    if (!grid) return;
    grid.querySelectorAll('.inv-card[data-bundle]').forEach(card => {
        card.onclick = () => {
            const bundle = SKINS.getTileBundle(card.dataset.bundle);
            if (bundle) {
                try { SkinViewer.openFullscreen(bundle); }
                catch (error) {
                    console.warn('[Inventory] Could not open platform preview:', error);
                    if (window.VoidUI?.toast) VoidUI.toast('Preview could not open', {
                        detail: 'Required platform models could not be loaded. Please try again later.',
                        tone: 'warning', icon: '⚠'
                    });
                }
            }
        };
        const btn = card.querySelector('.inv-equip-btn[data-bundle]');
        if (btn) {
            btn.onclick = async e => {
                e.stopPropagation();
                if (btn.disabled) return;
                btn.disabled = true;
                await _completeInventoryEquip(saveData, btn.dataset.bundle, onEquipCallback, onBeforeEquipCallback, onRefresh);
                btn.disabled = false;
            };
        }
    });
    VoidUI.enhanceClickables(grid);
}

    function _cardHTML(item, equipped) {
        const r = RARITY[item.rarity] || RARITY.common;
        const isEquipped = equipped[item.type] === item.id;

        let previewHTML;
        const bg     = SKINS.getPreviewBackground(item.id);
        previewHTML = `<div class="inv-icon inv-icon--image" style="background-image:${bg}"></div>`;

        return `
            <div class="inv-card vh-card ${isEquipped ? 'equipped-card' : ''}"
                 style="--item-color:${r.color};--item-glow:${r.glow};--item-border:${r.border}"
                 tabindex="0" data-actionable="true" aria-label="Preview ${VoidUI.esc(item.name)}"
                 data-item="${item.id}">
                ${previewHTML}
                <div class="inv-item-name">${item.name}</div>
                <div class="inv-item-rarity">${r.label}</div>
                <button type="button" class="inv-equip-btn ${isEquipped ? 'equipped-btn' : ''}" data-item="${item.id}">
                    ${isEquipped ? '\u2713 EQUIPPED' : 'EQUIP'}
                </button>
            </div>
        `;
    }

function _attachEquipHandlers(grid, saveData, onEquipCallback, onRefresh, onBeforeEquipCallback) {
    if (!grid) return;
    grid.querySelectorAll('.inv-card[data-item]').forEach(card => {
        card.onclick = () => {
            const item = _getCatalogue().find(i => i.id === card.dataset.item);
            if (item) {
                try { SkinViewer.openFullscreen({ ...item, type: 'ball_skin', model: item.skinUrl, ringModel: item.ringModel }); }
                catch (error) {
                    console.warn('[Inventory] Could not open ball preview:', error);
                    if (window.VoidUI?.toast) VoidUI.toast('Preview could not open', {
                        detail: 'Required model files could not be loaded. Please try again later.',
                        tone: 'warning', icon: '⚠'
                    });
                }
            }
        };
        const btn = card.querySelector('.inv-equip-btn[data-item]');
        if (btn) {
            btn.onclick = async e => {
                e.stopPropagation();
                if (btn.disabled) return;
                btn.disabled = true;
                await _completeInventoryEquip(saveData, btn.dataset.item, onEquipCallback, onBeforeEquipCallback, onRefresh);
                btn.disabled = false;
            };
        }
    });
    VoidUI.enhanceClickables(grid);
}

return {
        getCatalogue,
        getRarity,
        owns,
        showGrantedPopup,
        equip,
        getEquipped,
        getTileSkinUrl,
        getTileSkinColor,
        showPanel,
    };
})();
window.InventorySystem = InventorySystem;