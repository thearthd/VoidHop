// Shop - Cosmetic skin shop with 3D viewer
class Shop {
    static activeInstance = null;

    static closeAll() {
        if (Shop.activeInstance) Shop.activeInstance.hide();
        if (window.SkinViewer?.closeFullscreen) SkinViewer.closeFullscreen();
    }

    constructor(app, saveData, onBack, onEquip) {
        Shop.activeInstance = this;
        this.app = app;
        this.saveData = saveData;
        this.onBack = onBack;
        this.onEquip = onEquip;

        this._el = null;
        this._panel = null;
        this._viewerApp = null;
        this._viewerCanvas = null;
        this._previewEntity = null;
        this._previewPivot = null;
        this._isDragging = false;
        this._lastMouseX = 0;
        this._lastMouseY = 0;
        this._rotY = 0;
        this._rotX = 0;
        this._zoom = 3.5;
        this._viewerCamera = null;
        this._viewerBound = null;
        this._selected = null;

        this._thumbApp = null;
        this._thumbCanvas = null;
        this._thumbCache = {};
        this._purchaseInFlight = new Set();
    }

// ─── Fixed shop display data ─────────────────────────────────────────────
    // Prices are compiled into the game and independently enforced by the
    // purchase Edge Function. The old public Storage JSON is not a trusted
    // source of prices and is no longer fetched.
    async _ensureCatalogLoaded() {
        return true;
    }

    _preloadShopPreviews(onProgress) {
        if (Shop._previewWarmPromise) {
            return Shop._previewWarmPromise.then(results => {
                if (typeof onProgress === 'function') onProgress(1, 'SHOP PREVIEWS READY');
                return results;
            });
        }
        const urls = Object.entries(ASSET_URLS)
            .filter(([key]) => key.startsWith('preview_'))
            .map(([, url]) => url);
        // Storefront artwork is fetched only when the player enters the shop.
        Shop._previewWarmPromise = VoidHopResourceCache.preloadImages(urls, onProgress)
            .catch(error => {
                Shop._previewWarmPromise = null; // allow an explicit retry on the next visit
                console.warn('[Shop] Required preview artwork failed after retries:', error);
                throw error;
            });
        return Shop._previewWarmPromise;
    }

async show() {
        await this._ensureCatalogLoaded();
        await LoadingScreen.runSection(
            'OPENING THE VOID SHOP',
            'LOADING COSMETIC ARTWORK',
            progress => this._preloadShopPreviews((value, status) => progress(value, status || 'LOADING SHOP PREVIEWS'))
        );

        this._panel = VoidUI.openMenuPanel({
            id: 'shop-overlay', title: 'VOID SHOP', subtitle: 'CHOOSE WISELY',
            icon: '◈', size: 'full', panelClass: 'vh-menu-panel--shop', bodyClass: 'shop-menu-body',
            headerRight: `<div class="shop-menu-tools">
                <div class="shop-wallet"><div class="shop-coins">⬡ <span id="shop-coin-count">${Number(this.saveData.coins || 0).toLocaleString()}</span></div>
                <div class="shop-coins shop-coins--fragments">◈ <span id="shop-fragment-count">${Number(this.saveData.fragments || 0).toLocaleString()}</span></div></div>
                ${VoidUI.searchInput('shop-search', 'Search cosmetics…', 'Search shop cosmetics')}
            </div>`, 
            tabs: [
                { key: 'balls', label: '⚽ BALLS', active: true },
                { key: 'tiles', label: '🟪 TILES' },
                { key: 'songs', label: '🎵 SONGS' },
            ],
            tabsClass: 'vh-tabs', tabClass: 'vh-tab shop-cat-btn', tabActiveClass: 'is-active',
            tabDataAttribute: 'data-cat', tabsLabel: 'Shop categories',
            body: `<div class="shop-body">
                <div class="shop-grid" id="skin-grid" aria-live="polite"></div>
                <div class="shop-viewer" id="skin-viewer"><div class="viewer-panel">
                    <canvas id="viewer-canvas" aria-label="3D item preview"></canvas>
                    <button type="button" id="viewer-fs-btn" aria-label="Open full viewer" title="Open full viewer">⤢</button>
                    <div class="viewer-info" id="viewer-info" aria-live="polite">
                        <div class="viewer-name" id="viewer-name">SELECT A SKIN</div>
                        <div class="viewer-price" id="viewer-price"></div>
                        <div class="viewer-hint">Drag to rotate & Scroll to zoom</div>
                    </div>
                    <div class="shop-actions"><button type="button" class="btn btn-primary" id="buy-btn" hidden>BUY</button>
                        <div class="equipped-badge" id="equipped-badge" hidden>✓ EQUIPPED</div>
                        <div class="equip-hint" id="equip-hint" hidden>🎒 Go to <strong>Inventory</strong> to equip</div>
                    </div>
                </div></div>
            </div>`,
            closeText: '← BACK', closePlacement: 'footer', closeOnBackdrop: false,
            onClose: () => this._cleanupShopResources(),
        });
        if (!this._panel) return;
        this._el = this._panel.overlay;
        this._el.querySelector('[data-vh-menu-close]')?.focus({ preventScroll: true });
        this._el.querySelector('#viewer-fs-btn').onclick = () => {
            if (this._selected) this._openFullViewer(this._selected);
        };

        this._currentCategory = 'balls';
        this._shopSearch = '';
        this._el.querySelectorAll('.shop-cat-btn').forEach(btn => {
            btn.onclick = () => {
                this._el.querySelectorAll('.shop-cat-btn').forEach(b => {
                    b.classList.remove('is-active');
                    b.setAttribute('aria-selected', 'false');
                });
                btn.classList.add('is-active');
                btn.setAttribute('aria-selected', 'true');
                this._currentCategory = btn.dataset.cat;
                this._selected = null;
                if (this._viewer) this._viewer.clear(); // ← clears canvas + switcher
                this._buildGrid();
            };
        });

        const searchInput = document.getElementById('shop-search');
        if (searchInput) {
            searchInput.oninput = (e) => {
                this._shopSearch = e.target.value.toLowerCase();
                this._buildGrid();
            };
        }

        this._buildGrid();
        this._setupViewer();
    }

_getTileItems() {
    return (typeof SKINS !== 'undefined') ? SKINS.getShopTileBundles() : [];
}

_formatPrice(item) {
    const amount = Math.max(0, Number(item?.price) || 0).toLocaleString();
    const fragments = item?.currency === 'fragments';
    return `${fragments ? '◈' : '⬡'} ${amount} ${fragments ? 'Fragments' : 'Void Coins'}`;
}

