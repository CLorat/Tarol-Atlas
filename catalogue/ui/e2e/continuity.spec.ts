import { expect, test, type Page } from '@playwright/test';
import { choose, queryBar } from './filters';

// Continuity (D-30) on the seeded example landscape: every live system has an RTO and an RPO, from 1 h (Webshop, CRM,
// Integration Platform) to 1 week (Reporting); the retired intranet and the test and development systems have none. The tests run in order on one server; what
// one changes it changes back.
const rows = (page: Page) => page.locator('table[role=grid] tbody tr:not([aria-hidden])');
const column = async (page: Page, index: number): Promise<string[]> =>
    (await rows(page).locator(`td:nth-child(${index})`).allTextContents()).map((s) => s.trim());
const row = (page: Page, name: string) => rows(page).filter({ has: page.getByRole('gridcell', { name, exact: true }) });

test('systems: RTO and RPO as columns and filters, strictest first', async ({ page }) => {
    await page.goto('/#/systems');
    await choose(page, 'RTO', '1 h');
    expect(await column(page, 1)).toEqual(['CRM', 'Integration Platform', 'Production line 3 (SCADA)', 'Webshop']);
    await expect(queryBar(page)).toHaveValue('rto:1-h');
    // the retired intranet, and the test and development systems (D-34), have none
    await choose(page, 'RTO', '(none)');
    expect(await column(page, 1)).toEqual(['CRM Test', 'Legacy Intranet', 'Reporting Dev', 'Webshop Test']);
    await choose(page, 'RTO', 'All');
    await choose(page, 'RPO', '1 day');
    expect(await column(page, 1)).toEqual(['Document Archive', 'Reporting']);
    await choose(page, 'RPO', 'All');
    // sorted by RTO: the strictest first, the system without one last
    await page.getByRole('columnheader', { name: /^RTO/ }).getByRole('button').click();
    const sorted = await column(page, 1);
    expect(sorted.slice(0, 4).sort()).toEqual(['CRM', 'Integration Platform', 'Production line 3 (SCADA)', 'Webshop']);
    expect(sorted.at(-5)).toBe('Reporting');
    expect(sorted.slice(-4).sort()).toEqual(['CRM Test', 'Legacy Intranet', 'Reporting Dev', 'Webshop Test']);
});

test('components: the strictest objective of every system that uses it, and the system it comes from', async ({
    page,
}) => {
    await page.goto('/#/components');
    // the CRM's database is used by the Webshop (15 min of data) through crm-api: it needs the Webshop's RPO
    await expect(row(page, 'crm-db')).toContainText('15 min (from Webshop)');
    await expect(row(page, 'crm-web')).not.toContainText('(from');
    // the archive's share is mounted by the ERP: its stricter objectives travel down the link
    await expect(row(page, 'archive-share')).toContainText('4 h (from ERP)');
    await choose(page, 'Objectives from', 'ERP');
    expect(await column(page, 2)).toContain('archive-share');
});

test("hosts: a host's strictest RTO, and the component that needs it", async ({ page }) => {
    await page.goto('/#/hosts');
    await expect(row(page, 'sql-fra1-01')).toContainText('1 h (CRM/crm-db)');
    await expect(row(page, 'arch-fra1-01')).toContainText('3 days (Document Archive/archive-db)');
    await choose(page, 'Strictest RTO', '4 h');
    expect(await column(page, 1)).toEqual(['access-muc-01', 'erp-fra1-01', 'ora-fra1-01', 'wms-ham-01']);
    // a decommissioned host runs nothing; the test and development hosts run systems without objectives (D-34)
    await choose(page, 'Strictest RTO', '(none)');
    expect(await column(page, 1)).toEqual(['dev-fra1-01', 'intranet-01', 'test-fra1-01']);
});

test("a system's objectives are set on its page and its components follow", async ({ page }) => {
    await page.goto('/#/systems');
    await page.getByRole('link', { name: 'Reporting', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Reporting', level: 1 })).toBeVisible();
    const objectives = page.locator('dl').filter({ hasText: 'Recovery time (RTO)' });
    await expect(objectives).toContainText('1 week');
    await expect(objectives).toContainText("Rebuilt from the sources overnight; nobody decides on today's numbers.");

    const set = async (rto: string, reason: string) => {
        await page.getByRole('button', { name: 'Actions' }).click();
        await page.getByRole('menuitem', { name: 'Set recovery objectives' }).click();
        const form = page.getByRole('dialog', { name: 'Set recovery objectives' });
        await form.getByLabel('Recovery time').selectOption({ label: rto });
        await form.getByLabel('Reason').fill(reason);
        await form.getByRole('button', { name: 'Set recovery objectives' }).click();
        await expect(form).toBeHidden();
    };
    await set('8 h', 'Month-end close');
    await expect(objectives).toContainText('8 h');
    await expect(page.locator('table.components')).toContainText('8 h');
    await expect(page.getByRole('list', { name: 'History' })).toContainText('Month-end close');
    // back to the seed's
    await set('1 week', "Rebuilt from the sources overnight; nobody decides on today's numbers.");
    await expect(objectives).toContainText('1 week');
});
