// pauseMenu.js — shared VoidUI shell for the in-run pause menu.
const PauseMenu = (() => {
    let _panel = null;
    let _el = null;
    let _showButton = null;
    let _onKey = null;
    let _confirmPanel = null;

    function show(onResume, onMenu, onOptions, onInfo, saveData, liveRunData) {
        hide();
        _panel = VoidUI.openMenuPanel({
            id: 'pause-menu', title: 'PAUSED', subtitle: 'RUN PAUSED', icon: 'Ⅱ',
            size: 'sm', panelClass: 'vh-menu-panel--pause', overlayClass: 'vh-menu-overlay--pause',
            bodyClass: 'pm-menu-body', closeOnBackdrop: false, closeOnEscape: false,
            showClose: false,
            body: `
                ${VoidUI.button('RESUME', { variant: 'primary', icon: '▶', className: 'pm-btn', attrs: 'id="pm-resume"' })}
                ${VoidUI.button('OPTIONS', { variant: 'secondary', icon: '⚙', className: 'pm-btn', attrs: 'id="pm-options"' })}
                ${VoidUI.button('QUESTS', { variant: 'secondary', icon: '⚡', className: 'pm-btn', attrs: 'id="pm-quests"' })}
                ${VoidUI.button('INVENTORY', { variant: 'secondary', icon: '🎒', className: 'pm-btn', attrs: 'id="pm-inventory"' })}
                ${VoidUI.button('INFO', { variant: 'ghost', icon: 'ℹ', className: 'pm-btn', attrs: 'id="pm-info"' })}
`,
            footer: `${VoidUI.button('HIDE MENU', { variant: 'ghost', icon: '◉', attrs: 'id="pm-hide"' })}
                ${VoidUI.button('MAIN MENU', { variant: 'ghost', icon: '⬡', attrs: 'id="pm-menu"' })}`,
        });
        if (!_panel) return;
        _el = _panel.overlay;
        _el.classList.add('pause-menu--visible');
        document.body.classList.add('vh-run-paused');

        _showButton = document.createElement('button');
        _showButton.type = 'button';
        _showButton.id = 'pm-show';
        _showButton.className = 'vh-btn vh-btn--secondary';
        _showButton.textContent = '← BACK TO MENU';
        _showButton.style.display = 'none';
        document.body.appendChild(_showButton);

        const get = id => _el.querySelector('#' + id);
        const confirmQuit = action => {
            _confirmPanel = VoidUI.openMenuPanel({
                id: 'pm-confirm-overlay', title: 'ABANDON RUN?', subtitle: 'THIS CANNOT BE UNDONE',
                icon: '⚠️', size: 'sm', panelClass: 'vh-menu-panel--confirm',
                bodyClass: 'pm-confirm-body', closeText: 'CANCEL', closePlacement: 'footer',
                body: `<p class="pm-confirm-copy">Your score, badges earned this run, and coins collected will <strong>not be saved</strong>.</p>`,
                footer: `<button type="button" class="vh-btn vh-btn--danger" id="pm-confirm-yes">YES, QUIT</button>`,
                onClose: () => { _confirmPanel = null; get('pm-menu')?.focus({ preventScroll: true }); },
            });
            _confirmPanel?.overlay.querySelector('#pm-confirm-yes')?.addEventListener('click', () => {
                const confirm = _confirmPanel;
                _confirmPanel = null;
                confirm?.close();
                action?.();
            });
        };

        get('pm-resume')?.addEventListener('click', () => { hide(); onResume?.(); });
        get('pm-options')?.addEventListener('click', () => onOptions?.());
        get('pm-menu')?.addEventListener('click', () => confirmQuit(onMenu));
        get('pm-info')?.addEventListener('click', () => onInfo?.());
        get('pm-quests')?.addEventListener('click', () => {
            if (window.QuestSystem && saveData) QuestSystem.showPanel(saveData, liveRunData || null);
        });
        get('pm-inventory')?.addEventListener('click', () => {
            if (!window.InventorySystem || !saveData) return;
            const previewUrls = Object.entries(ASSET_URLS || {})
                .filter(([key]) => key.startsWith('preview_'))
                .map(([, url]) => url);
            const openInventory = () => InventorySystem.showPanel(saveData, async equippedId => {
                const ballSkin = typeof SKINS !== 'undefined' ? SKINS.getBallSkin(equippedId) : null;
                if (ballSkin && window._voidhopApp && window._voidhopApp.currentGame?.player) {
                    window._voidhopApp.currentGame.player.setSkin(equippedId);
                }
                const profile = window._voidhopApp?.saveData;
                if (profile && saveData) {
                    profile.equipped = { ...(profile.equipped || {}), ...(saveData.equipped || {}) };
                    if (saveData.equippedSkin) profile.equippedSkin = saveData.equippedSkin;
                    SaveData.saveNow(profile);
                    if (typeof VoidHopDB !== 'undefined' && Auth.getSession()) {
                        const result = await VoidHopDB.pushSave(profile);
                        if (result?.ok) VoidHopDB.markSaved();
                        else console.warn('[VoidHop] Could not sync equipment yet:', result?.error);
                    }
                }
            }, liveRunData || null, async equippedId => {
                const app = window._voidhopApp?.app;
                const ballSkin = typeof SKINS !== 'undefined' ? SKINS.getBallSkin(equippedId) : null;
                if (ballSkin?.model) {
                    if (!app) throw new Error('The game renderer is unavailable.');
                    await VoidHopResourceCache.loadPcAsset(app, 'container', ballSkin.model);
                }
                if (ballSkin?.ringModel) {
                    if (!app) throw new Error('The game renderer is unavailable.');
                    await VoidHopResourceCache.loadPcAsset(app, 'container', ballSkin.ringModel);
                }
                const bundle = typeof SKINS !== 'undefined' ? SKINS.getTileBundle(equippedId) : null;
                if (bundle && window._voidhopApp?.applyTileBundle) {
                    const applied = await window._voidhopApp.applyTileBundle(equippedId);
                    if (!applied) return false;
                }
                const menuSong = typeof SKINS !== 'undefined' ? SKINS.getMenuSong(equippedId) : null;
                if (menuSong?.audioKey) await window._voidhopAudio?.preload([menuSong.audioKey]);
                return true;
            });

            LoadingScreen.runSection('OPENING INVENTORY', 'PREPARING OWNED ITEM ARTWORK', report =>
                VoidHopResourceCache.preloadImages(previewUrls, progress => report(progress, 'LOADING ITEM ARTWORK'))
            ).then(openInventory).catch(error => {
                console.warn('[VoidHop] Could not prepare inventory artwork:', error);
                if (window.VoidUI?.toast) VoidUI.toast('Could not prepare inventory artwork', {
                    detail: error?.message || 'Please try again.', tone: 'warning', icon: '⚠'
                });
            });
        });

        const setHidden = hidden => {
            if (!_panel || !_el) return;
            _panel.panel.hidden = hidden;
            _el.classList.toggle('pause-menu--hidden', hidden);
            document.body.classList.toggle('vh-run-paused--hidden', hidden);
            _showButton.style.display = hidden ? 'inline-flex' : 'none';
            _el.style.pointerEvents = hidden ? 'none' : 'auto';
            _panel.panel.style.pointerEvents = 'auto';
            if (hidden) _showButton.focus({ preventScroll: true });
            else get('pm-resume')?.focus({ preventScroll: true });
        };
        get('pm-hide')?.addEventListener('click', () => setHidden(true));
        _showButton.addEventListener('click', () => setHidden(false));

        _onKey = event => {
            if (event.key !== 'Escape' || _confirmPanel || _el?.classList.contains('pause-menu--hidden')) return;
            if (document.querySelector('#options-overlay, #quest-panel-overlay, #badge-panel-overlay, #inventory-panel-overlay, #info-menu-overlay, #update-panel-overlay, #bp-panel-overlay, #sv-fullscreen-overlay')) return;
            event.preventDefault();
            event.stopPropagation();
            hide();
            onResume?.();
        };
        window.addEventListener('keydown', _onKey);
        get('pm-resume')?.focus({ preventScroll: true });
    }

    function hide() {
        if (_onKey) { window.removeEventListener('keydown', _onKey); _onKey = null; }
        document.body.classList.remove('vh-run-paused', 'vh-run-paused--hidden');
        _confirmPanel?.close(); _confirmPanel = null;
        _showButton?.remove(); _showButton = null;
        const panel = _panel; _panel = null; _el = null;
        panel?.close();
        document.getElementById('pause-menu')?.remove();
    }

    return { show, hide };
})();
