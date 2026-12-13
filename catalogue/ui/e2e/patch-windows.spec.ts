import { expect, test, type Page } from '@playwright/test';
import { choose } from './filters';

// Patch windows (D-32) on the seeded example landscape: "Tuesday night" (weekly; web, app, int, wms-ham), "After Patch
// Tuesday" (the Saturday after the second Tuesday; db, sql, win, ora, nas) and "Quarterly Saturday" (erp, arch and the
// decommissioned intranet-01). The CRM runs on win-fra1-01 and sql-fra1-01, both after Patch Tuesday. The dates depend on
// the day the tests run, so they are checked by their form. The tests run in order on one server; what one changes it
// changes back.
const rows = (page: Page) => page.locator('table[role=grid] tbody tr:not([aria-hidden])');
const column = async (page: Page, index: number): Promise<string[]> =>
    (await rows(page).locator(`td:nth-child(${index})`).allTextContents()).map((s) => s.trim());
const row = (page: Page, name: string) => rows(page).filter({ has: page.getByRole('gridcell', { name, exact: true }) });
const coming = /\d{4}-\d{2}-\d{2} \d{2}:\d{2}–/;

test('patch windows: schedule, next window, hosts and what goes down', async ({ page }) => {
    await page.goto('/#/patch-windows');
    // and the two firewall windows (D-38)
    await expect(rows(page)).toHaveCount(5);
    const weekly = row(page, 'Tuesday night');
    await expect(weekly).toContainText('Every Tuesday, 22:00, 4 h');
    await expect(weekly).toContainText(coming);
    const pt = row(page, 'After Patch Tuesday');
    await expect(pt).toContainText('Monthly, 4 days after the second Tuesday, 06:00, 4 h');
    await expect(pt).toContainText('CRM, CRM Test, Document Archive, ERP, HR, Printing, Reporting, Warehouse, Webshop');
    await expect(row(page, 'Quarterly Saturday')).toContainText('Quarterly (Jan, Apr, Jul, Oct), the first Saturday');
    await choose(page, 'Frequency', 'Weekly');
    expect(await column(page, 1)).toEqual(['Tuesday night']);
});

test("a window's page lists its hosts", async ({ page }) => {
    await page.goto('/#/patch-windows');
    await page.getByRole('link', { name: 'After Patch Tuesday', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'After Patch Tuesday', level: 1 })).toBeVisible();
    const hosts = page.locator('table[role=grid]').last();
    for (const name of ['db-fra1-01', 'sql-fra1-01', 'win-fra1-01', 'ora-fra1-01', 'nas-fra1-01'])
        await expect(hosts.getByRole('link', { name, exact: true })).toBeVisible();
});

test("what goes down: the systems on a window's hosts, and those that need them", async ({ page }) => {
    await page.goto('/#/patch-impact');
    await choose(page, 'Patch window', 'Tuesday night');
    // the integration platform runs on int-fra1-01 alone; the ERP needs its order events along the links
    await expect(row(page, 'Integration Platform')).toContainText('Down: runs on its hosts');
    await expect(row(page, 'ERP')).toContainText('Needs what goes down');
    await expect(row(page, 'ERP')).toContainText('Integration Platform/order-events');
    // Printing goes down through its printers, whose firmware is updated in the window (D-62)
    await expect(row(page, 'Printing')).toContainText('Printer MUC 2.14');
    await choose(page, 'How', 'Down: runs on its hosts');
    // the test and development hosts are patched on Tuesday night too (D-34), and the printers' firmware (D-62)
    expect(await column(page, 3)).toEqual([
        'Building access',
        'CRM Test',
        'Integration Platform',
        'Printing',
        'Reporting',
        'Reporting Dev',
        'Warehouse',
        'Webshop',
        'Webshop Test',
    ]);
});

test('upcoming windows: the next four weeks, earliest first', async ({ page }) => {
    await page.goto('/#/patch-calendar');
    // the rows come with the snapshot: wait for them before reading the column (allTextContents doesn't wait)
    await expect(rows(page).first()).toBeVisible();
    const when = await column(page, 1);
    // every week's Tuesday night at least four times, and the dates in order
    expect(when.length).toBeGreaterThanOrEqual(4);
    expect([...when].sort()).toEqual(when);
    await choose(page, 'Patch window', 'Tuesday night');
    expect(new Set(await column(page, 2))).toEqual(new Set(['Tuesday']));
});

test('systems: one window for all hosts; hosts: the window and its next coming', async ({ page }) => {
    await page.goto('/#/systems');
    await choose(page, 'One window for all hosts', 'Yes');
    // the CRM (RTO 1 h) and HR each run on two hosts, both after Patch Tuesday; the integration platform, Reporting Dev and Webshop
    // Test on one each, as do the building access, printing and line 3's SCADA (D-62)
    expect(await column(page, 1)).toEqual([
        'Building access',
        'CRM',
        'HR',
        'Integration Platform',
        'Printing',
        'Production line 3 (SCADA)',
        'Reporting Dev',
        'Webshop Test',
    ]);
    await expect(row(page, 'CRM')).toContainText('After Patch Tuesday');
    await choose(page, 'One window for all hosts', 'Runs on no host');
    expect(await column(page, 1)).toEqual(['Legacy Intranet']);

    await page.goto('/#/hosts');
    await expect(row(page, 'sql-fra1-01')).toContainText('After Patch Tuesday');
    await expect(row(page, 'sql-fra1-01')).toContainText(coming);
    await choose(page, 'Patch window', 'Quarterly Saturday');
    expect(await column(page, 1)).toEqual(['arch-fra1-01', 'erp-fra1-01', 'intranet-01', 'scada-ham-01']);
});

test("a host's window is chosen among the active windows, and a window with hosts is not retired", async ({ page }) => {
    await page.goto('/#/hosts');
    await page.getByRole('link', { name: 'sql-fra1-01', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'sql-fra1-01', level: 1 })).toBeVisible();
    const assign = async (window: string) => {
        await page.getByRole('button', { name: 'Actions' }).click();
        await page.getByRole('menuitem', { name: 'Assign patch window' }).click();
        const form = page.getByRole('dialog', { name: 'Assign patch window' });
        await form.getByLabel('Patch window').selectOption({ label: window });
        await form.getByRole('button', { name: 'Assign patch window' }).click();
        await expect(form).toBeHidden();
    };
    await assign('Tuesday night · Weekly · Europe/Berlin');
    await expect(page.getByRole('main')).toContainText('Tuesday night');
    await page.goto('/#/systems');
    await choose(page, 'One window for all hosts', 'Yes');
    // CRM Test's database moved along with the CRM's to Tuesday night, where its web front end is (D-34)
    expect(await column(page, 1)).toEqual([
        'Building access',
        'CRM Test',
        'Integration Platform',
        'Printing',
        'Production line 3 (SCADA)',
        'Reporting Dev',
        'Webshop Test',
    ]);
    // back to the seed's
    await page.goto('/#/hosts');
    await page.getByRole('link', { name: 'sql-fra1-01', exact: true }).click();
    await assign('After Patch Tuesday · Monthly · Europe/Berlin');

    // a window with active hosts is not retired (D-32)
    await page.goto('/#/patch-windows');
    await page.getByRole('link', { name: 'Quarterly Saturday', exact: true }).click();
    await page.getByRole('button', { name: 'Actions' }).click();
    await page.getByRole('menuitem', { name: 'Retire patch window' }).click();
    const form = page.getByRole('dialog', { name: 'Retire patch window' });
    await form.getByRole('button', { name: 'Retire patch window' }).click();
    await expect(form).toContainText('Active hosts are still patched in this window');
});