    _buildGrid() {
        const grid = document.getElementById('skin-grid');
        if (!grid) return;
        grid.innerHTML = '';

        const cat = this._currentCategory || 'balls';

        if (cat === 'balls') {
            // Use SKINS registry (excludes default ball + battle-pass skins).
            // Falls back to VOIDHOP.SHOP.SKINS for legacy compatibility.
            const skins = SKINS.getShopBallSkins();
            if (!skins.length) {
                grid.innerHTML = `<div class="shop-empty">No skins available yet.</div>`;
                return;
            }
const RARITY_COLS = Object.fromEntries(Object.entries(VOIDHOP.RARITY).map(([k, v]) => [k, v.color]));            skins.forEach(skin => {
const owned = (this.saveData.ownedBalls || []).includes(skin.id)
           || (window.InventorySystem && InventorySystem.owns(this.saveData, skin.id));
const equipped = (this.saveData.equipped?.ball_skin || this.saveData.equippedSkin) === skin.id;
                const rc = RARITY_COLS[skin.rarity] || '#aaaaaa';
                const card = document.createElement('div');
                card.className = 'skin-card vh-card' + (equipped ? ' equipped' : '') + (owned ? ' owned' : '');
                card.tabIndex = 0;
                card.dataset.actionable = 'true';
                card.setAttribute('role', 'button');
                card.setAttribute('aria-label', `${VoidUI.esc(skin.name)} — ${equipped ? 'equipped' : owned ? 'owned' : this._formatPrice(skin)}`);
                card.style.setProperty('--item-color', rc);
                card.innerHTML = `
                ${owned || equipped ? '<div class="skin-ribbon">Owned</div>' : ''}
                    <div class="skin-preview-icon">
                        <div class="skin-orb" style="background: ${this._skinColor(skin.id)}"></div>
                    </div>
                    <div class="skin-name">${VoidUI.esc(skin.name)}</div>
                    <div class="skin-rarity">${VoidUI.esc(skin.rarity || '')}</div>
                    <div class="skin-status ${owned || equipped ? 'skin-status--owned' : ''}">
                        ${equipped ? '✓ EQUIPPED' : owned ? 'OWNED' : this._formatPrice(skin)}
                    </div>
                `;
                card.onclick = () => this._selectSkin(skin, owned, equipped);
                grid.appendChild(card);
                const orbEl = card.querySelector('.skin-orb');
                this._renderOrbThumbnail(skin, orbEl);
            });
} else if (cat === 'tiles') {
    const bundles = this._getTileItems();
const RARITY_COLS = Object.fromEntries(Object.entries(VOIDHOP.RARITY).map(([k, v]) => [k, v.color]));
    if (!bundles.length) {
        grid.innerHTML = `<div class="shop-empty">No tile bundles available.</div>`;
        return;
    }
    bundles.forEach(bundle => {
        // In the bundles.forEach card rendering (around line 682):
const owned = (this.saveData.ownedTileBundles || []).includes(bundle.id);
        const rc = RARITY_COLS[bundle.rarity] || '#aaaaaa';
        const card = document.createElement('div');
        card.className = 'skin-card vh-card' + (owned ? ' owned' : '');
        card.tabIndex = 0;
        card.dataset.actionable = 'true';
        card.setAttribute('role', 'button');
        card.setAttribute('aria-label', `${VoidUI.esc(bundle.name)} — ${owned ? 'owned' : this._formatPrice(bundle)}`);
        card.style.setProperty('--item-color', rc);
        card.innerHTML = `
            ${owned ? '<div class="skin-ribbon">Owned</div>' : ''}
            <div class="skin-preview-icon">
                <div class="skin-orb skin-orb--tile" id="tile-orb-${bundle.id}"
                    style="background: ${bundle.shopImage ? `url(${bundle.shopImage}) center/cover no-repeat` : 'var(--vh-surface-3)'}">
                    ${bundle.shopImage ? '' : '🟪'}
                </div>
            </div>
            <div class="skin-name">${VoidUI.esc(bundle.name)}</div>
            <div class="skin-rarity">${VoidUI.esc(bundle.rarity)}</div>
            <div class="skin-status ${owned ? 'skin-status--owned' : ''}">
                ${owned ? '✓ OWNED' : this._formatPrice(bundle)}
            </div>
        `;
card.onclick = () => {
    const nameEl    = document.getElementById('viewer-name');
    const priceEl   = document.getElementById('viewer-price');
    const buyBtn    = document.getElementById('buy-btn');
    const eqBadge   = document.getElementById('equipped-badge');
    const equipHint = document.getElementById('equip-hint');
    if (nameEl)    nameEl.textContent = bundle.name;
    if (priceEl)   priceEl.textContent = owned ? 'Owned' : this._formatPrice(bundle);
if (buyBtn)    { buyBtn.style.display = owned ? 'none' : 'inline-block'; buyBtn.onclick = () => this._buyItem({ ...bundle, type: 'tile_bundle' }); }
    if (eqBadge)   eqBadge.hidden = true;
    if (equipHint) equipHint.style.display = owned ? 'block' : 'none';
    this._selected = bundle;
    this._currentTileBundle = bundle;

    // Build or refresh platform switcher
    let switcher = document.getElementById('tile-platform-switcher');
    if (!switcher) {
        switcher = document.createElement('div');
        switcher.id = 'tile-platform-switcher';
        switcher.className = 'vh-tabs viewer-switcher';
        const viewerInfo = document.getElementById('viewer-info');
        if (viewerInfo) viewerInfo.appendChild(switcher);
    }

    const platformLabels = [
        { key: 'platform',        label: 'Platform 1' },
        { key: 'platform2',       label: 'Platform 2' },
        { key: 'powerupPlatform', label: 'Powerup Platform' },
        { key: 'coinPlatform',    label: 'Triple Coin Platform' },
    ];

    switcher.innerHTML = '';
    platformLabels.forEach(({ key, label }) => {
        const tileData = bundle.tiles && bundle.tiles[key];
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'vh-tab viewer-switcher-btn';
        btn.textContent = label;
        btn.onclick = (e) => {
            e.stopPropagation();
            switcher.querySelectorAll('button').forEach(b => b.classList.remove('is-active'));
            btn.classList.add('is-active');
            if (tileData && tileData.tileUrl) {
                this._updatePreview({ id: bundle.id + '_' + key, model: tileData.tileUrl });
            } else if (bundle.shopImage) {
                this._updatePreview({ id: bundle.id + '_' + key, shopImage: bundle.shopImage });
            }
        };
        switcher.appendChild(btn);
    });

    // Auto-click Platform 1 to load it immediately
    switcher.querySelectorAll('button')[0]?.click();
};
        grid.appendChild(card);
    });
} else if (cat === 'songs') {
    const songs = (typeof SKINS !== 'undefined') ? SKINS.getShopMenuSongs() : [];
    if (!songs.length) {
        grid.innerHTML = `<div class="shop-empty">No songs available.</div>`;
        return;
    }
const RARITY_COLS = Object.fromEntries(Object.entries(VOIDHOP.RARITY).map(([k, v]) => [k, v.color]));   
 songs.forEach(song => {
        const owned = (this.saveData.ownedSongs || []).includes(song.id);
        const equipped = (this.saveData.equipped && this.saveData.equipped['menu_song']) === song.id;
        const rc = RARITY_COLS[song.rarity] || '#aaaaaa';
        const card = document.createElement('div');
        card.className = 'skin-card vh-card' + (equipped ? ' equipped' : '') + (owned ? ' owned' : '');
        card.tabIndex = 0;
        card.dataset.actionable = 'true';
        card.setAttribute('role', 'button');
        card.setAttribute('aria-label', `${VoidUI.esc(song.name)} — ${equipped ? 'equipped' : owned ? 'owned' : this._formatPrice(song)}`);
        card.style.setProperty('--item-color', rc);
        card.innerHTML = `
            ${equipped ? '<div class="skin-ribbon">Equipped</div>' : owned ? '<div class="skin-ribbon">Owned</div>' : ''}
            <div class="skin-orb skin-orb--song" style="${song.image ? `background:url(${song.image}) center/cover no-repeat` : ''}">
                ${song.image ? '' : '🎵'}
            </div>
            <div class="skin-name">${VoidUI.esc(song.name)}</div>
            <div class="skin-rarity">${VoidUI.esc(song.rarity || '')}</div>
            <div class="skin-status ${owned || equipped ? 'skin-status--owned' : ''}">
                ${equipped ? '✓ EQUIPPED' : owned ? 'OWNED' : this._formatPrice(song)}
            </div>
        `;
        card.onclick = () => {
            this._selected = { ...song, type: 'menu_song' };
            this._updatePreview(this._selected);
            const nameEl   = document.getElementById('viewer-name');
            const priceEl  = document.getElementById('viewer-price');
            const buyBtn   = document.getElementById('buy-btn');
            const badge    = document.getElementById('equipped-badge');
            const equipHint = document.getElementById('equip-hint');
            if (nameEl)  nameEl.textContent  = song.name;
            if (priceEl) priceEl.textContent = owned ? (equipped ? '● Equipped' : '● Owned') : this._formatPrice(song);
            if (equipped) {
                if (buyBtn)    buyBtn.hidden = true;
                if (badge)     badge.hidden = false;
                if (equipHint) equipHint.hidden = true;
            } else if (owned) {
                if (buyBtn)    buyBtn.hidden = true;
                if (badge)     badge.hidden = true;
                if (equipHint) equipHint.hidden = false;
            } else {
                if (buyBtn) {
                    buyBtn.hidden = false;
                    buyBtn.textContent = 'BUY';
                    buyBtn.onclick = () => this._buyItem({ ...song, type: 'menu_song' });
                }
                if (badge)     badge.hidden = true;
                if (equipHint) equipHint.hidden = true;
            }
        };
        grid.appendChild(card);
    });
}
// After
    VoidUI.enhanceClickables(grid);
    }

async _buyItem(item) {
    if (!item || !item.id) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        this._showMsg('CONNECT TO THE INTERNET TO PURCHASE', '#ff6666');
        return;
    }
    if (this._purchaseInFlight.has(item.id)) return;

