import { expect, test, type Page } from '@playwright/test';
import { also, choose, queryBar } from './filters';

// Identity (D-29, D-31, D-32) on the seeded example landscape: AD corp in Frankfurt, Entra ID in the cloud (users
// synchronised from AD corp, sign-in federated to it, MFA for everyone), a Keycloak for the webshop's customers, Payflow's
// merchant portal, and the own stores of the document archive, the ERP, the shop search and the warehouse API. Every system
// has a way in: staff through Entra ID or AD corp, the ERP's partners and the archive's staff with their own passwords. The
// accounts and client networks name their provider. The tests run in order on one server; what one changes it changes back.
const rows = (page: Page) => page.locator('table[role=grid] tbody tr:not([aria-hidden])');
const column = async (page: Page, index: number): Promise<string[]> =>
    (await rows(page).locator(`td:nth-child(${index})`).allTextContents()).map((s) => s.trim());
const row = (page: Page, name: string) => rows(page).filter({ has: page.getByRole('link', { name, exact: true }) });

test('identity providers: where each runs, MFA, and whom it takes users from and trusts', async ({ page }) => {
    await page.goto('/#/identity-providers');
    await expect(rows(page)).toHaveCount(8);
    expect(await column(page, 1)).toEqual([
        'AD corp',
        'Archive users',
        'Customer login',
        'Entra ID',
        'ERP users',
        'Payflow merchant portal',
        'Shop search keys',
        'WMS API keys',
    ]);
    const entra = row(page, 'Entra ID');
    await expect(entra).toContainText('Cloud');
    await expect(entra).toContainText('example.onmicrosoft.com');
    // AD corp gives its users to Entra and is trusted by it: what fails with it
    const ad = row(page, 'AD corp');
    await expect(ad).toContainText('Frankfurt DC');
    await expect(ad.locator('td').nth(8)).toHaveText('Entra ID');
    await expect(ad.locator('td').nth(9)).toHaveText('Entra ID');

    await choose(page, 'Runs at', 'Cloud');
    expect(await column(page, 1)).toEqual(['Entra ID', 'Payflow merchant portal']);
    await choose(page, 'Runs at', 'All');
    await queryBar(page).fill('mfa:no kind:other-identity-provider');
    expect(await column(page, 1)).toEqual(['Customer login']);
});

test("the model's tab: the applications' own user stores (D-29)", async ({ page }) => {
    await page.goto('/#/identity-providers');
    await page.getByRole('tab', { name: 'Own user stores' }).click();
    expect(await column(page, 1)).toEqual(['Archive users', 'ERP users', 'Shop search keys', 'WMS API keys']);
});

test("a provider's page: its site, and the providers that take users from it or trust it", async ({ page }) => {
    await page.goto('/#/identity-providers');
    await row(page, 'AD corp').getByRole('link', { name: 'AD corp', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'AD corp', level: 1 })).toBeVisible();
    await expect(page.getByRole('main')).toContainText('corp.example.com');
    for (const heading of ['Take their users from it', 'Trust it']) {
        const section = page.getByRole('region', { name: heading });
        await expect(section).toContainText('Entra ID');
    }
});

test('sign-ins: every way in, through which provider, for whom, with SSO and MFA (D-31)', async ({ page }) => {
    await page.goto('/#/sign-ins');
    await expect(rows(page)).toHaveCount(10);
    // the ERP: staff through Entra ID (which asks for MFA), Nordwerk's support with the ERP's own passwords
    await choose(page, 'System', 'ERP');
    await expect(rows(page)).toHaveCount(2);
    await expect(rows(page).filter({ hasText: 'Partners' })).toContainText('Local password');
    await expect(rows(page).filter({ hasText: 'Staff' })).toContainText('Yes (provider)');
    await choose(page, 'System', 'All');
    // which systems use AD corp?
    await choose(page, 'Identity provider', 'AD corp');
    expect(await column(page, 1)).toEqual(['Integration Platform', 'Legacy Intranet', 'Warehouse']);
    // which applications still have their own passwords? (the model's tab)
    await choose(page, 'Identity provider', 'All');
    await page.getByRole('tab', { name: 'Own passwords' }).click();
    expect(await column(page, 1)).toEqual(['Document Archive', 'ERP']);
});

