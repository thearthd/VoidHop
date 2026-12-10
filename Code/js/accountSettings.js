// accountSettings.js — Account security panel for signed-in players.
// Uses the shared VoidUI shell so it matches every other menu dialog.

window.AccountSettings = (() => {
    const PANEL_ID = 'account-settings-overlay';
    let panel = null;
    let accountInfo = null;
    let activeTab = 'password';

    const esc = value => VoidUI.esc(value);

    function isOpen() {
        return !!panel && !!document.getElementById(PANEL_ID);
    }

    function setStatus(message, isError = false) {
        const el = panel?.body?.querySelector('[data-acct-status]');
        if (!el) return;
        el.textContent = message || '';
        el.classList.toggle('is-error', !!isError);
    }

    function textField(id, label, { type = 'text', placeholder = '', autocomplete = 'off', hint = '' } = {}) {
        return VoidUI.field(label,
            `<input id="${esc(id)}" name="${esc(id)}" type="${esc(type)}" class="vh-input" ` +
            `placeholder="${esc(placeholder)}" autocomplete="${esc(autocomplete)}" spellcheck="false" />`,
            { forId: id, hint }
        );
    }

    // Chrome warns when a password form has no username field. These security
    // forms already know the signed-in user, so give the password manager a
    // real (but visually hidden) username association without adding UI noise.
    function hiddenUsernameField() {
        return `<input type="text" name="username" autocomplete="username" ` +
            `value="${esc(accountInfo?.username || '')}" class="vh-sr-only" ` +
            `tabindex="-1" aria-hidden="true" readonly />`;
    }

    // Restore a completely fresh local profile after a cloud reset or deletion.
    function clearLocalSave() {
        const fresh = SaveData.snapshot(SaveData.defaults());
        const live = window._voidhopApp?.saveData;
        if (live && typeof live === 'object') {
            Object.keys(live).forEach(key => { delete live[key]; });
            Object.assign(live, fresh);
            SaveData.saveNow(live);
        } else {
            SaveData.saveNow(fresh);
        }
        localStorage.removeItem('voidhop_saveDirty');
        const saveBtn = document.getElementById('m-save');
        if (saveBtn) {
            saveBtn.classList.remove('menu-btn--save-dirty');
            saveBtn.innerHTML = '<span class="btn-icon">💾</span> SAVE';
        }
    }

    // AccountSettings never owns the game/menu lifecycle. Hand off to the app
    // controller instead, with a reload fallback if it is not available.
    function finishSessionChange({ clearSave = false, destination = 'menu' } = {}) {
        const openPanel = panel;
        panel = null;
        openPanel?.close();

        if (clearSave) clearLocalSave();

        if (destination === 'auth') {
            if (window._voidhopApp?.showAuthScreen) window._voidhopApp.showAuthScreen();
            else window.location.reload();
            return;
        }

        if (window._voidhopApp?.showMenu) window._voidhopApp.showMenu();
        else window.location.reload();
    }

    function onLogout() {
        if (!confirm('Log out of VoidHop? Your local save stays on this device for the next sign-in.')) return;
        Auth.logout();
        finishSessionChange({ destination: 'auth' });
    }

    async function refreshInfo(message = '') {
        const result = await Auth.getAccountInfo();
        if (!isOpen()) return;
        if (!result.ok) {
            panel.setBody(VoidUI.empty('Could not load account', result.error, '⚠'));
            return;
        }
        accountInfo = result;
        render();
        if (message) setStatus(message);
    }

    function render() {
        if (!isOpen() || !accountInfo) return;
        const info = accountInfo;
        const tabs = VoidUI.tabs([
            { key: 'password', label: 'PASSWORD', icon: '🔒' },
            { key: 'username', label: 'USERNAME', icon: '👤' },
            { key: 'backup', label: 'BACKUP', icon: '🛟' },
            { key: 'danger', label: 'DANGER', icon: '⚠' },
        ], activeTab);

        panel.setBody(`
            <div class="acct-summary vh-card">
                ${VoidUI.row('SIGNED IN AS', `<strong>${esc(info.username)}</strong>`, { tone: 'cyan' })}
                ${VoidUI.row('BACKUP QUESTION', info.hasRecovery
                    ? esc(info.recoveryQuestion)
                    : '<span class="acct-muted">Not set</span>')}
            </div>

            <div class="acct-tabs">${tabs}</div>

            <div class="acct-view" data-acct-view="password" ${activeTab === 'password' ? '' : 'hidden'}>
                <p class="acct-note">Use your current password. A saved backup answer can be used instead, but it is optional.</p>

                <div class="acct-verify vh-tabs" role="tablist" aria-label="Password verification method">
                    <button type="button" class="vh-tab is-active" data-verify="password" aria-selected="true">I KNOW MY PASSWORD</button>
                    <button type="button" class="vh-tab" data-verify="recovery" aria-selected="false">USE BACKUP ANSWER</button>
                </div>

                <form data-acct-form="password" novalidate>
                    ${hiddenUsernameField()}
                    <div data-verify-view="password">
                        ${textField('acct-current-password', 'CURRENT PASSWORD', {
                            type: 'password', placeholder: 'Current password', autocomplete: 'current-password',
                        })}
                    </div>
                    <div data-verify-view="recovery" hidden>
                        ${textField('acct-recovery-answer', 'BACKUP ANSWER', {
                            type: 'text', placeholder: 'Your backup answer', autocomplete: 'off',
                        })}
                        ${info.hasRecovery ? '' : '<p class="acct-note">No backup question is saved yet. Add one in the Backup tab to use this method.</p>'}
                    </div>
                    ${textField('acct-new-password', 'NEW PASSWORD', {
                        type: 'password', placeholder: 'At least 10 characters', autocomplete: 'new-password',
                    })}
                    ${textField('acct-confirm-password', 'CONFIRM NEW PASSWORD', {
                        type: 'password', placeholder: 'Repeat new password', autocomplete: 'new-password',
                    })}
                    <div class="acct-actions">
                        <button type="submit" class="vh-btn vh-btn--primary">UPDATE PASSWORD</button>
                    </div>
                </form>
            </div>

            <div class="acct-view" data-acct-view="username" ${activeTab === 'username' ? '' : 'hidden'}>
                <p class="acct-note">Your current password is required to change your username.</p>
                <form data-acct-form="username" novalidate>
                    ${hiddenUsernameField()}
                    ${textField('acct-user-password', 'CURRENT PASSWORD', {
                        type: 'password', placeholder: 'Current password', autocomplete: 'current-password',
                    })}
                    ${textField('acct-new-username', 'NEW USERNAME', {
                        type: 'text', placeholder: '3–17 letters, numbers, or underscores', autocomplete: 'username',
                    })}
                    ${textField('acct-confirm-username', 'CONFIRM NEW USERNAME', {
                        type: 'text', placeholder: 'Repeat new username', autocomplete: 'username',
                    })}
                    <div class="acct-actions">
                        <button type="submit" class="vh-btn vh-btn--primary">CHANGE USERNAME</button>
                    </div>
                </form>
            </div>

            <div class="acct-view" data-acct-view="backup" ${activeTab === 'backup' ? '' : 'hidden'}>
                <p class="acct-note">Set a question only you know, like the name of your first cat. The answer is stored as a hash, not plain text.</p>
                <form data-acct-form="backup" novalidate>
                    ${hiddenUsernameField()}
                    ${textField('acct-backup-password', 'CURRENT PASSWORD', {
                        type: 'password', placeholder: 'Required to change backup access', autocomplete: 'current-password',
                    })}
                    ${textField('acct-backup-question', 'BACKUP QUESTION', {
                        type: 'text', placeholder: 'e.g. Name of your first cat', autocomplete: 'off',
                        hint: '1–128 characters. This question is shown in settings; the answer is not.',
                    })}
                    ${textField('acct-backup-answer', 'BACKUP ANSWER', {
                        type: 'text', placeholder: 'Your answer', autocomplete: 'off',
                    })}
                    ${textField('acct-confirm-answer', 'CONFIRM ANSWER', {
                        type: 'text', placeholder: 'Repeat your answer', autocomplete: 'off',
                    })}
                    <div class="acct-actions">
                        <button type="submit" class="vh-btn vh-btn--primary">SAVE BACKUP QUESTION</button>
                    </div>
                </form>
            </div>

            <div class="acct-view" data-acct-view="danger" ${activeTab === 'danger' ? '' : 'hidden'}>
                <p class="acct-note">Your current password is required. A saved backup answer is optional; leave it blank if you do not have one.</p>

                <div class="vh-card acct-danger">
                    <h3 class="acct-danger__title">RESET SAVE DATA</h3>
                    <p class="acct-note">Clears coins, unlocks, stats, settings, and queued runs locally and in the cloud. Your account and backup question stay intact.</p>
                    <form data-acct-form="reset" novalidate>
                        ${hiddenUsernameField()}
                        ${textField('acct-reset-password', 'CURRENT PASSWORD', {
                            type: 'password', placeholder: 'Current password', autocomplete: 'current-password',
                        })}
                        ${textField('acct-reset-answer', 'BACKUP ANSWER (OPTIONAL)', {
                            type: 'text', placeholder: info.hasRecovery ? 'Leave blank to use only your password' : 'No backup question saved yet', autocomplete: 'off',
                        })}
                        ${info.hasRecovery ? '' : '<p class="acct-note">No backup question is saved. Add one in the Backup tab if you want to use a backup answer.</p>'}
                        <div class="acct-actions">
                            <button type="submit" class="vh-btn vh-btn--danger">RESET SAVE DATA</button>
                        </div>
                    </form>
                </div>

                <div class="vh-card acct-danger acct-danger--delete">
                    <h3 class="acct-danger__title">DELETE ACCOUNT</h3>
                    <p class="acct-note">Permanently removes your account and its cloud profile. This cannot be undone.</p>
                    <form data-acct-form="delete" novalidate>
                        ${hiddenUsernameField()}
                        ${textField('acct-delete-password', 'CURRENT PASSWORD', {
                            type: 'password', placeholder: 'Current password', autocomplete: 'current-password',
                        })}
                        ${textField('acct-delete-answer', 'BACKUP ANSWER (OPTIONAL)', {
                            type: 'text', placeholder: info.hasRecovery ? 'Leave blank to use only your password' : 'No backup question saved yet', autocomplete: 'off',
                        })}
                        ${info.hasRecovery ? '' : '<p class="acct-note">No backup question is saved. Add one in the Backup tab if you want to use a backup answer.</p>'}
                        <div class="acct-actions">
                            <button type="submit" class="vh-btn vh-btn--danger">DELETE ACCOUNT</button>
                        </div>
                    </form>
                </div>
            </div>

            <p class="acct-status" data-acct-status role="status" aria-live="polite"></p>
        `);

        bind();
    }

    function bind() {
        const body = panel.body;

        VoidUI.bindTabs(body.querySelector('.acct-tabs'), key => {
            activeTab = key;
            render();
        });

        body.querySelectorAll('[data-verify]').forEach(btn => {
            btn.addEventListener('click', () => {
                const method = btn.dataset.verify;
                body.querySelectorAll('[data-verify]').forEach(tab => {
                    const active = tab === btn;
                    tab.classList.toggle('is-active', active);
                    tab.setAttribute('aria-selected', active ? 'true' : 'false');
                });
                body.querySelectorAll('[data-verify-view]').forEach(view => {
                    view.hidden = view.dataset.verifyView !== method;
                });
                setStatus('');
            });
        });

        body.querySelector('[data-acct-form="password"]')?.addEventListener('submit', onSubmitPassword);
        body.querySelector('[data-acct-form="username"]')?.addEventListener('submit', onSubmitUsername);
        body.querySelector('[data-acct-form="backup"]')?.addEventListener('submit', onSubmitBackup);
        body.querySelector('[data-acct-form="reset"]')?.addEventListener('submit', onSubmitReset);
        body.querySelector('[data-acct-form="delete"]')?.addEventListener('submit', onSubmitDelete);
    }

    function value(name) {
        return panel.body.querySelector(`[name="${name}"]`)?.value || '';
    }

    async function withBusy(form, handler) {
        const btn = form.querySelector('button[type="submit"]');
        setStatus('');
        VoidUI.setLoading(btn, true);
        try {
            await handler();
        } catch (error) {
            setStatus(error?.message || 'Something went wrong. Please try again.', true);
        } finally {
            VoidUI.setLoading(btn, false);
        }
    }

    function onSubmitPassword(e) {
        e.preventDefault();
        const form = e.currentTarget;
        withBusy(form, async () => {
            const method = panel.body.querySelector('[data-verify].is-active')?.dataset.verify || 'password';
            const newPassword = value('acct-new-password');
            if (method === 'recovery' && !accountInfo?.hasRecovery)
                return setStatus('No backup question is saved. Use your password instead.', true);
            if (method === 'recovery' && !value('acct-recovery-answer'))
                return setStatus('Backup answer is required for this method.', true);
            if (method === 'password' && !value('acct-current-password'))
                return setStatus('Current password is required.', true);
            if (newPassword.length < 10) return setStatus('New password must be at least 10 characters.', true);
            if (newPassword !== value('acct-confirm-password')) return setStatus('New passwords do not match.', true);

            const payload = method === 'recovery'
                ? { recoveryAnswer: value('acct-recovery-answer'), newPassword }
                : { currentPassword: value('acct-current-password'), newPassword };

            const result = await Auth.changePassword(payload);
            if (!result.ok) return setStatus(result.error, true);
            form.reset();
            setStatus('Password updated.');
            VoidUI.toast('Password updated', { detail: 'Your new password is active.', tone: 'success', icon: '🔒' });
        });
    }

    function onSubmitUsername(e) {
        e.preventDefault();
        const form = e.currentTarget;
        withBusy(form, async () => {
            const newUsername = value('acct-new-username').trim();
            if (!/^[a-zA-Z0-9_]{3,17}$/.test(newUsername))
                return setStatus('Username must be 3–17 letters, numbers, or underscores.', true);
            if (newUsername !== value('acct-confirm-username').trim())
                return setStatus('Usernames do not match.', true);

            const result = await Auth.changeUsername({
                newUsername,
                currentPassword: value('acct-user-password'),
            });
            if (!result.ok) return setStatus(result.error, true);
            await refreshInfo('Username updated.');
            VoidUI.toast('Username updated', { detail: `You are now known as ${newUsername}.`, tone: 'success', icon: '👤' });
        });
    }

    function onSubmitBackup(e) {
        e.preventDefault();
        const form = e.currentTarget;
        withBusy(form, async () => {
            const question = value('acct-backup-question').trim();
            const answer = value('acct-backup-answer').trim();
            if (question.length < 1 || question.length > 128)
                return setStatus('Question must be 1–128 characters.', true);
            if (answer.length < 1 || answer.length > 128)
                return setStatus('Answer must be 1–128 characters.', true);
            if (answer !== value('acct-confirm-answer').trim())
                return setStatus('Backup answers do not match.', true);

            const result = await Auth.setRecoveryQuestion(question, answer, value('acct-backup-password'));
            if (!result.ok) return setStatus(result.error, true);
            form.reset();
            await refreshInfo('Backup question saved.');
            VoidUI.toast('Backup question saved', { detail: 'You can use it to reset your password.', tone: 'success', icon: '🛟' });
        });
    }

    function ownerCredentials(prefix) {
        const credentials = { currentPassword: value(`acct-${prefix}-password`) };
        // Backup is strictly optional. Only send it when the user actually
        // entered one, and never invent a requirement for accounts without a
        // saved recovery question.
        const recoveryAnswer = value(`acct-${prefix}-answer`);
        if (recoveryAnswer && accountInfo?.hasRecovery) credentials.recoveryAnswer = recoveryAnswer;
        return credentials;
    }

    function submitOwnerAction(e, { label, confirmMessage, icon, run }) {
        e.preventDefault();
        const form = e.currentTarget;
        withBusy(form, async () => {
            const credentials = ownerCredentials(form.dataset.acctForm);
            if (!credentials.currentPassword) return setStatus('Current password is required.', true);
            if (!confirm(confirmMessage)) return;

            let result = await run(credentials);
            if (!result.ok && result.status === 401) {
                // The bearer token can expire while the settings panel is open.
                // Re-authenticate with the password the user just entered, then
                // retry the destructive action once.
                const relogin = await Auth.login(accountInfo?.username || '', credentials.currentPassword);
                if (!relogin.ok) return setStatus(relogin.error || 'Your session expired. Sign in again.', true);
                result = await run(credentials);
            }
            if (!result.ok) return setStatus(result.error, true);
            setStatus(`${label} complete.`);
            VoidUI.toast(label, { detail: 'Account security check passed.', tone: 'success', icon });
        });
    }

    function onSubmitReset(e) {
        submitOwnerAction(e, {
            label: 'Save data reset',
            icon: '🧹',
            confirmMessage: 'Reset ALL VoidHop save data? Coins, unlocks, stats, settings, and queued runs will be cleared. This cannot be undone.',
            run: async (credentials) => {
                const result = await Auth.resetSaveData(credentials);
                if (result.ok) {
                    await refreshInfo();
                    finishSessionChange({ clearSave: true, destination: 'menu' });
                }
                return result;
            },
        });
    }

    function onSubmitDelete(e) {
        submitOwnerAction(e, {
            label: 'Account deleted',
            icon: '🗑',
            confirmMessage: 'DELETE your VoidHop account and all of its cloud save data? This cannot be undone.',
            run: async (credentials) => {
                const result = await Auth.deleteAccount(credentials);
                if (result.ok) {
                    accountInfo = null;
                    finishSessionChange({ clearSave: true, destination: 'auth' });
                }
                return result;
            },
        });
    }

    async function show() {
        panel = VoidUI.openMenuPanel({
            id: PANEL_ID,
            title: 'ACCOUNT SETTINGS',
            subtitle: 'PERSONAL DATA',
            icon: '👤',
            size: 'md',
            panelClass: 'vh-menu-panel--account',
            body: '<p class="acct-note">Loading account…</p>',
            footer: `<span class="acct-footer-note">Need to switch accounts?</span>` +
                VoidUI.button('LOG OUT', { variant: 'secondary', icon: '↪', attrs: 'data-acct-logout' }),
            closeText: 'CLOSE',
            closePlacement: 'footer',
            onClose() { panel = null; },
        });
        if (!panel) return;
        panel.footer?.querySelector('[data-acct-logout]')?.addEventListener('click', onLogout);
        await refreshInfo();
    }

    return { show };
})();
