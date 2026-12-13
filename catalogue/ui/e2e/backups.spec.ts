import { expect, test, type Page } from '@playwright/test';
import { choose } from './filters';

// Backups, the DR site and redundancy (D-48) on the seeded example landscape: six backups; the CRM's database is backed
// up daily but needs the Webshop's 15 min (never restore-tested), the ERP's database was last restored in August 2025, the
// warehouse's and reporting's backups are rarer than their RPO; the Webshop, ERP and Integration Platform fail over to
// Offenbach DC, the CRM (RTO 1 h) has no DR site. The tests run in order on one server; what one changes it changes back.
const rows = (page: Page) => page.locator('table[role=grid] tbody tr:not([aria-hidden])');
const column = async (page: Page, index: number): Promise<string[]> =>
    (await rows(page).locator(`td:nth-child(${index})`).allTextContents()).map((s) => s.trim());
const row = (page: Page, name: string) => rows(page).filter({ has: page.getByRole('gridcell', { name, exact: true }) });

test('backups: how often against the RPO they must meet, and the last restore test', async ({ page }) => {
    await page.goto('/#/backups');
    await expect(rows(page)).toHaveCount(6);
    await expect(row(page, 'CRM/crm-db')).toContainText('Daily');
    await expect(row(page, 'CRM/crm-db')).toContainText('15 min');
    await choose(page, 'RPO stricter than backups', 'Yes');
    // the archive's share is mounted by the ERP: it inherits the ERP's 15 min (D-30), a daily replica is too rare
    expect(await column(page, 1)).toEqual([
        'CRM/crm-db',
        'Document Archive/archive-share',
        'Reporting',
        'Warehouse/wms-db',
    ]);
    await choose(page, 'RPO stricter than backups', 'All');
    await choose(page, 'Last restore test', 'Never');
    expect(await column(page, 1)).toEqual(['CRM/crm-db']);
    await choose(page, 'Last restore test', 'Older than 12 months');
    expect(await column(page, 1)).toEqual(['ERP/erp-db']);
});

test('systems: backups, the oldest restore test, DR site and redundancy, and the gaps as columns', async ({ page }) => {
    await page.goto('/#/systems');
    await expect(row(page, 'ERP')).toContainText('Offenbach DC (Cold standby)');
    await expect(row(page, 'ERP')).toContainText('2025-08-14');
    await choose(page, 'No DR site for RTO under 4 h', 'Yes');
    expect(await column(page, 1)).toEqual(['CRM', 'Production line 3 (SCADA)']);
    await choose(page, 'No DR site for RTO under 4 h', 'All');
    await choose(page, 'Redundancy', 'Active/active');
    expect(await column(page, 1)).toEqual(['Webshop']);
});

test("a system's page shows its DR site and backups; a restore test is recorded on a backup", async ({ page }) => {
    await page.goto('/#/systems');
    await page.getByRole('link', { name: 'CRM', exact: true }).first().click();
    const objectives = page.locator('dl').filter({ hasText: 'Recovery time (RTO)' });
    await expect(objectives).toContainText('SQL Server full backup');
    await expect(objectives).toContainText('Never');

    const record = async (day: string) => {
        await page.getByRole('link', { name: /SQL Server full backup/ }).click();
        await page.getByRole('button', { name: 'Actions' }).click();
        await page.getByRole('menuitem', { name: 'Record restore test' }).click();
        const form = page.getByRole('dialog', { name: 'Record restore test' });
        await form.getByLabel('Last restore test').fill(day);
        await form.getByRole('button', { name: 'Record restore test' }).click();
        await expect(form).toBeHidden();
        await page.goto('/#/systems');
        await page.getByRole('link', { name: 'CRM', exact: true }).first().click();
    };
    await record('2026-12-01');
    await expect(objectives).toContainText('2026-12-01');
    // back to none recorded
    await record('');
    await expect(objectives).toContainText('Never');
});
