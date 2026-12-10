// authScreen.js — Auth overlay shown after loading screen, before menu

const AuthScreen = {
    _el: null,
    _onDone: null,   // called with merged saveData when user is ready to proceed
    _panel: null,

    // saveData: the locally loaded SaveData object (will be mutated on login)
    show(saveData, onDone, sessionNotice = '') {
        this._onDone = onDone;
        if (this._panel) this._panel.close();
        else if (this._el) this._el.remove();

        this._panel = VoidUI.openMenuPanel({
            id: 'auth-screen', title: 'VOIDHOP', subtitle: 'CLOUD SAVE WHEN ONLINE',
            icon: '', size: 'sm', panelClass: 'vh-menu-panel--auth',
            overlayClass: 'vh-menu-overlay--auth', bodyClass: 'auth-menu-body',
            headerRight: `<img class="auth-logo" src="${VoidUI.esc(ASSET_URLS.logo || '')}" alt="VoidHop">`,
            tabs: [
                { key: 'login', label: 'SIGN IN', active: true },
                { key: 'signup', label: 'CREATE ACCOUNT' },
            ],
            tabsClass: 'vh-tabs', tabClass: 'vh-tab', tabActiveClass: 'is-active',
            tabDataAttribute: 'data-auth-mode', tabsLabel: 'Account mode',
            body: `
                ${sessionNotice ? `<div class="auth-session-notice" role="alert" aria-live="assertive" style="display:flex;flex-direction:column;gap:6px;margin:0 0 14px;padding:13px 14px;border:1px solid rgba(255,91,112,.72);border-left:4px solid #ff6478;border-radius:10px;background:rgba(105,24,43,.28);color:#ffe2e7;font:600 12px/1.45 system-ui,sans-serif;"><strong>SECURITY NOTICE</strong><span>${VoidUI.esc(sessionNotice)}</span></div>` : ''}
                <form class="auth-form" id="auth-form" novalidate>
                    <label class="vh-sr-only" for="auth-username">Username</label>
                    <input class="vh-input auth-input" id="auth-username" maxlength="17" placeholder="USERNAME (MAX 17 CHARS)" autocomplete="username" spellcheck="false" required>
                    <label class="vh-sr-only" for="auth-password">Password</label>
                    <input class="vh-input auth-input" id="auth-password" type="password" placeholder="PASSWORD" autocomplete="current-password" required>
                    <div class="auth-error" id="auth-error" role="alert" aria-live="polite"></div>
                    <button type="submit" class="vh-btn vh-btn--primary auth-submit" id="auth-submit">SIGN IN</button>
                    <p class="auth-legal-note">By signing in or creating an account, you agree to the <a href="#" id="auth-terms-link">Terms of Service</a> and acknowledge the <a href="#" id="auth-privacy-link">Privacy Policy</a>.</p>
                </form>`,
            footer: `<button type="button" class="vh-btn vh-btn--secondary auth-guest" id="auth-guest">CONTINUE AS GUEST</button>
                <p class="auth-guest-note">You can play as a guest offline. Offline progress is temporary and is lost if you reload before reconnecting. Cloud accounts, saving, purchases and rewards require internet.</p>`,
            showClose: false, closeOnBackdrop: false, closeOnEscape: false,
            initialFocus: '#auth-username',
            onClose: () => { this._el = null; this._panel = null; },
        });
        if (!this._panel) return;
        this._el = this._panel.overlay;
        this._bind(saveData);
        this._el.querySelector('#auth-username').focus({ preventScroll: true });
    },

    _bind(saveData) {
        let mode = 'login'; // 'login' | 'signup'

        const tabLogin  = this._el.querySelector('[data-auth-mode="login"]');
        const tabSignup = this._el.querySelector('[data-auth-mode="signup"]');
        const submitBtn = this._el.querySelector('#auth-submit');
        const errorEl   = this._el.querySelector('#auth-error');
        const usernameEl = this._el.querySelector('#auth-username');
        const passwordEl = this._el.querySelector('#auth-password');

        this._el.querySelector('#auth-terms-link')?.addEventListener('click', event => {
            event.preventDefault();
            window.InfoPanel?.showLegal('terms');
        });
        this._el.querySelector('#auth-privacy-link')?.addEventListener('click', event => {
            event.preventDefault();
            window.InfoPanel?.showLegal('privacy');
        });

        const setMode = (m) => {
            mode = m;
            tabLogin.classList.toggle('is-active', m === 'login');
            tabSignup.classList.toggle('is-active', m === 'signup');
            tabLogin.setAttribute('aria-selected', m === 'login' ? 'true' : 'false');
            tabSignup.setAttribute('aria-selected', m === 'signup' ? 'true' : 'false');
            passwordEl.autocomplete = m === 'login' ? 'current-password' : 'new-password';
            submitBtn.textContent = m === 'login' ? 'SIGN IN' : 'CREATE ACCOUNT';
            errorEl.textContent = '';
        };

        tabLogin.addEventListener('click',  () => setMode('login'));
        tabSignup.addEventListener('click', () => setMode('signup'));

this._el.querySelector('#auth-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    errorEl.textContent = '';
    submitBtn.disabled = true;
    submitBtn.textContent = 'WORKING…';

    const username = usernameEl.value.trim();
    const password = passwordEl.value;
    // Preserve the user's real button/Enter gesture before the auth request
    // awaits the network. The menu will replay the account's selected song
    // once the remote save has been applied.
    if (username && password) window._voidhopAudio?.unlockMenuMusicFromGesture?.(saveData);

    try {
        if (mode === 'signup') {
            const result = await Auth.signup(username, password);
            if (!result.ok) { window._voidhopAudio?.stopMusic?.(); errorEl.textContent = result.error; return; }
            if (window.__VOIDHOP_SESSION_TERMINATING__) window._voidhopAudio?.resumeFromShutdown?.();

            VoidHopDB.pruneUnverifiedPendingRuns(saveData);
            SaveData.saveNow(saveData);
            await VoidHopDB.pushSave(SaveData.snapshot(saveData));
            await window._voidhopAudio?.prepareMenuMusic?.(saveData);
            this._finish(saveData);
        } else {
            const result = await Auth.login(username, password);
            if (!result.ok) { window._voidhopAudio?.stopMusic?.(); errorEl.textContent = result.error; return; }
            if (window.__VOIDHOP_SESSION_TERMINATING__) window._voidhopAudio?.resumeFromShutdown?.();

            if (result.saveData && Object.keys(result.saveData).length) {
                SaveData.updateFromRemote(saveData, result.saveData);
            }
            VoidHopDB.pruneUnverifiedPendingRuns(saveData);
            SaveData.saveNow(saveData);
            await window._voidhopAudio?.prepareMenuMusic?.(saveData);

            this._finish(saveData);
        }
    } catch (e) {
        window._voidhopAudio?.stopMusic?.();
        errorEl.textContent = 'Network error. Check connection.';
    } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = mode === 'login' ? 'SIGN IN' : 'CREATE ACCOUNT';
    }
});

        this._el.querySelector('#auth-guest').addEventListener('click', () => {
            this._finish(saveData);
        });
    },

    _finish(saveData) {
        const panel = this._panel;
        this._panel = null;
        this._el = null;
        panel?.close();
        if (this._onDone) this._onDone(saveData);
    },
};