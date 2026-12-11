import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { chip, choose } from './filters';

// The lists on the seeded example landscape (catalogue/seed/example-landscape.json).
const rows = (page: Page) => page.locator('table[role=grid] tbody tr:not([aria-hidden])');
const column = async (page: Page, index: number): Promise<string[]> =>
    (await rows(page).locator(`td:nth-child(${index})`).allTextContents()).map((s) => s.trim());

test('systems: filter by a protection need, sort by components', async ({ page }) => {
    await page.goto('/#/systems');
    await expect(rows(page)).toHaveCount(8);
    await choose(page, 'Availability', 'Very high');
    await expect(page.getByText('2 of 8')).toBeVisible();
    expect(await column(page, 1)).toEqual(['Integration Platform', 'Webshop']);

    await page.getByRole('button', { name: 'Components' }).click();
    expect(await column(page, 1)).toEqual(['Webshop', 'Integration Platform']);

    await choose(page, 'Availability', 'All');
    await expect(rows(page)).toHaveCount(8);
    await page.getByRole('grid').getByRole('button', { name: 'Integrity' }).click(); // the header, not the Integrity chip
    expect((await column(page, 1)).slice(0, 2)).toEqual(['Document Archive', 'ERP']);
    await expect(rows(page)).toHaveCount(8);
});

test("the model's tabs: a list with fixed filter values", async ({ page }) => {
    await page.goto('/#/systems');
    await page.getByRole('tab', { name: 'Sunset' }).click();
    // the tab keeps the rows its value picks, and its filter is no choice there
    expect(await column(page, 1)).toEqual(['Document Archive']);
    await expect(chip(page, 'Lifecycle')).toHaveCount(0);
    await page.getByRole('tab', { name: 'All' }).click();
    await expect(rows(page)).toHaveCount(8);
    await expect(chip(page, 'Lifecycle')).toBeVisible();

    // the active links are the firewall rules (D-18): every link of the seed is active
    await page.goto('/#/components/links');
    await page.getByRole('tab', { name: 'Firewall rules' }).click();
    await expect(rows(page)).toHaveCount(28);
    await expect(chip(page, 'State')).toHaveCount(0);
});

test('components: what a component needs and what needs it', async ({ page }) => {
    await page.goto('/#/components');
    await expect(rows(page)).toHaveCount(29);
    await page.getByLabel('Search').fill('shop-db');
    // shop-api needs shop-db, so the search finds both rows
    await expect(rows(page)).toHaveCount(2);
    const row = rows(page).filter({ has: page.getByRole('gridcell', { name: 'shop-db', exact: true }) });
    await expect(row).toContainText('PostgreSQL 16');
    await expect(row).toContainText('Webshop/shop-api (reads and writes)');
});

test('frameworks by major: ended support first', async ({ page }) => {
    await page.goto('/#/frameworks');
    await expect(rows(page).first()).toContainText('Ended');
    await choose(page, 'Support', 'Ended');
    for (const support of await column(page, 5)) expect(support).toBe('Ended');
});

test('stores: protection needs inherited from the systems served, or their own', async ({ page }) => {
    await page.goto('/#/stores');
    // erp-db serves ERP (integrity very high) and Reporting
    const erp = rows(page).filter({ has: page.getByRole('gridcell', { name: 'erp-db', exact: true }) });
    await expect(erp).toContainText('ERP, Reporting');
    await expect(erp.locator('td:nth-child(5)')).toHaveText('Very high');
    // archive-share: availability lowered by its own assessment, the rest inherited from Document Archive and ERP
    const share = rows(page).filter({ has: page.getByRole('gridcell', { name: 'archive-share', exact: true }) });
    await expect(share.locator('td:nth-child(6)')).toHaveText('Normal (own)');
    await expect(share).toContainText('Document Archive, ERP');
    await choose(page, 'Own assessment', 'Own assessment');
    await expect(rows(page)).toHaveCount(1);
});

test('CSV holds exactly the rows shown', async ({ page }) => {
    await page.goto('/#/stores');
    await choose(page, 'Kind', 'File share');
    const shown = await rows(page).count();
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download CSV' }).click();
    const file = await download;
    expect(file.suggestedFilename()).toBe('databases-and-shares.csv');
    const text = (await readFile(await file.path(), 'utf8')).replace(/^\uFEFF/, '');
    const lines = text.trimEnd().split('\r\n');
    expect(lines[0]).toBe(
        'System,Name,Kind,Confidentiality,Integrity,Availability,Serves systems,Own assessment,Engine,Used by',
    );
    expect(lines).toHaveLength(shown + 1);
    for (const line of lines.slice(1)) expect(line).toContain('File share');
});

