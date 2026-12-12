import { expect, test, type Page } from '@playwright/test';
import { choose, queryBar } from './filters';

// Identity (D-29) on the seeded example landscape: AD corp in Frankfurt, Entra ID in the cloud (users synchronised from AD
// corp, sign-in federated to it), a Keycloak for the webshop's customers, and the own user stores of the document archive
// and the ERP. The tests run in order on one server; what one changes it changes back.
const rows = (page: Page) => page.locator('table[role=grid] tbody tr:not([aria-hidden])');
const column = async (page: Page, index: number): Promise<string[]> =>
    (await rows(page).locator(`td:nth-child(${index})`).allTextContents()).map((s) => s.trim());
const row = (page: Page, name: string) => rows(page).filter({ has: page.getByRole('link', { name, exact: true }) });

test('identity providers: where each runs, MFA, and whom it takes users from and trusts', async ({ page }) => {
    await page.goto('/#/identity-providers');
    await expect(rows(page)).toHaveCount(5);
    expect(await column(page, 1)).toEqual(['AD corp', 'Archive users', 'Customer login', 'Entra ID', 'ERP users']);
    const entra = row(page, 'Entra ID');
    await expect(entra).toContainText('Cloud');
    await expect(entra).toContainText('example.onmicrosoft.com');
    // AD corp gives its users to Entra and is trusted by it: what fails with it
    const ad = row(page, 'AD corp');
    await expect(ad).toContainText('Frankfurt DC');
    await expect(ad.locator('td').nth(8)).toHaveText('Entra ID');
    await expect(ad.locator('td').nth(9)).toHaveText('Entra ID');

    await choose(page, 'Runs at', 'Cloud');
    expect(await column(page, 1)).toEqual(['Entra ID']);
    await choose(page, 'Runs at', 'All');
    await queryBar(page).fill('mfa:no kind:other-identity-provider');
    expect(await column(page, 1)).toEqual(['Customer login']);
});

test("the model's tab: the applications' own user stores (D-29)", async ({ page }) => {
    await page.goto('/#/identity-providers');
    await page.getByRole('tab', { name: 'Own user stores' }).click();
    expect(await column(page, 1)).toEqual(['Archive users', 'ERP users']);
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
