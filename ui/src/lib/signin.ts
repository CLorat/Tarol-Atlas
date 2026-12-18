// How the app signs in (D-78). The host says at run time (GET /api/sign-in, AtlasSignIn.BrowserSettings): without Entra ID
// the app calls the API as before (Development and the test site sign every request in themselves); with it the app signs in
// with Tarol-Svelte's Entra ID preset and passes its token provider to the client. One image serves both.
import type { TokenProvider } from '@clorat/tarol-client';
import type { createOidc, Oidc } from '@clorat/tarol-oidc';
import type { entraId } from '@clorat/tarol-oidc/entra-id';

/** Entra ID's ids as the host names them: no secret, the browser login is a public client with PKCE. */
export interface EntraIdSettings {
    readonly tenantId: string;
    readonly clientId: string;
    readonly apiScope: string;
    readonly instance?: string;
}

/** What `/api/sign-in` answers. */
export interface SignInSettings {
    readonly entraId: EntraIdSettings | null;
}

/** The OIDC library, loaded only when Entra ID is configured (the app without it does not carry it). */
export interface OidcLibrary {
    readonly createOidc: typeof createOidc;
    readonly entraId: typeof entraId;
}

const off: SignInSettings = { entraId: null };

/** Reads the host's sign-in settings; a host that does not answer them (an older one) has no Entra ID. */
export async function readSignIn(fetcher: typeof fetch = fetch): Promise<SignInSettings> {
    const response = await fetcher('/api/sign-in');
    if (!response.ok) return off;
    return (await response.json()) as SignInSettings;
}

async function loadOidc(): Promise<OidcLibrary> {
    const [core, preset] = await Promise.all([import('@clorat/tarol-oidc'), import('@clorat/tarol-oidc/entra-id')]);
    return { createOidc: core.createOidc, entraId: preset.entraId };
}

/** The signed-in app's login: its tokens for the client, and the login itself (sign-out). */
export interface SignedIn {
    readonly tokens: TokenProvider;
    readonly oidc: Oidc;
}

/**
 * Signs in when the settings name Entra ID, else `undefined` (nothing is loaded, the client calls without a token). At
 * start-up: takes the callback of a login, else restores the session (a silent redirect), else starts a login.
 */
export async function signIn(
    settings: SignInSettings,
    here: URL,
    load: () => Promise<OidcLibrary> = loadOidc,
): Promise<SignedIn | undefined> {
    const entra = settings.entraId;
    if (!entra) return undefined;
    const library = await load();
    const oidc = library.createOidc(
        library.entraId({
            tenantId: entra.tenantId,
            clientId: entra.clientId,
            apiScope: entra.apiScope,
            redirectUri: here.origin + here.pathname,
            ...(entra.instance ? { instance: entra.instance } : {}),
        }),
    );
    const result = await oidc.handleRedirect(here.href);
    if (result.kind === 'signed-in') {
        history.replaceState(null, '', result.returnTo);
    } else if (result.kind === 'signed-out') {
        // the silent restore found no session at Entra: a login; any other refusal (access denied) stays signed out
        if (result.error === 'login_required' || result.error === 'interaction_required')
            await oidc.login(result.returnTo);
    } else if (!oidc.session()) {
        await oidc.restore();
    }
    return { tokens: oidc.provider, oidc };
}
