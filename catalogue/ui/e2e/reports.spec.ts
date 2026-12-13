import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

// Reports (E-13, D-74) on the seeded example landscape: 13 live systems; "Yearly review 2027" with Webshop and ERP
// confirmed and HR handed back.
const facts = (page: Page) => page.locator('dl');
const table = (page: Page, name: string) => page.getByRole('table', { name, exact: true });

test('the reports page leads to each report, and a report prints without the app around it', async ({ page }) => {
    await page.goto('/#/reports');
    await expect(page.getByRole('heading', { name: 'Reports', level: 1 })).toBeVisible();
    await page.getByRole('link', { name: 'Protection need and compliance' }).click();
    await expect(page.getByRole('heading', { name: 'Protection need and compliance', level: 1 })).toBeVisible();
    await expect(facts(page)).toContainText(/Live systems\s*13Very/);
    await expect(table(page, 'Compliance regimes').getByRole('row', { name: /^PCI DSS/ })).toContainText('Webshop');
    // the strictest systems first
    await expect(table(page, 'Live systems by protection need').locator('tbody tr').first()).toContainText('ERP');

    // printed: the menu, the header and the buttons are gone, the report stays
    await page.emulateMedia({ media: 'print' });
    await expect(page.getByRole('navigation')).toBeHidden();
    await expect(page.getByRole('button', { name: 'Print' })).toBeHidden();
    await expect(page.getByRole('heading', { name: 'Protection need and compliance', level: 1 })).toBeVisible();
});

test('continuity: the objectives by tier and where each system runs, with CSV', async ({ page }) => {
    await page.goto('/#/reports/continuity');
    await expect(facts(page)).toContainText(/RTO agreed\s*10 of 13/);
    const systems = table(page, 'Live systems by RTO, with where they run');
    await expect(systems.getByRole('row', { name: /^Warehouse/ })).toContainText('Frankfurt DC, Hamburg warehouse');
    await expect(page.getByText('Backups, a disaster-recovery site and redundancy are not recorded yet')).toBeVisible();

    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download CSV' }).first().click();
    const file = await download;
    expect(file.suggestedFilename()).toBe('continuity-tiers.csv');
    const lines = (await readFile(await file.path(), 'utf8'))
        .replace(/^\uFEFF/, '')
        .trimEnd()
        .split('\r\n');
    expect(lines[0]).toBe('RTO,Live systems,Systems');
    expect(lines[1]).toMatch(/^1 h,4,/);
});

test("a campaign's review result: each answer, who and why", async ({ page }) => {
    await page.goto('/#/reports');
    await page.getByRole('link', { name: 'Review result: Yearly review 2027' }).click();
    const systems = table(page, 'Systems and their answers');
    await expect(systems.getByRole('row', { name: /^Webshop/ })).toContainText('Still right');
    await expect(systems.getByRole('row', { name: /^HR/ })).toContainText(
        'People data is reviewed with the works council',
    );
    await expect(table(page, 'Progress per owner team').getByRole('row', { name: /^Payments/ })).toBeVisible();
});

test('the roadmap outlook keeps to this quarter and the three after it', async ({ page }) => {
    await page.goto('/#/reports');
    await page.getByRole('link', { name: 'Roadmap outlook' }).click();
    const coming = page.getByRole('table', { name: /^Planned from \d{4} Q\d to \d{4} Q\d$/ });
    await expect(coming.locator('tbody tr').first()).toBeVisible();
    const quarters = new Set(await coming.locator('tbody tr th').allTextContents());
    expect(quarters.size).toBeGreaterThan(0);
    expect(quarters.size).toBeLessThanOrEqual(4);
    // the Document Archive's retirement (2026-11-30) has passed without it
    await expect(table(page, 'Overdue').getByRole('row', { name: /Retirement Document Archive/ })).toBeVisible();
});

test('the open questions per team are to-dos, one line each', async ({ page }) => {
    await page.goto('/#/reports/questions');
    const all = table(page, 'Every open question');
    await expect(
        all.getByRole('row', { name: /^Payments Lifecycle date passed Retirement: Document Archive/ }),
    ).toBeVisible();
    await expect(all.getByRole('row', { name: /^Data & Analytics Review Reporting\b/ }).first()).toBeVisible();
    await expect(table(page, 'Open questions per owner team').getByRole('row', { name: /^Payments/ })).toBeVisible();
});

test("a system's sheet opens from its page and holds it on one page", async ({ page }) => {
    await page.goto('/#/systems');
    await page.getByRole('link', { name: 'Webshop', exact: true }).first().click();
    await page.getByRole('link', { name: 'System sheet' }).click();
    await expect(page.getByRole('heading', { name: 'System sheet: Webshop', level: 1 })).toBeVisible();
    await expect(facts(page)).toContainText(/Owner team\s*Payments/);
    await expect(table(page, 'Components').getByRole('row', { name: /^shop-db/ })).toContainText('Frankfurt DC');
    await expect(
        table(page, 'Links')
            .getByRole('row', { name: /^Uses Webshop\/shop-api/ })
            .first(),
    ).toBeVisible();
});
