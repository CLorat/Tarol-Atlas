import { expect, test, type Page } from '@playwright/test';
import { choose } from './filters';

// The data systems hold (D-35) and the compliance regimes they fall under (D-36), on the seeded example landscape: the CRM
// holds personal data, HR special categories, the Webshop payment card data under PCI DSS; CRM Test holds a copy of the
// CRM's personal data. The tests run in order on one server; what one changes it changes back.
const rows = (page: Page) => page.locator('table[role=grid] tbody tr:not([aria-hidden])');
const column = async (page: Page, index: number): Promise<string[]> =>
    (await rows(page).locator(`td:nth-child(${index})`).allTextContents()).map((s) => s.trim());
const row = (page: Page, name: string) => rows(page).filter({ has: page.getByRole('gridcell', { name, exact: true }) });

test('systems: classification, data categories and regimes as columns and filters', async ({ page }) => {
    await page.goto('/#/systems');
    await expect(row(page, 'HR')).toContainText('Special categories of personal data (GDPR Art. 9)');
    await expect(row(page, 'Webshop')).toContainText('PCI DSS');
    await choose(page, 'Data categories', 'Payment card data');
    expect(await column(page, 1)).toEqual(['Webshop']);
    await choose(page, 'Data categories', 'All');
    await choose(page, 'Classification', 'Strictly confidential');
    expect(await column(page, 1)).toEqual(['Document Archive', 'HR']);
});

test('systems: confidentiality below what the data suggests, and personal data outside production', async ({
    page,
}) => {
    await page.goto('/#/systems');
    // HR's special categories ask for very high; it has high: shown, not reported (D-22)
    await expect(row(page, 'HR')).toContainText('Very high (has High)');
    await choose(page, 'Confidentiality below data', 'Yes');
    const below = await column(page, 1);
    expect(below).toContain('HR');
    expect(below).toContain('Warehouse');
    expect(below).not.toContain('CRM');
    await choose(page, 'Confidentiality below data', 'All');
    await choose(page, 'Personal data outside production', 'Yes');
    expect(await column(page, 1)).toEqual(['CRM Test']);
});

test('components: where personal data goes, and the systems it comes from', async ({ page }) => {
    await page.goto('/#/components');
    // Reporting's ETL reads the CRM's database; the warehouse it writes holds the CRM's customers too
    await expect(row(page, 'reporting-etl')).toContainText('Personal data (from CRM');
    await expect(row(page, 'dwh')).toContainText('Personal data (from CRM');
    // the development ETL reads production's warehouse, and with it the personal data
    await expect(row(page, 'reporting-dev-etl')).toContainText('Personal data (from CRM');
    await choose(page, 'Data from', 'HR');
    expect(await column(page, 2)).toEqual(['hr-db', 'hr-web']);
});

test('regimes: a list of their own, with the systems under each', async ({ page }) => {
    await page.goto('/#/regimes');
    await expect(rows(page)).toHaveCount(4);
    await expect(row(page, 'PCI DSS')).toContainText('Webshop');
    await expect(row(page, 'GDPR')).toContainText('HR');
});

test("a system's data is shown on its page and described there", async ({ page }) => {
    await page.goto('/#/systems');
    await page.getByRole('link', { name: 'Warehouse', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Warehouse', level: 1 })).toBeVisible();
    const data = page.locator('dl.data');
    await expect(data).toContainText('Internal');
    await expect(data).toContainText('Personal data');
    await expect(data).toContainText('GDPR');

    const describe = async (classification: string) => {
        await page.getByRole('button', { name: 'Actions' }).click();
        await page.getByRole('menuitem', { name: 'Describe data held' }).click();
        const form = page.getByRole('dialog', { name: 'Describe data held' });
        await form.getByLabel('Data classification').selectOption({ label: classification });
        await form.getByRole('button', { name: 'Describe data held' }).click();
        await expect(form).toBeHidden();
    };
    await describe('Confidential');
    await expect(data).toContainText('Confidential');
    await expect(data).toContainText('Personal data');
    await expect(page.getByRole('list', { name: 'History' })).toContainText('Data held described');
    // back to the seed's
    await describe('Internal');
    await expect(data).toContainText('Internal');
});