test('systems: their sign-in, own passwords and staff without MFA, as columns and filters (D-31, D-22)', async ({
    page,
}) => {
    await page.goto('/#/systems');
    await choose(page, 'Own passwords', 'Yes');
    expect(await column(page, 1)).toEqual(['Document Archive', 'ERP']);
    await choose(page, 'Own passwords', 'All');
    await choose(page, 'Staff MFA', 'No');
    expect(await column(page, 1)).toEqual(['Document Archive', 'Integration Platform', 'Legacy Intranet', 'Warehouse']);
    await choose(page, 'Staff MFA', 'All');
    await choose(page, 'Sign-in', 'Customer login');
    await also(page, 'Sign-in', 'ERP users');
    expect(await column(page, 1)).toEqual(['ERP', 'Webshop']);
});

test("a system's page names its ways in", async ({ page }) => {
    await page.goto('/#/systems');
    await row(page, 'ERP').getByRole('link', { name: 'ERP', exact: true }).click();
    const section = page.getByRole('region', { name: 'Sign-in' });
    await expect(section).toContainText('Partners ERP users · Local password');
    await expect(section).toContainText('Staff Entra ID · SAML');
});

test("a provider isn't retired while systems sign in through it (D-31)", async ({ page }) => {
    await page.goto('/#/identity-providers');
    await expect(row(page, 'AD corp')).toContainText('Integration Platform, Legacy Intranet, Warehouse');
    await row(page, 'AD corp').getByRole('link', { name: 'AD corp', exact: true }).click();
    await expect(page.getByRole('region', { name: 'Systems signing in through it' })).toContainText('Warehouse');
    await page.getByRole('button', { name: 'Actions' }).click();
    await page.getByRole('menuitem', { name: 'Retire identity provider' }).click();
    const form = page.getByRole('dialog', { name: 'Retire identity provider' });
    await form.getByRole('button', { name: 'Retire identity provider' }).click();
    await expect(form).toContainText(
        'Systems still sign their users in through this provider; remove those sign-ins first.',
    );
});

test('everything that breaks if Entra ID is down is one page (D-32)', async ({ page }) => {
    await page.goto('/#/identity-providers');
    await row(page, 'Entra ID').getByRole('link', { name: 'Entra ID', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Entra ID', level: 1 })).toBeVisible();
    const systems = page.getByRole('region', { name: 'Systems signing in through it' });
    for (const s of ['CRM', 'ERP', 'Reporting', 'Webshop']) await expect(systems).toContainText(s);
    const accounts = page.getByRole('region', { name: 'Accounts in it' });
    for (const a of ['svc-integration-hub', 'svc-webshop', 'svc-wms']) await expect(accounts).toContainText(a);
    const remote = page.getByRole('region', { name: 'Remote access signing in through it' });
    for (const n of ['Admins', 'Field staff']) await expect(remote).toContainText(n);
});

test('accounts and remote access name their identity provider (D-32)', async ({ page }) => {
    await page.goto('/#/accounts');
    await choose(page, 'Identity provider', 'AD corp');
    await expect(rows(page)).toHaveCount(9);
    await expect(rows(page).first()).toContainText('AD corp');
    await page.goto('/#/client-networks');
    await expect(row(page, 'Partner Nordwerk')).toContainText('AD corp');
    await choose(page, 'Signs in with', 'Entra ID');
    expect(await column(page, 1)).toEqual(['Admins', 'Field staff']);
    // the provider list counts them too
    await page.goto('/#/identity-providers');
    await expect(row(page, 'AD corp')).toContainText('Partner Nordwerk');
});
