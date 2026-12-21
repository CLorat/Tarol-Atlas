import type { TokenProvider } from '@clorat/tarol-client';
import type { Oidc, OidcSession, RedirectResult } from '@clorat/tarol-oidc';
import { describe, expect, it, vi } from 'vitest';
import { appEn } from './messages';
import { access, readSignIn, redirectUri, signIn, signInMessage, type OidcLibrary } from './signin';

const here = new URL('https://atlas.example/');
const provider: TokenProvider = { token: () => 'token', tenant: () => 'tenant' };
const entra = { entraId: { tenantId: 't', clientId: 'c', apiScope: 's' } };

function library(redirect: RedirectResult = { kind: 'none' }, session: Partial<OidcSession> | null = null) {
    const oidc = {
        provider,
        handleRedirect: vi.fn(() => Promise.resolve(redirect)),
        session: vi.fn(() => session),
        restore: vi.fn(() => Promise.resolve<'redirected' | 'offline'>('redirected')),
        login: vi.fn(() => Promise.resolve()),
        logout: vi.fn(() => Promise.resolve()),
    };
    const lib = {
        createOidc: vi.fn(() => oidc as unknown as Oidc),
        entraId: vi.fn((options: unknown) => options),
    };
    return { oidc, lib, load: vi.fn(() => Promise.resolve(lib as unknown as OidcLibrary)) };
}

describe('sign-in', () => {
    // the test site and Development: no Entra ID, the app calls the API as before and never loads the login
    it('without Entra ID signs nobody in and loads nothing', async () => {
        const { load } = library();
        expect(await signIn({ entraId: null }, here, load)).toEqual({ kind: 'off' });
        expect(load).not.toHaveBeenCalled();
    });

    it('with Entra ID uses the preset with the site root as redirect URI', async () => {
        const { lib, oidc, load } = library();
        const settings = { tenantId: 't', clientId: 'c', apiScope: 'api://c/access_as_user' };
        const state = await signIn({ entraId: settings }, here, load);
        expect(lib.entraId).toHaveBeenCalledWith({
            ...settings,
            redirectUri: 'https://atlas.example/',
            postLogoutRedirectUri: 'https://atlas.example/',
        });
        // no callback, no session: a silent restore, on its way to Entra
        expect(oidc.restore).toHaveBeenCalledWith('/');
        expect(state).toEqual({ kind: 'redirecting' });
    });

    // the owner's report (D-120): a deep link's path was the redirect URI, which Entra ID refuses (AADSTS50011)
    it('keeps the one registered redirect URI on a deep link and comes back to the page', async () => {
        const deep = new URL('https://atlas.example/index.html?x=1#/diagrams/processes');
        const { lib, oidc, load } = library();
        await signIn(entra, deep, load);
        expect(lib.entraId).toHaveBeenCalledWith(expect.objectContaining({ redirectUri: 'https://atlas.example/' }));
        expect(oidc.restore).toHaveBeenCalledWith('/index.html?x=1#/diagrams/processes');
        expect(redirectUri(deep)).toBe('https://atlas.example/');
    });

    it('starts a login back to the page when the silent restore finds no session', async () => {
        const { oidc, load } = library({ kind: 'signed-out', returnTo: '/#/sites', error: 'login_required' });
        expect(await signIn(entra, here, load)).toEqual({ kind: 'redirecting' });
        expect(oidc.login).toHaveBeenCalledWith('/#/sites');
    });

    // the owner's second report: signed in at Microsoft without having consented, the silent restore answers
    // consent_required; before, the app then showed its menu without a token
    it('starts a login for every answer that needs the person', async () => {
        for (const error of ['interaction_required', 'consent_required', 'account_selection_required']) {
            const { oidc, load } = library({ kind: 'signed-out', returnTo: '/', error });
            expect(await signIn(entra, here, load), error).toEqual({ kind: 'redirecting' });
            expect(oidc.login).toHaveBeenCalledWith('/');
        }
    });

    it('shows the landing page when the start-up fails outright', async () => {
        const { oidc, load } = library();
        oidc.handleRedirect.mockRejectedValue(new TypeError('Failed to fetch'));
        expect(await signIn(entra, here, load)).toMatchObject({ kind: 'signed-out', error: 'start_failed' });
    });

    it('signs in with the name from the ID token', async () => {
        const { load } = library(
            { kind: 'signed-in', returnTo: '/#/sites' },
            { subject: 'oid', claims: { name: 'Ada Lovelace', preferred_username: 'ada@example.org' } },
        );
        const state = await signIn(entra, here, load);
        expect(state.kind).toBe('signed-in');
        if (state.kind !== 'signed-in') return;
        expect(state.tokens).toBe(provider);
        expect(state.account.user).toBe('Ada Lovelace');
    });

    // was silent before D-120: no message, no button; now the sign-in page shows both
    it('stays signed out with Entra’s error, and its button signs in back to the page', async () => {
        const { oidc, load } = library({ kind: 'signed-out', returnTo: '/#/sites', error: 'access_denied' });
        const state = await signIn(entra, here, load);
        expect(state).toMatchObject({ kind: 'signed-out', error: 'access_denied' });
        expect(oidc.login).not.toHaveBeenCalled();
        if (state.kind !== 'signed-out') return;
        await state.signIn();
        expect(oidc.login).toHaveBeenCalledWith({ returnTo: '/#/sites', prompt: 'select_account' });
    });

    it('stays signed out when Entra cannot be reached', async () => {
        const { oidc, load } = library();
        oidc.restore.mockResolvedValue('offline');
        expect(await signIn(entra, here, load)).toMatchObject({ kind: 'signed-out', error: 'offline' });
    });

    it('reads no Entra ID from a host that does not answer', async () => {
        const fetcher = vi.fn(() => Promise.resolve(new Response('', { status: 404 })));
        expect(await readSignIn(fetcher)).toEqual({ entraId: null });
    });
});

describe('sign-in messages', () => {
    it('says each error in plain words, and names the code it has no sentence for', () => {
        expect(signInMessage('access_denied')).toBe('signin.error.access_denied');
        expect(signInMessage('offline')).toBe('signin.error.offline');
        expect(signInMessage('mystery')).toBe('signin.error.other');
        expect(signInMessage(null)).toBe('signin.intro');
    });

    it('has a text for every message it names', () => {
        const codes = [
            'access_denied',
            'consent_required',
            'invalid_client',
            'invalid_request',
            'invalid_scope',
            'unauthorized_client',
            'unsupported_response_type',
            'server_error',
            'temporarily_unavailable',
            'invalid_response',
            'state_mismatch',
            'offline',
            'start_failed',
            'other',
        ];
        for (const code of codes) expect(appEn[signInMessage(code)], code).toBeDefined();
        expect(appEn['signin.error.other']).toContain('{error}');
    });
});

describe('access with Entra ID', () => {
    const read = (roles: string[]) => ({ ready: true, value: { roles }, violation: undefined });

    it('lets a viewer or editor in, also while /api/me loads', () => {
        expect(access(read(['viewer']))).toBe('ok');
        expect(access({ ready: false, value: undefined, violation: undefined })).toBe('ok');
    });

    it('says the account has no role instead of showing empty lists', () => {
        expect(access(read([]))).toBe('no-role');
        expect(access({ ready: false, value: undefined, violation: { kind: 'error', code: 'Auth.Forbidden' } })).toBe(
            'no-role',
        );
    });

    it('says the sign-in expired when the API answers 401', () => {
        expect(
            access({ ready: true, value: read(['viewer']).value, violation: { kind: 'error', code: 'Auth.Required' } }),
        ).toBe('expired');
    });
});
