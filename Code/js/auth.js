// VoidHop authentication client.
// The browser holds only a random, revocable session token. Password checks,
// account writes and recovery verification are performed by the Edge Function.
const SUPABASE_URL = 'https://praxwttlprarirfqgegu.supabase.co';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InByYXh3dHRscHJhcmlyZnFnZWd1IiwiaWF0IjoxNzgzNTY0NzI5LCJleHAiOjIwOTkxNDA3Mjl9.T2BQSIId24HWZr0pM4wJwkIx0mi4RGY0O-doOa-Ix70'; // Public Supabase anon key; never use a service-role key here.

const Auth = {
    _SESSION_KEY: 'voidhop_session',
    _sessionMonitorTimer: null,
    _sessionMonitorBusy: false,
    _sessionVisibilityHandler: null,
    _sessionOnlineHandler: null,

    _stopSessionMonitor() {
        if (this._sessionMonitorTimer) clearInterval(this._sessionMonitorTimer);
        this._sessionMonitorTimer = null;
        if (this._sessionVisibilityHandler) {
            document.removeEventListener('visibilitychange', this._sessionVisibilityHandler);
            this._sessionVisibilityHandler = null;
        }
        if (this._sessionOnlineHandler) {
            window.removeEventListener('online', this._sessionOnlineHandler);
            this._sessionOnlineHandler = null;
        }
        this._sessionMonitorBusy = false;
    },

    startSessionMonitor() {
        this._stopSessionMonitor();
        if (!this.getSession()) return;

        const validate = async () => {
            if (this._sessionMonitorBusy || !this.getSession()) return;
            if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
            if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;

            this._sessionMonitorBusy = true;
            try {
                // getAccountInfo is authenticated by the same server-side
                // session lookup used by saves, rewards, and leaderboards.
                // A revoked token receives 401 and handleSessionExpired logs
                // this browser out without affecting guest/offline gameplay.
                await this._call('getAccountInfo');
            } finally {
                this._sessionMonitorBusy = false;
            }
        };

        this._sessionMonitorTimer = setInterval(validate, 15000);
        this._sessionVisibilityHandler = () => {
            if (document.visibilityState === 'visible') validate();
        };
        this._sessionOnlineHandler = () => validate();
        document.addEventListener('visibilitychange', this._sessionVisibilityHandler);
        window.addEventListener('online', this._sessionOnlineHandler);
    },

    _setSession(username, token) {
        // sessionStorage reduces persistence after browser restarts. This is
        // still a bearer token: protect the site against XSS and do not log it.
        sessionStorage.setItem(this._SESSION_KEY, JSON.stringify({ username, token }));
        // Remove the old password-hash-as-token session from localStorage.
        localStorage.removeItem(this._SESSION_KEY);
        this.startSessionMonitor();
        window.dispatchEvent(new Event('voidhopAuthChanged'));
    },

    getSession() {
        try {
            const raw = sessionStorage.getItem(this._SESSION_KEY);
            const session = raw ? JSON.parse(raw) : null;
            if (!session || typeof session.username !== 'string' ||
                typeof session.token !== 'string' || session.token.length < 40) return null;
            return session;
        } catch { return null; }
    },

    isLoggedIn() { return !!this.getSession(); },

    handleSessionExpired(message, status = 401) {
        if (status !== 401 || !/session has expired|session expired/i.test(String(message || ''))) return false;
        const hadSession = !!this.getSession();
        sessionStorage.removeItem(this._SESSION_KEY);
        localStorage.removeItem(this._SESSION_KEY);
        this._stopSessionMonitor();
        window.dispatchEvent(new Event('voidhopAuthChanged'));
        if (hadSession) {
            window.dispatchEvent(new CustomEvent('voidhopSessionExpired', {
                detail: { message: 'This account was signed in on another browser or device.' }
            }));
        }
        return true;
    },

    _headers(includeSession = true) {
        const headers = {
            'Content-Type': 'application/json',
            'apikey': SUPABASE_KEY,
            'Authorization': `Bearer ${SUPABASE_KEY}`,
            'x-voidhop-client-build': String(VOIDHOP.BUILD_VERSION || 0),
        };
        const session = includeSession ? this.getSession() : null;
        if (session?.token) headers['x-voidhop-session'] = session.token;
        return headers;
    },

    async _call(action, payload = {}, includeSession = true) {
        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
            return { ok: false, offline: true, error: 'An internet connection is required for accounts. You can still play as a guest.' };
        }
        try {
            const response = await fetch(`${SUPABASE_URL}/functions/v1/auth`, {
                method: 'POST',
                headers: this._headers(includeSession),
                body: JSON.stringify({ action, ...payload }),
                cache: 'no-store',
            });
            const data = await response.json().catch(() => ({ ok: false, error: 'The account service returned an invalid response.' }));
            if (!response.ok || data?.ok !== true) {
                // A later sign-in on this account revokes the previous server token.
                // Clear a locally cached token as soon as the server reports it invalid.
                if (includeSession) this.handleSessionExpired(data?.error, response.status);
                return { ok: false, status: response.status, error: data?.error || `Account request failed (${response.status}).` };
            }
            return data;
        } catch (error) {
            return { ok: false, offline: true, error: 'Could not reach the account service. You can continue playing as a guest.' };
        }
    },

    async signup(username, password) {
        const name = String(username || '').trim();
        const pass = String(password || '');
        if (!/^[a-zA-Z0-9_]{3,17}$/.test(name)) {
            return { ok: false, error: 'Username must be 3–17 letters, numbers, or underscores.' };
        }
        if (pass.length < 10 || pass.length > 128) {
            return { ok: false, error: 'Password must be at least 10 characters (maximum 128).' };
        }
        const result = await this._call('signup', { username: name, password: pass }, false);
        if (result.ok && result.token) this._setSession(result.username, result.token);
        return result;
    },

    async login(username, password) {
        const name = String(username || '').trim();
        const pass = String(password || '');
        if (!/^[a-zA-Z0-9_]{1,17}$/.test(name) || !pass || pass.length > 128) {
            return { ok: false, error: 'Invalid username or password.' };
        }
        const result = await this._call('login', { username: name, password: pass }, false);
        if (result.ok && result.token) this._setSession(result.username, result.token);
        return result;
    },

    logout() {
        // Best-effort server revocation; clear the local bearer token immediately.
        if (this.getSession()) void this._call('logout').catch(() => {});
        this._stopSessionMonitor();
        sessionStorage.removeItem(this._SESSION_KEY);
        localStorage.removeItem(this._SESSION_KEY);
        window.dispatchEvent(new Event('voidhopAuthChanged'));
    },

    _requireSession() {
        const session = this.getSession();
        return session ? { ok: true, session } : { ok: false, error: 'You are not signed in.' };
    },

    async getAccountInfo() {
        const req = this._requireSession();
        if (!req.ok) return req;
        return await this._call('getAccountInfo');
    },

    async setRecoveryQuestion(question, answer, currentPassword) {
        const req = this._requireSession();
        if (!req.ok) return req;
        const cleanQuestion = String(question || '').trim();
        const cleanAnswer = String(answer || '').trim();
        if (cleanQuestion.length < 1 || cleanQuestion.length > 128) return { ok: false, error: 'Question must be 1–128 characters.' };
        if (cleanAnswer.length < 1 || cleanAnswer.length > 128) return { ok: false, error: 'Backup answer must be 1–128 characters.' };
        return await this._call('setRecoveryQuestion', { question: cleanQuestion, answer: cleanAnswer, currentPassword: String(currentPassword || '') });
    },

    async verifyRecoveryAnswer(answer) {
        const req = this._requireSession();
        if (!req.ok) return req;
        return await this._call('verifyRecoveryAnswer', { answer: String(answer || '') });
    },

    async changePassword({ currentPassword = '', recoveryAnswer = '', newPassword = '' } = {}) {
        const req = this._requireSession();
        if (!req.ok) return req;
        const password = String(newPassword || '');
        if (password.length < 10 || password.length > 128) return { ok: false, error: 'New password must be at least 10 characters (maximum 128).' };
        const result = await this._call('changePassword', {
            currentPassword: String(currentPassword || ''),
            recoveryAnswer: String(recoveryAnswer || ''),
            newPassword: password,
        });
        if (result.ok && result.token) this._setSession(result.username || req.session.username, result.token);
        return result;
    },

    async changeUsername({ newUsername = '', currentPassword = '' } = {}) {
        const req = this._requireSession();
        if (!req.ok) return req;
        const cleanName = String(newUsername || '').trim();
        if (!/^[a-zA-Z0-9_]{3,17}$/.test(cleanName)) return { ok: false, error: 'Username must be 3–17 letters, numbers, or underscores.' };
        const result = await this._call('changeUsername', { newUsername: cleanName, currentPassword: String(currentPassword || '') });
        if (result.ok && result.username) this._setSession(result.username, req.session.token);
        return result;
    },

    async resetSaveData({ currentPassword = '', recoveryAnswer = '' } = {}) {
        const req = this._requireSession();
        if (!req.ok) return req;
        const payload = { currentPassword: String(currentPassword || '') };
        // Backup is optional. Do not send an empty recoveryAnswer: some server
        // implementations treat a present-but-empty answer as a failed check.
        const answer = String(recoveryAnswer || '');
        if (answer) payload.recoveryAnswer = answer;
        return await this._call('resetSaveData', payload);
    },

    async deleteAccount({ currentPassword = '', recoveryAnswer = '' } = {}) {
        const req = this._requireSession();
        if (!req.ok) return req;
        const payload = { currentPassword: String(currentPassword || '') };
        const answer = String(recoveryAnswer || '');
        if (answer) payload.recoveryAnswer = answer;
        const result = await this._call('deleteAccount', payload);
        if (result.ok) {
            this._stopSessionMonitor();
            sessionStorage.removeItem(this._SESSION_KEY);
            localStorage.removeItem(this._SESSION_KEY);
            window.dispatchEvent(new Event('voidhopAuthChanged'));
        }
        return result;
    },
};

// Other modules (leaderboards, settings, etc.) look the client up on `window`.
window.Auth = Auth;
// Resume validation when this page itself is restored with a saved tab session.
if (Auth.getSession()) Auth.startSessionMonitor();
