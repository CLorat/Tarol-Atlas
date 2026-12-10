import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

// The lists on the seeded example landscape (catalogue/seed/example-landscape.json).
const rows = (page: Page) => page.locator('table[role=grid] tbody tr:not([aria-hidden])');
const column = async (page: Page, index: number): Promise<string[]> =>
    (await rows(page).locator(`td:nth-child(${index})`).allTextContents()).map((s) => s.trim());

test('systems: filter by a protection need, sort by components', async ({ page }) => {
    await page.goto('/#/systems');
    await expect(rows(page)).toHaveCount(8);
    await page.getByLabel('Availability').selectOption({ label: 'Very high' });
    await expect(page.getByText('2 of 8')).toBeVisible();
    expect(await column(page, 1)).toEqual(['Integration Platform', 'Webshop']);

    await page.getByRole('button', { name: 'Components' }).click();
    expect(await column(page, 1)).toEqual(['Webshop', 'Integration Platform']);

    await page.getByLabel('Availability').selectOption({ label: 'All' });
    await expect(rows(page)).toHaveCount(8);
    await page.getByRole('button', { name: 'Integrity' }).click();
    expect((await column(page, 1)).slice(0, 2)).toEqual(['Document Archive', 'ERP']);
    await expect(rows(page)).toHaveCount(8);
});

test("the model's tabs: a list with fixed filter values", async ({ page }) => {
    await page.goto('/#/systems');
    await page.getByRole('tab', { name: 'Retiring' }).click();
    // the tab keeps the rows its value picks, and its filter is no choice there
    expect(await column(page, 1)).toEqual(['Document Archive']);
    await expect(page.getByLabel('Lifecycle')).toHaveCount(0);
    await page.getByRole('tab', { name: 'All' }).click();
    await expect(rows(page)).toHaveCount(8);
    await expect(page.getByLabel('Lifecycle')).toBeVisible();

    // the active links are the firewall rules (D-18): every link of the seed is active
    await page.goto('/#/components/links');
    await page.getByRole('tab', { name: 'Firewall rules' }).click();
    await expect(rows(page)).toHaveCount(28);
    await expect(page.getByLabel('State')).toHaveCount(0);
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
    await page.getByLabel('Support').selectOption({ label: 'Ended' });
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
    await page.getByLabel('Own assessment').selectOption({ label: 'Own assessment' });
    await expect(rows(page)).toHaveCount(1);
});

test('CSV holds exactly the rows shown', async ({ page }) => {
    await page.goto('/#/stores');
    await page.getByLabel('Kind').selectOption({ label: 'File share' });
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
    await page.getByLabel('Authentication').selectOption({ label: 'None (anonymous)' });
    await expect(rows(page)).toHaveCount(1);
    // the names of both ends are the server list's copied columns
    expect(await column(page, 1)).toEqual(['Webshop/shop-api']);
    expect(await column(page, 3)).toEqual(['Webshop/shop-images']);
    // where it attaches: the target's interface, whose protocol, port and transport a firewall rule opens (D-18)
    expect(await column(page, 4)).toEqual(['nfs']);
    expect(await column(page, 5)).toEqual(['NFS']);
    expect(await column(page, 6)).toEqual(['TCP 2049']);

    await page.getByLabel('Authentication').selectOption({ label: 'Service account' });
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
    await page.getByLabel('Kind').selectOption({ label: 'TLS client' });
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
    await page.getByLabel('DPA').selectOption({ label: 'No' });
    expect(await column(page, 1)).toEqual(['Kundenwerk', 'Rhein IT Services']);
});

test('findings: every finding in one list, worst first', async ({ page }) => {
    await page.goto('/#/findings');
    await expect(rows(page).first().locator('td').nth(2)).toHaveText('certificate-expired');
    await page.getByLabel('Code').selectOption('vendor-without-dpa');
    await expect(rows(page)).toHaveCount(1);
    await expect(rows(page)).toContainText('Rhein IT Services sees confidential data (CRM, ERP)');
});

test("the findings follow another person's change without a reload (pushed, N-10)", async ({ page, request }) => {
    // the change goes to the host directly, not through the page: only the push can tell the page
    const host = 'http://127.0.0.1:5080/api';
    const accounts = (await (await request.get(`${host}/accounts?limit=200`)).json()) as {
        items: { id: string; name: string }[];
    };
    const account = accounts.items.find((a) => a.name === 'svc-shop-api')?.id ?? '';
    const finding = page.getByRole('row').filter({ hasText: 'with the disabled account svc-shop-api' });

    await page.goto('/#/findings');
    await expect(rows(page).first()).toBeVisible();
    await expect(finding).toHaveCount(0);
    expect((await request.post(`${host}/accounts/${account}/disable-account`, { data: {} })).ok()).toBe(true);
    // two links use the account
    await expect(finding).toHaveCount(2);
    expect((await request.post(`${host}/accounts/${account}/enable-account`, { data: {} })).ok()).toBe(true);
    await expect(finding).toHaveCount(0);
});
