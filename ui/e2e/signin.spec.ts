// D-120: the sign-in with Entra ID switched on, against a fake Entra ID (Playwright routes: the host's /api/sign-in names it,
// its discovery, authorize and token endpoints answer as Entra does). The Development host signs every request in itself, so
// the API answers whatever token comes; /api/me is faked where the account must have no role. Screenshots with SCREENSHOTS=1.
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';

const tenant = '0b6a3f1e-5c2d-4e8f-9a7b-1c2d3e4f5a6b';
const login = 'https://login.fake.test/';
const issuer = `${login}${tenant}/v2.0`;
const root = 'http://127.0.0.1:5174/';
const out = join(import.meta.dirname, '..', '..', 'docs', 'screenshots');
// the documentation's screenshots at twice the pixels, as screenshots.spec.ts takes them
if (process.env['SCREENSHOTS']) test.use({ deviceScaleFactor: 2 });
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };

interface Fake {
    /** The `redirect_uri` of every authorize request, in order. */
    readonly redirects: string[];
}

const b64 = (value: object): string => Buffer.from(JSON.stringify(value)).toString('base64url');

/**
 * Entra ID with Atlas's registration: `answer` decides what the authorize endpoint sends back to the redirect URI for a
 * request with or without `prompt=none` (an error code, or `code` for a sign-in).
 */
async function fakeEntra(page: Page, answer: (silent: boolean) => string, roles = ['viewer']): Promise<Fake> {
    const fake: Fake = { redirects: [] };
    let nonce = '';
    await page.route('**/api/sign-in', (route) =>
        route.fulfill({
            json: {
                entraId: {
                    tenantId: tenant,
                    clientId: 'atlas',
                    apiScope: 'api://atlas/access_as_user',
                    instance: login,
                },
            },
        }),
    );
    await page.route(`${login}**`, async (route) => {
        const request = route.request();
        const url = new URL(request.url());
        if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
        if (url.pathname.endsWith('/.well-known/openid-configuration'))
            return route.fulfill({
                headers: cors,
                json: {
                    issuer,
                    authorization_endpoint: `${login}${tenant}/oauth2/v2.0/authorize`,
                    token_endpoint: `${login}${tenant}/oauth2/v2.0/token`,
                    end_session_endpoint: `${login}${tenant}/oauth2/v2.0/logout`,
                    jwks_uri: `${login}${tenant}/discovery/v2.0/keys`,
                    response_types_supported: ['code'],
                    id_token_signing_alg_values_supported: ['RS256'],
                },
            });
        if (url.pathname.endsWith('/authorize')) {
            if (request.method() === 'HEAD') return route.fulfill({ status: 200, headers: cors });
            fake.redirects.push(url.searchParams.get('redirect_uri') ?? '');
            nonce = url.searchParams.get('nonce') ?? '';
            const back = new URL(url.searchParams.get('redirect_uri') ?? root);
            back.searchParams.set('state', url.searchParams.get('state') ?? '');
            const what = answer(url.searchParams.get('prompt') === 'none');
            back.searchParams.set(what === 'code' ? 'code' : 'error', what === 'code' ? 'the-code' : what);
            return route.fulfill({ status: 302, headers: { location: back.href } });
        }
        if (url.pathname.endsWith('/token')) {
            const now = Math.floor(Date.now() / 1000);
            const claims = {
                iss: issuer,
                aud: 'atlas',
                sub: 'pairwise',
                oid: '7d1c9e2a-0000-4000-8000-000000000001',
                tid: tenant,
                name: 'Ada Lovelace',
                preferred_username: 'ada@nordwind.example',
                roles,
                nonce,
                iat: now,
                exp: now + 3600,
            };
            // no signature check: oauth4webapi takes the ID token of a token response over TLS as it is (OIDC Core 3.1.3.7)
            const idToken = `${b64({ alg: 'RS256', typ: 'JWT' })}.${b64(claims)}.c2ln`;
            return route.fulfill({
                headers: cors,
                json: { token_type: 'Bearer', access_token: 'access', expires_in: 3600, id_token: idToken },
            });
        }
        if (url.pathname.endsWith('/logout')) return route.fulfill({ status: 302, headers: { location: root } });
        return route.fulfill({ status: 404 });
    });
    return fake;
}

async function shot(page: Page, name: string): Promise<void> {
    if (process.env['SCREENSHOTS']) await page.screenshot({ path: join(out, name) });
}

// the owner's report: no login button. A deep link keeps the one registered redirect URI, and Entra's refusal is shown
test('a refused sign-in shows why and a button to sign in', async ({ page }) => {
    const fake = await fakeEntra(page, (silent) => (silent ? 'login_required' : 'access_denied'));
    const api: string[] = [];
    page.on('request', (r) => {
        const path = new URL(r.url()).pathname;
        if (path.startsWith('/api/') && path !== '/api/sign-in') api.push(path);
    });
    await page.goto('/index.html#/diagrams/processes');
    await expect(page.getByRole('heading', { name: 'Sign in to Atlas', level: 1 })).toBeVisible();
    await expect(page.getByRole('alert')).toContainText('not allowed to use Atlas');
    await expect(page.getByRole('button', { name: 'Sign in with Microsoft' })).toBeVisible();
    expect(fake.redirects).toEqual([root, root]);
    // the owner: a landing page, no menu and no calls of the API while nobody is signed in
    await expect(page.getByRole('navigation')).toHaveCount(0);
    expect(api).toEqual([]);
    expect(page.url()).toBe(`${root}index.html#/diagrams/processes`);
    await shot(page, 'signin-refused.png');
});

// the owner's second report: on the root, signed in at Microsoft but not yet consented, the silent restore answers
// consent_required; the app goes on to Microsoft's sign-in instead of showing its menu without a token
test('the root goes on to Microsoft when the silent sign-in needs the person', async ({ page }) => {
    const fake = await fakeEntra(page, (silent) => (silent ? 'consent_required' : 'code'));
    await page.goto('/');
    await expect(page.getByRole('region', { name: 'To do' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();
    expect(fake.redirects).toEqual([root, root]);
});

test('a signed-in person sees their name and can sign out, back on the page they opened', async ({ page }) => {
    const fake = await fakeEntra(page, () => 'code');
    await page.goto('/#/sites');
    await expect(page.locator('tbody tr').first()).toBeVisible();
    await expect(page.getByText('Ada Lovelace')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();
    expect(fake.redirects).toEqual([root]);
    expect(new URL(page.url()).hash).toBe('#/sites');
    await shot(page, 'signin-signed-in.png');
});

// a user without viewer or editor: said so, not an app full of empty lists
test('an account without an Atlas role is told to ask for one', async ({ page }) => {
    await fakeEntra(page, () => 'code', []);
    await page.route('**/api/me', (route) => route.fulfill({ json: { roles: [], subject: 'ada' } }));
    await page.goto('/');
    await expect(page.getByRole('alert')).toContainText('has no Atlas role');
    await expect(page.getByText('Signed in as Ada Lovelace')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Sign in with another account' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'To do' })).toHaveCount(0);
    await shot(page, 'signin-no-role.png');
});