    const session = Auth.getSession();
    if (!session) { this._showMsg('Log in to purchase items.', '#ff4444'); return; }

    const buyBtn = document.getElementById('buy-btn');
    this._purchaseInFlight.add(item.id);
    if (buyBtn) { buyBtn.disabled = true; buyBtn.textContent = 'PURCHASING…'; }

    try {
        const res = await fetch(`${SUPABASE_URL}/functions/v1/purchase`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'apikey': SUPABASE_KEY,
                'x-voidhop-client-build': String(VOIDHOP.BUILD_VERSION || 0),
                    'x-voidhop-session': session.token,
            },
            body: JSON.stringify({ itemId: item.id }),
            cache: 'no-store',
        });
        const data = await res.json().catch(() => ({ ok: false, error: 'The shop returned an unreadable response.' }));
        if (res.status === 401) window.Auth?.handleSessionExpired?.(data?.error, res.status);
        if (!res.ok || !data || data.ok !== true) {
            throw new Error(data?.error || `Purchase failed (${res.status}).`);
        }

        // The server has confirmed the atomic purchase. Mirror its balance and
        // exact server-owned item list; do not merge untrusted local ownership.
        if (Number.isFinite(Number(data.coins))) this.saveData.coins = Number(data.coins);
        if (Number.isFinite(Number(data.fragments))) this.saveData.fragments = Number(data.fragments);

        const ownership = { ball_skin: 'ownedBalls', tile_bundle: 'ownedTileBundles', menu_song: 'ownedSongs' };
        const ownedKey = ownership[item.type];
        if (ownedKey && Array.isArray(data[ownedKey])) {
            this.saveData[ownedKey] = data[ownedKey].slice();
        }

        SaveData.saveNow(this.saveData);
        const coinCount = document.getElementById('shop-coin-count');
        const fragmentCount = document.getElementById('shop-fragment-count');
        if (coinCount) coinCount.textContent = (this.saveData.coins || 0).toLocaleString();
        if (fragmentCount) fragmentCount.textContent = (this.saveData.fragments || 0).toLocaleString();

        const messages = { ball_skin: 'BALL SKIN UNLOCKED', tile_bundle: 'TILE BUNDLE UNLOCKED', menu_song: 'SONG UNLOCKED' };
        this._showMsg(messages[item.type] || 'ITEM UNLOCKED', '#00ffcc');

        // Rebuild ownership ribbons and keep the selected item's viewer in its
        // purchased state. The buy button must never remain clickable/stale.
        this._selected = item;
        this._buildGrid();
        const viewerName = document.getElementById('viewer-name');
        const viewerPrice = document.getElementById('viewer-price');
        const badge = document.getElementById('equipped-badge');
        const hint = document.getElementById('equip-hint');
        const currentBuyBtn = document.getElementById('buy-btn');
        if (viewerName) viewerName.textContent = item.name || 'PURCHASED';
        if (viewerPrice) viewerPrice.textContent = '● OWNED — READY TO EQUIP';
        if (currentBuyBtn) { currentBuyBtn.hidden = true; currentBuyBtn.disabled = false; currentBuyBtn.textContent = 'BUY'; }
        if (badge) badge.hidden = true;
        if (hint) hint.hidden = false;

        if (item.type === 'ball_skin' && typeof this._updatePreview === 'function') this._updatePreview(item);
    } catch (error) {
        console.error('[Shop] Purchase error:', error);
        this._showMsg(error?.message || 'Purchase failed. Please try again.', '#ff4444');
    } finally {
        this._purchaseInFlight.delete(item.id);
        const currentBuyBtn = document.getElementById('buy-btn');
        if (currentBuyBtn && currentBuyBtn.hidden === false) {
            currentBuyBtn.disabled = false;
            if (currentBuyBtn.textContent === 'PURCHASING…') currentBuyBtn.textContent = 'BUY';
        }
    }
}

