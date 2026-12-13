import { expect, test, type Page } from '@playwright/test';
import { choose } from './filters';

// What is affected (D-46) on the seeded example landscape: app-fra1-01 runs the Webshop's api and search (RTO 1 h) and the
// Warehouse's api (RTO 4 h). The tests change nothing.
const summary = (page: Page) => page.getByTestId('impact-summary');
const systems = (page: Page) => page.locator('table.affected tbody tr th');

test("a host's page opens what goes down with it: a sentence, the systems most critical first, the chain", async ({
    page,
}) => {
    await page.goto('/#/hosts');
    await page.getByRole('link', { name: 'app-fra1-01', exact: true }).click();
    await page.getByRole('link', { name: 'What is affected?' }).click();
    await expect(page).toHaveURL(/\?impact=host%3A[0-9a-f-]{36}#\/impact$/);
    await expect(summary(page)).toHaveText(
        'Patching host app-fra1-01 affects 2 systems, 1 of them with an RTO under 4 h.',
    );
    // the Webshop's subsystems hit (D-67): its api, search and accounts run there, its storefront needs them
    await expect(systems(page)).toHaveText(['Webshop / Accounts, Catalogue, Checkout', 'Warehouse']);
    await expect(page.locator('table.affected tbody tr').first()).toContainText('Payments');
    await expect(page.getByRole('figure', { name: /takes with it/ })).toBeVisible();
    // the page is its URL: a reload shows the same
    await page.reload();
    await expect(summary(page)).toHaveText(/^Patching host app-fra1-01 affects 2 systems/);
});

test('copy the link, or the sentence and the table as text', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.goto('/#/hosts');
    await page.getByRole('link', { name: 'app-fra1-01', exact: true }).click();
    await page.getByRole('link', { name: 'What is affected?' }).click();
    await page.getByRole('button', { name: 'Copy link' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Link copied.' })).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(page.url());
    await page.getByRole('button', { name: 'Copy as text' }).click();
    const text = await page.evaluate(() => navigator.clipboard.readText());
    expect(text.split('\n')[0]).toBe('Patching host app-fra1-01 affects 2 systems, 1 of them with an RTO under 4 h.');
    expect(text).toContain('Webshop / Accounts, Catalogue, Checkout\tDown\t1 h\tVery high\tPayments\t');
});

test("what a list's rows shown take down: the hosts in the database segment", async ({ page }) => {
    await page.goto('/#/hosts');
    await choose(page, 'Segment', 'FRA Database');
    await page.getByRole('link', { name: 'What is affected?' }).click();
    await expect(page).toHaveURL(/list=hosts.*show=impact.*#\/impact$/);
    await expect(summary(page)).toHaveText(/^Losing the 4 rows of Hosts affects \d+ systems/);
    // the Webshop's database is there: the shop is down
    await expect(page.locator('table.affected tbody tr').filter({ hasText: 'Webshop' })).toContainText('Down');
});

test("a system, a framework's major and a line between sites have their own sentence", async ({ page }) => {
    await page.goto('/#/systems');
    await page.getByRole('link', { name: 'Integration Platform' }).click();
    await page.getByRole('link', { name: 'What is affected?' }).click();
    await expect(summary(page)).toHaveText(/^An outage of Integration Platform affects \d+ systems/);
    await expect(page.locator('table.affected tbody tr').filter({ hasText: 'ERP' })).toContainText(
        'Needs what goes down',
    );

    await page.goto('/#/frameworks');
    await page.getByRole('link', { name: 'Ubuntu', exact: true }).first().click();
    await page.getByRole('link', { name: 'What is affected by Ubuntu 24.04?' }).click();
    await expect(summary(page)).toHaveText(/^Patching Ubuntu 24.04 affects \d+ systems/);

    await page.goto('/#/site-connections');
    await page.getByRole('link', { name: 'VPN Hamburg – Frankfurt', exact: true }).click();
    await page.getByRole('link', { name: 'What is affected?' }).click();
    await expect(summary(page)).toHaveText(/^Losing the connection VPN Hamburg – Frankfurt affects/);
});

test('a firewall alone affects nothing while its HA partner stays up; the pair does (D-38, D-39)', async ({ page }) => {
    await page.goto('/#/network-devices');
    await page.getByRole('link', { name: 'fw-fra-1', exact: true }).click();
    await page.getByRole('link', { name: 'What is affected?' }).click();
    await expect(summary(page)).toHaveText('Losing network device fw-fra-1 affects no system.');

    await page.goto('/#/network-devices');
    await choose(page, 'HA group', 'fw-fra');
    await page.getByRole('link', { name: 'What is affected?' }).click();
    await expect(summary(page)).toHaveText(/^Losing the 2 rows of Network devices affects \d+ systems/);
    await expect(page.locator('table.affected tbody tr').filter({ hasText: 'Webshop' })).toContainText('Loses a link');
});

test('a core switch takes down what runs behind a switch cut off with it (D-40)', async ({ page }) => {
    // acc-ham-1 hangs on core-ham-1 alone; wms-ham-01 on it runs the Warehouse's scanner gateway
    await page.goto('/#/network-devices');
    await page.getByRole('link', { name: 'core-ham-1', exact: true }).click();
    await page.getByRole('link', { name: 'What is affected?' }).click();
    await expect(systems(page).first()).toBeVisible();
    await expect(page.locator('table.affected tbody tr').filter({ hasText: 'Warehouse' })).toBeVisible();
});
