// Login (ADR-003 §1): the server says which identity provider it trusts (GET /api/auth); the app logs in there with
// @clorat/tarol-oidc (authorization code with PKCE, tokens in memory) and sends the token with every API call.
// The login code is loaded only when the server has a provider (a read-only deployment does not pay for it).
import type { Oidc } from '@clorat/tarol-oidc';
import { useTokens } from './api';

export interface AtlasUser {
    id: string;
    name: string;
    email?: string;
}

/** `GET /api/auth` (Auth/AtlasAuth.cs `AuthInfo`). */
export interface AuthInfo {
    provider: 'none' | 'zitadel' | 'entra';
    authority?: string;
    clientId?: string;
    scopes: string[];
    projectId?: string;
    allowHttp?: boolean;
    user?: AtlasUser;
    /** `viewer`, `editor`. */
    roles: string[];
    /** The source is a git repository, so edit sessions are possible. */
    editing: boolean;
}

export type AuthState =
    | { kind: 'ready'; info: AuthInfo; logout?: () => Promise<void> }
    | { kind: 'login'; info: AuthInfo; login: () => Promise<void>; error?: string };

async function fetchInfo(token?: string | null): Promise<AuthInfo> {
    const response = await fetch(new URL('api/auth', document.baseURI), {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!response.ok) throw new Error(`GET /api/auth: ${String(response.status)}`);
    return (await response.json()) as AuthInfo;
}

async function oidcFor(info: AuthInfo): Promise<Oidc> {
    const { createOidc } = await import('@clorat/tarol-oidc');
    const common = {
        issuer: info.authority ?? '',
        clientId: info.clientId ?? '',
        redirectUri: new URL('auth/callback', document.baseURI).href,
        postLogoutRedirectUri: new URL('.', document.baseURI).href,
        allowHttp: info.allowHttp === true,
    };
    if (info.provider === 'zitadel') {
        const { zitadel } = await import('@clorat/tarol-oidc/zitadel');
        return createOidc(zitadel({ ...common, projectId: info.projectId ?? '' }));
    }
    // Microsoft Entra ID: the API's scope (api://<app>/.default) gives an access token for the API with its app roles
    return createOidc({ ...common, scopes: ['openid', 'profile', 'email', 'offline_access', ...info.scopes] });
}

/**
 * Finds out whether a login is needed and completes one coming back from the identity provider. Without a provider the
 * app is read-only for everyone; with one nothing is shown before the login.
 */
export async function startAuth(): Promise<AuthState> {
    const info = await fetchInfo();
    if (info.provider === 'none') return { kind: 'ready', info };

    const oidc = await oidcFor(info);
    const login = (): Promise<void> => oidc.login(location.pathname + location.search);
    const result = await oidc.handleRedirect();
    if (result.kind === 'signed-in') history.replaceState(null, '', result.returnTo);
    if (result.kind === 'signed-out') return { kind: 'login', info, login, error: result.error };
    if (!oidc.session()) {
        // tokens live in memory: after a reload ask the provider silently, once
        const restored = await oidc.restore(location.pathname + location.search);
        if (restored === 'redirected') return new Promise(() => undefined);
        return { kind: 'login', info, login, error: 'The identity provider cannot be reached.' };
    }

    useTokens(oidc.provider);
    const token = await oidc.provider.token();
    return { kind: 'ready', info: await fetchInfo(token), logout: () => oidc.logout() };
}