_openFullViewer(item) {
    try { SkinViewer.openFullscreen(item?.type ? item : { ...item, type: item?.audioKey ? 'menu_song' : 'ball_skin' }); }
    catch (error) {
        console.warn('[Shop] Could not open full item preview:', error);
        if (window.VoidUI?.toast) VoidUI.toast('Preview could not open', {
            detail: 'Required model files could not be loaded. Please try again later.',
            tone: 'warning', icon: '⚠'
        });
    }
}

_renderOrbThumbnail(skin, orbEl) {
        if (!orbEl) return;
        // Use SKINS registry for preview background (image or gradient)
        if (typeof SKINS !== 'undefined') {
            const bg = SKINS.getPreviewBackground(skin.id);
            orbEl.style.background = bg;
            orbEl.style.backgroundSize = 'cover';
            orbEl.style.backgroundPosition = 'center';
            orbEl.style.backgroundRepeat = 'no-repeat';
        } else if (skin.shopImage || skin.image) {
            const url = skin.image || skin.shopImage;
            orbEl.style.background = 'none';
            orbEl.style.backgroundImage = `url(${url})`;
            orbEl.style.backgroundSize = 'cover';
            orbEl.style.backgroundPosition = 'center';
            orbEl.style.backgroundRepeat = 'no-repeat';
        }
        // else: leave the CSS gradient from _skinColor in place
    }
    _skinColor(id) {
        // Delegate to SKINS registry if available
        if (typeof SKINS !== 'undefined') {
            return SKINS.getPreviewBackground(id);
        }
        const map = {
            default:   'radial-gradient(circle at 35% 35%, #cc44ff, #4400aa)',
            beachball: 'radial-gradient(circle at 35% 35%, #00ffcc, #0044aa)',
            galaxy:    'radial-gradient(circle at 35% 35%, #ffffff, #1144aa, #330066)',
            phantom:   'radial-gradient(circle at 35% 35%, #aaaaaa, #222222)',
            inferno:   'radial-gradient(circle at 35% 35%, #ffaa00, #ff2200)',
            crystal:   'radial-gradient(circle at 35% 35%, #aaeeff, #0088cc)',
        };
        return map[id] || 'radial-gradient(circle at 35% 35%, #888, #333)';
    }

    _selectSkin(skin, owned, equipped) {
        this._selected = skin;

const tileSwitcher = document.getElementById('tile-platform-switcher');
if (tileSwitcher) tileSwitcher.remove();

        const viewerName  = document.getElementById('viewer-name');
        const viewerPrice = document.getElementById('viewer-price');
        const buyBtn      = document.getElementById('buy-btn');
        const badge       = document.getElementById('equipped-badge');
        const equipHint   = document.getElementById('equip-hint');

        if (viewerName)  viewerName.textContent  = skin.name;
        if (viewerPrice) viewerPrice.textContent = owned
            ? (equipped ? '● Equipped' : '● Owned')
            : this._formatPrice(skin);

        if (equipped) {
            if (buyBtn)    buyBtn.hidden = true;
            if (badge)     badge.hidden = false;
            if (equipHint) equipHint.hidden = true;
        } else if (owned) {
            if (buyBtn)    buyBtn.hidden = true;
            if (badge)     badge.hidden = true;
            // Show redirect hint instead of equip button
            if (equipHint) equipHint.hidden = false;
        } else {
            if (buyBtn) {
                buyBtn.hidden = false;
                buyBtn.onclick = () => this._buyItem({ ...skin, type: 'ball_skin' });
            }
            if (badge)     badge.hidden = true;
            if (equipHint) equipHint.hidden = true;
        }

        this._updatePreview(skin);
    }


    _showMsg(text, color) {
        let msg = document.getElementById('shop-msg');
        if (!msg) {
            msg = document.createElement('div');
            msg.id = 'shop-msg';
            msg.className = 'shop-toast';
            document.body.appendChild(msg);
        }
        msg.textContent = text;
        msg.style.color = color;
        msg.style.borderColor = color;
        msg.classList.add('show');

        clearTimeout(this._msgTimer);
        this._msgTimer = setTimeout(() => {
            if (msg) msg.classList.remove('show');
        }, 1500);
    }