test('links: the interface a link reaches its target at, and how it authenticates', async ({ page }) => {
    await page.goto('/#/components/links');
    await expect(rows(page)).toHaveCount(28);
    await choose(page, 'Authentication', 'None (anonymous)');
    await expect(rows(page)).toHaveCount(1);
    // the names of both ends are the server list's copied columns
    expect(await column(page, 1)).toEqual(['Webshop/shop-api']);
    expect(await column(page, 3)).toEqual(['Webshop/shop-images']);
    // where it attaches: the target's interface, whose protocol, port and transport a firewall rule opens (D-18)
    expect(await column(page, 4)).toEqual(['nfs']);
    expect(await column(page, 5)).toEqual(['NFS']);
    expect(await column(page, 6)).toEqual(['TCP 2049']);

    await choose(page, 'Authentication', 'Service account');
    await page.getByLabel('Search').fill('svc-reporting-etl');
    await expect(rows(page)).toHaveCount(3);
});

test('accounts: whose an account is, what uses it, when its secret is due', async ({ page }) => {
    await page.goto('/#/accounts');
    await expect(rows(page)).toHaveCount(15);
    await page.getByLabel('Search').fill('svc-wms');
    await expect(rows(page)).toHaveCount(2);
    await expect(rows(page).filter({ hasText: 'svc-wms-api' })).toContainText('Warehouse/wms-api → Warehouse/wms-db');
    // a secret changed on 2026-04-01 every 180 days was due on 2026-09-28
    await expect(rows(page).filter({ hasNotText: 'svc-wms-api' })).toContainText('2026-09-28');
});

test('certificates: soonest expiry first, where each is installed', async ({ page }) => {
    await page.goto('/#/certificates');
    await expect(rows(page)).toHaveCount(6);
    expect((await column(page, 1)).slice(0, 2)).toEqual(['archive.corp.example', '*.corp.example']);
    await choose(page, 'Kind', 'TLS client');
    await expect(rows(page)).toHaveCount(1);
    // the active accounts that authenticate with it: the Certificates list's rollup over the Accounts list
    expect(await column(page, 7)).toEqual(['svc-erp-batch']);
});

test('vendors: notice dates, data processing agreements, what they make and support', async ({ page }) => {
    await page.goto('/#/vendors');
    await expect(rows(page)).toHaveCount(6);
    await expect(rows(page).filter({ hasText: 'Rhein IT Services' })).toContainText('2026-12-31 (1m)');
    // the Vendors list's rollups: systems it supports, systems and components it makes or provides
    await expect(rows(page).filter({ hasText: 'Rhein IT Services' })).toContainText('CRM, ERP, Warehouse');
    await expect(rows(page).filter({ hasText: 'Payflow' })).toContainText('Webshop/payflow');
    await expect(rows(page).filter({ hasText: 'Nordwerk Software' })).toContainText('ERP');
    await choose(page, 'DPA', 'No');
    expect(await column(page, 1)).toEqual(['Kundenwerk', 'Rhein IT Services']);
});

test('a list is a link: its filters, search, sort and tab are in the URL (ADR-005 M2)', async ({ page }) => {
    await page.goto('/#/components');
    await choose(page, 'Kind', 'Database');
    await page.getByRole('searchbox', { name: 'Search' }).fill('shop');
    await page.getByRole('button', { name: 'Name' }).click();
    const kept = await column(page, 2);
    await expect(page).toHaveURL(/\?list=components&kind=Database&q=shop&sort=name&dir=\w+#\/components$/);

    // a reload, or the link in another tab, shows the same rows
    await page.reload();
    await expect(chip(page, 'Kind')).toHaveAccessibleName('Kind: Database');
    await expect(page.getByRole('searchbox', { name: 'Search' })).toHaveValue('shop');
    expect(await column(page, 2)).toEqual(kept);

    // another list starts from its defaults; back returns to the filtered one
    await page.getByRole('navigation').getByRole('link', { name: 'Systems' }).click();
    await expect(rows(page)).toHaveCount(8);
    await page.goBack();
    await expect(chip(page, 'Kind')).toHaveAccessibleName('Kind: Database');
    expect(await column(page, 2)).toEqual(kept);

    // "All" everywhere: the URL is plain again, and a plain link (from before M2) shows every row
    await choose(page, 'Kind', 'All');
    await page.getByRole('searchbox', { name: 'Search' }).fill('');
    await page.goto('/#/components');
    await expect(chip(page, 'Kind')).toHaveAccessibleName('Kind');
});
