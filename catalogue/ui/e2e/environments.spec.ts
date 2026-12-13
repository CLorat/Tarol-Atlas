import { expect, test, type Page } from '@playwright/test';
import { choose } from './filters';

// Environments (D-34) on the seeded example landscape: every system production but CRM Test and Webshop Test (QA/Test) and
// Reporting Dev (Development). CRM Test's database runs on the production SQL server; Webshop Test publishes to
// production's order-events, Reporting Dev reads production's dwh. The tests run in order on one server; what one
// changes it changes back.
const rows = (page: Page) => page.locator('table[role=grid] tbody tr:not([aria-hidden])');
const column = async (page: Page, index: number): Promise<string[]> =>
    (await rows(page).locator(`td:nth-child(${index})`).allTextContents()).map((s) => s.trim());
// a row by the name in its first column (the owner team CRM is a link in other rows too, D-43)
const row = (page: Page, name: string) =>
    rows(page).filter({ has: page.locator('td:first-child').getByRole('link', { name, exact: true }) });

test('systems: the environment as a column and a filter', async ({ page }) => {
    await page.goto('/#/systems');
    await expect(row(page, 'CRM Test')).toContainText('QA/Test');
    await expect(row(page, 'CRM')).toContainText('Production');
    await choose(page, 'Environment', 'QA/Test');
    expect(await column(page, 1)).toEqual(['CRM Test', 'Webshop Test']);
    await choose(page, 'Environment', 'Development');
    expect(await column(page, 1)).toEqual(['Reporting Dev']);
});

test("components and hosts: their systems' environments; a host shared by production and test shows both", async ({
    page,
}) => {
    await page.goto('/#/components');
    await choose(page, 'Environment', 'Development');
    expect(await column(page, 2)).toEqual(['reporting-dev-etl']);

    await page.goto('/#/hosts');
    await expect(row(page, 'sql-fra1-01')).toContainText('Production, QA/Test');
    await expect(row(page, 'test-fra1-01')).toContainText('QA/Test');
    await choose(page, 'Environment', 'QA/Test');
    expect(await column(page, 1)).toEqual(['sql-fra1-01', 'test-fra1-01']);
});

test('links: where a link crosses environments, marked, never a finding', async ({ page }) => {
    await page.goto('/#/components/links');
    await choose(page, 'Across environments', 'Yes, between two environments');
    expect(await column(page, 1)).toEqual(['Reporting Dev/reporting-dev-etl', 'Webshop Test/shop-test-api']);
    await expect(row(page, 'Webshop Test/shop-test-api')).toContainText('QA/Test → Production');
    await expect(row(page, 'Reporting Dev/reporting-dev-etl')).toContainText('Development → Production');
});

test('the map and the network view show one environment when asked', async ({ page }) => {
    await page.goto('/#/map');
    const map = page.getByRole('figure', { name: 'Landscape map' });
    await expect(map.locator('g.system')).toHaveCount(15);
    await page.getByLabel('Environment').selectOption({ label: 'QA/Test' });
    await expect(map.locator('g.system')).toHaveCount(2);
    await expect(page.getByText(/^2 systems, 5 components, \d+ arrows$/)).toBeVisible();
    await page.getByLabel('Environment').selectOption({ label: 'Production' });
    await expect(map.locator('g.system')).toHaveCount(12);

    await page.goto('/?view=network#/map');
    await expect(page.locator('p.status')).toContainText('16 hosts');
    await page.getByLabel('Environment').selectOption({ label: 'QA/Test' });
    // the test host and the production SQL server with CRM Test's database
    await expect(page.locator('p.status')).toContainText('2 hosts');
});

test("a system's environment is shown on its page and changed there", async ({ page }) => {
    await page.goto('/#/systems');
    await page.getByRole('link', { name: 'Webshop Test' }).click();
    await expect(page.getByRole('heading', { name: 'Webshop Test', level: 1 })).toBeVisible();
    const label = page.locator('.environment');
    await expect(label).toHaveText('Environment: QA/Test');

    const change = async (to: string) => {
        await page.getByRole('button', { name: 'Actions' }).click();
        await page.getByRole('menuitem', { name: 'Change environment' }).click();
        const form = page.getByRole('dialog', { name: 'Change environment' });
        await form.getByLabel('Environment').selectOption({ label: to });
        await form.getByRole('button', { name: 'Change environment' }).click();
        await expect(form).toBeHidden();
    };
    await change('Development');
    await expect(label).toHaveText('Environment: Development');
    await expect(page.getByRole('list', { name: 'History' })).toContainText('Environment changed');
    // back to the seed's
    await change('QA/Test');
    await expect(label).toHaveText('Environment: QA/Test');
});
