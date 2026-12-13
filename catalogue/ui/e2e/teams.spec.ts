import { expect, test, type Page } from '@playwright/test';
import { choose } from './filters';

// Teams and people (D-42, D-43) on the seeded example landscape: six teams (Platform, Network, Payments, CRM, Data &
// Analytics, Security) with two or three people each, and an owner team on every owned item. The tests run in order on
// one server; what one changes it changes back.
const rows = (page: Page) => page.locator('table[role=grid] tbody tr:not([aria-hidden])');
const column = async (page: Page, index: number): Promise<string[]> =>
    (await rows(page).locator(`td:nth-child(${index})`).allTextContents()).map((s) => s.trim());
const row = (page: Page, name: string) => rows(page).filter({ has: page.getByRole('link', { name, exact: true }) });

test('teams: their members, how to reach them, and what each owns', async ({ page }) => {
    await page.goto('/#/teams');
    await expect(rows(page)).toHaveCount(8);
    expect(await column(page, 1)).toEqual([
        'CRM',
        'Data & Analytics',
        'Facilities',
        'Network',
        'Payments',
        'Platform',
        'Production IT',
        'Security',
    ]);
    const payments = row(page, 'Payments');
    await expect(payments).toContainText('Elif Yılmaz, Paul Richter, Tobias Lang');
    await expect(payments).toContainText('#team-payments');
    // systems owned, in use: Document Archive, ERP, Webshop, Webshop Test
    await expect(payments.locator('td').nth(6)).toHaveText('4');
    await choose(page, 'Owns', 'Regimes');
    expect(await column(page, 1)).toEqual(['Payments', 'Security']);
});

test("a team's page shows everything it owns", async ({ page }) => {
    await page.goto('/#/teams');
    await row(page, 'Network').getByRole('link', { name: 'Network', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Network', level: 1 })).toBeVisible();
    await expect(page.getByRole('main')).toContainText('network@example.com');
    await expect(page.getByRole('region', { name: 'Segments' })).toContainText('FRA DMZ');
});

test('every list with an owner has the owner team as a column and a facet (D-43)', async ({ page }) => {
    await page.goto('/#/systems');
    await choose(page, 'Owner team', 'Payments');
    expect(await column(page, 1)).toEqual(['Document Archive', 'ERP', 'Webshop', 'Webshop Test']);
    await page.getByRole('link', { name: 'Payments', exact: true }).first().click();
    await expect(page.getByRole('heading', { name: 'Payments', level: 1 })).toBeVisible();
    for (const [path, team, first] of [
        ['/#/hosts', 'Platform', 'app-fra1-01'],
        ['/#/segments', 'Network', 'Corporate WLAN'],
        ['/#/vendors', 'Platform', 'Mainhaus Colocation'],
        ['/#/wireless', 'Platform', 'Corp'],
    ] as const) {
        await page.goto(path);
        await choose(page, 'Owner team', team);
        expect((await column(page, 1))[0]).toBe(first);
    }
});

test('people: their teams and where they sign in', async ({ page }) => {
    await page.goto('/#/people');
    await expect(rows(page)).toHaveCount(16);
    // Anna Berg is in two teams and signs in at AD corp
    const anna = row(page, 'Anna Berg');
    await expect(anna).toContainText('Platform, Security');
    await expect(anna).toContainText('AD corp');
    await choose(page, 'Teams', 'Network');
    expect(await column(page, 1)).toEqual(['Lukas Brandt', 'Sofia Neumann']);
});
