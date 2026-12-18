import { expect, test, type Page } from '@playwright/test';
import { expectFigure, expectFigureValue } from './figures';

// Step 3 on the seeded fictional company: 11 interested parties (the Hamburg warehouse's neighbours without requirements yet)
// and 20 requirements in force (ISO/IEC 27001, ISO 9001, GDP and TAPA among them, D-14, D-17; two from risk treatment, D-85),
// 18 of them addressed by the management system (the NIS2 report names nothing it applies to; three apply only to spaces, technical systems or their
// types, D-22). The tests run in
// order on one server; what one adds is left out of the other tests' counts.
const rows = (page: Page) => page.locator('table[role=grid] tbody tr:not([aria-hidden])');
const row = (page: Page, name: string) => rows(page).filter({ has: page.getByRole('link', { name, exact: true }) });

test('the overview counts the interested parties and their requirements, and what is to do', async ({ page }) => {
    await page.goto('/');
    await expectFigure(page, 'Interested parties', 11);
    await expectFigure(page, 'Requirements addressed', 18);
    // D-40: per source, named by the enum's text (upstream suggestion 56); no requirement says Other, so it is not listed
    await expectFigure(page, 'Requirements in force by source', 20);
    await expectFigureValue(page, 'Requirements in force by source', 'Law or regulation', 6);
    await expectFigureValue(page, 'Requirements in force by source', 'Contract', 5);
    await expectFigureValue(page, 'Requirements in force by source', 'Standard or guideline', 7);
    await expect(page.getByRole('list', { name: 'Requirements in force by source', exact: true })).not.toContainText(
        'Other',
    );
    const todo = page.getByRole('region', { name: 'To do' });
    await expect(todo).toContainText('Record the requirements of Neighbours of the Hamburg warehouse');
    await expect(todo).toContainText('Say where Report significant incidents within 24 hours applies');
    // D-22: a requirement on a system type says where it applies
    await expect(todo).not.toContainText('Say where Leak checks on refrigeration systems by certified staff applies');
});

// D-31: the server says what is to do; a to-do opens its item and is not on the Due list
test("the server's to-dos open their item and stay off the Due list", async ({ page }) => {
    await page.goto('/');
    const todo = page.getByRole('region', { name: 'To do' });
    await todo.getByRole('link', { name: 'Record the requirements of Neighbours of the Hamburg warehouse' }).click();
    await expect(page.getByRole('heading', { name: 'Neighbours of the Hamburg warehouse', level: 1 })).toBeVisible();
    await page.goto('/#/due');
    await expect(page.getByRole('list', { name: 'Due' })).toBeVisible();
    await expect(page.getByRole('main')).not.toContainText('Record the requirements');
    await expect(page.getByRole('main')).not.toContainText('Say where');
});

test('an interested party shows its requirements', async ({ page }) => {
    await page.goto('/#/interested-parties');
    await expect(rows(page)).toHaveCount(11);
    await expect(row(page, 'Pharma customers')).toContainText('Warehousing');
    await page.getByRole('tab', { name: 'Authorities' }).click();
    await expect(rows(page)).toHaveCount(4);
    await row(page, 'Data protection authority')
        .getByRole('link', { name: 'Data protection authority', exact: true })
        .click();
    await expect(page.getByRole('heading', { name: 'Data protection authority', level: 1 })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Requirements' })).toContainText('GDPR Art. 32');
});

test('the requirements the management system addresses, and the standards, are tabs of their own', async ({ page }) => {
    await page.goto('/#/requirements');
    await expect(rows(page)).toHaveCount(20);
    await page.getByRole('tab', { name: 'Standards' }).click();
    await expect(rows(page)).toHaveCount(7);
    await expect(row(page, 'Run a certified information security management system')).toContainText(
        'ISO/IEC 27001:2022',
    );
    await page.getByRole('tab', { name: 'Addressed' }).click();
    await expect(rows(page)).toHaveCount(18);
    await expect(row(page, 'Dangerous goods only with trained drivers and documents')).toHaveCount(0);
});

test('a business area shows the requirements that apply to it', async ({ page }) => {
    await page.goto('/#/business-areas');
    await page.locator('a[href^="#/business-areas/"]', { hasText: /^IT$/ }).click();
    await expect(page.getByRole('heading', { name: 'IT', level: 1 })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Requirements' })).toContainText(
        'Multi-factor authentication for remote access and offline backups',
    );
});

test('a party with requirements in force stays relevant', async ({ page }) => {
    await page.goto('/#/interested-parties');
    await row(page, 'Cyber insurer').getByRole('link', { name: 'Cyber insurer', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Cyber insurer', level: 1 })).toBeVisible();
    await page.getByRole('button', { name: 'Actions' }).click();
    await page.getByRole('menuitem', { name: 'No longer relevant' }).click();
    const dialog = page.getByRole('dialog', { name: 'No longer relevant' });
    await dialog.getByRole('button', { name: 'No longer relevant' }).click();
    await expect(dialog).toContainText('still has requirements in force');
});