_setupViewer() {
    this._viewer = SkinViewer.initPanel('viewer-canvas', {
        width: 400, height: 400,
        switcherContainerId: 'viewer-info'
    });
}
_updatePreview(item) {
    if (!this._viewer) return Promise.resolve([]);
    const hint = document.querySelector('#viewer-info .viewer-hint');
    const requestId = (this._previewLoadSerial || 0) + 1;
    this._previewLoadSerial = requestId;
    const isModel = !!(item && (item.model || item.ringModel || item.tiles));
    if (hint && isModel) {
        hint.textContent = 'LOADING 3D PREVIEW…';
        hint.classList.add('is-loading');
    }
    let loadPromise;
    try { loadPromise = Promise.resolve(this._viewer.load(item)); }
    catch (error) { loadPromise = Promise.reject(error); }
    return loadPromise.catch(error => {
        console.warn('[Shop] Selected 3D preview failed after retries:', error);
        if (requestId === this._previewLoadSerial && hint && isModel) {
            hint.textContent = 'PREVIEW UNAVAILABLE · PLEASE TRY AGAIN LATER';
            hint.classList.remove('is-loading');
            hint.classList.add('is-error');
        }
        return null;
    }).then(result => {
        if (requestId === this._previewLoadSerial && hint && isModel && result !== null) {
            hint.textContent = 'Drag to rotate & Scroll to zoom';
            hint.classList.remove('is-loading', 'is-error');
        }
        return result;
    });
}
    _fallbackSphere(skin) {
        if (!this._previewPivot) return;

        const sphere = new pc.Entity('preview_sphere');
        sphere.addComponent('render', { type: 'sphere', castShadows: false });

        const colors = {
            galaxy:  [new pc.Color(0.8, 0.8, 1.0), new pc.Color(0.1, 0.0, 0.4)],
            phantom: [new pc.Color(0.5, 0.5, 0.6), new pc.Color(0.1, 0.1, 0.15)],
            inferno: [new pc.Color(1.0, 0.5, 0.0), new pc.Color(0.8, 0.1, 0.0)],
            crystal: [new pc.Color(0.6, 0.9, 1.0), new pc.Color(0.0, 0.5, 0.8)],
        };

        const c = colors[skin.id] || [new pc.Color(0.6, 0.0, 1.0), new pc.Color(0.3, 0.0, 0.6)];
        const mat = new pc.StandardMaterial();
        mat.diffuse = c[0];
        mat.emissive = c[1];
        mat.emissiveIntensity = 1.0;
        mat.metalness = 0.7;
        mat.gloss = 0.9;
        mat.useMetalness = true;
        mat.update();

        sphere.render.meshInstances[0].material = mat;
        sphere.setLocalScale(0.9, 0.9, 0.9);
        this._previewPivot.addChild(sphere);
        this._previewEntity = sphere;
    }

    hide() {
        if (this._panel) {
            const panel = this._panel;
            this._panel = null;
            panel.close();
            return;
        }
        this._cleanupShopResources();
    }

    _cleanupShopResources() {
        if (Shop.activeInstance === this) Shop.activeInstance = null;
        if (window.SkinViewer?.closeFullscreen) SkinViewer.closeFullscreen();
        if (this._onKey) { window.removeEventListener('keydown', this._onKey); this._onKey = null; }
        if (this._viewer) { try { this._viewer.destroy(); } catch (e) {} this._viewer = null; }
        if (this._viewerApp) {
            try { this._viewerApp.off('update', this._viewerBound); this._viewerApp.destroy(); } catch (e) {}
            this._viewerApp = null;
        }
        if (this._thumbApp) { try { this._thumbApp.destroy(); } catch (e) {} this._thumbApp = null; }
        this._el?.remove();
        this._el = null;
        this._panel = null;
        if (this.onBack) this.onBack();
    }
}