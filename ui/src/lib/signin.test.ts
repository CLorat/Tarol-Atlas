import type { TokenProvider } from '@clorat/tarol-client';
import type { Oidc, RedirectResult } from '@clorat/tarol-oidc';
import { describe, expect, it, vi } from 'vitest';
import { readSignIn, signIn, type OidcLibrary } from './signin';

const here = new URL('https://atlas.example/');
const provider: TokenProvider = { token: () => 'token', tenant: () => 'tenant' };

function library(redirect: RedirectResult = { kind: 'none' }) {
    const oidc = {
        provider,
        handleRedirect: vi.fn(() => Promise.resolve(redirect)),
        session: vi.fn(() => null),
        restore: vi.fn(() => Promise.resolve('redirected' as const)),
        login: vi.fn(() => Promise.resolve()),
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
        expect(await signIn({ entraId: null }, here, load)).toBeUndefined();
        expect(load).not.toHaveBeenCalled();
    });

    it('with Entra ID uses the preset and gives the client its tokens', async () => {
        const { lib, oidc, load } = library();
        const settings = { tenantId: 't', clientId: 'c', apiScope: 'api://c/access_as_user' };
        const signedIn = await signIn({ entraId: settings }, here, load);
        expect(lib.entraId).toHaveBeenCalledWith({ ...settings, redirectUri: 'https://atlas.example/' });
        expect(signedIn?.tokens).toBe(provider);
        // no callback, no session: a silent restore
        expect(oidc.restore).toHaveBeenCalled();
    });

    it('starts a login when the silent restore finds no session', async () => {
        const { oidc, load } = library({ kind: 'signed-out', returnTo: '/#/sites', error: 'login_required' });
        await signIn({ entraId: { tenantId: 't', clientId: 'c', apiScope: 's' } }, here, load);
        expect(oidc.login).toHaveBeenCalledWith('/#/sites');
    });

    it('reads no Entra ID from a host that does not answer', async () => {
        const fetcher = vi.fn(() => Promise.resolve(new Response('', { status: 404 })));
        expect(await readSignIn(fetcher)).toEqual({ entraId: null });
    });
});
