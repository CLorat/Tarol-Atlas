import { expect, test, type Page } from '@playwright/test';
import { choose } from './filters';

// Operations (D-49) on the seeded example landscape: the Webshop is watched in Grafana, alerts go to Payments, Platform
// patches its operating systems and middleware; the CRM (RTO 1 h) has no monitoring recorded and is supported in business
// hours only; HR has nothing recorded. The tests change nothing.
const rows = (page: Page) => page.locator('table[role=grid] tbody tr:not([aria-hidden])');
const column = async (page: Page, index: number): Promise<string[]> =>
    (await rows(page).locator(`td:nth-child(${index})`).allTextContents()).map((s) => s.trim());
const row = (page: Page, name: string) => rows(page).filter({ has: page.getByRole('gridcell', { name, exact: true }) });

test('systems: monitoring, logging and SIEM, alerts, support hours and who patches what, and the gaps', async ({
    page,
}) => {
    await page.goto('/#/systems');
    const shop = row(page, 'Webshop');
    await expect(shop.getByRole('link', { name: 'Grafana' })).toHaveAttribute(
        'href',
        'https://grafana.example.org/d/shop',
    );
    await expect(shop).toContainText('OS: Platform, middleware: Platform, application: Payments');
    await expect(shop).toContainText('24/7');

    await choose(page, 'RTO under 4 h, business-hours support', 'Yes');
    expect(await column(page, 1)).toEqual(['CRM']);
    await choose(page, 'RTO under 4 h, business-hours support', 'All');
    await choose(page, 'Live, not monitored', 'Yes');
    const unmonitored = await column(page, 1);
    expect(unmonitored).toContain('CRM');
    expect(unmonitored).toContain('HR');
    expect(unmonitored).not.toContain('Webshop');
    await choose(page, 'Live, not monitored', 'All');
    await choose(page, 'SIEM', 'Yes');
    expect(await column(page, 1)).toEqual(['ERP', 'Integration Platform', 'Webshop']);
});

test("a system's page shows how it is operated", async ({ page }) => {
    await page.goto('/#/systems');
    await page.getByRole('link', { name: 'Webshop', exact: true }).first().click();
    const ops = page.locator('dl').filter({ hasText: 'Support hours' });
    await expect(ops.getByRole('link', { name: 'Grafana' })).toBeVisible();
    await expect(ops).toContainText('Payments');
    await expect(ops).toContainText('24/7');
    await page.goto('/#/systems');
    await page.getByRole('link', { name: 'CRM', exact: true }).first().click();
    await expect(page.locator('dl').filter({ hasText: 'Support hours' })).toContainText('Business hours');
});
