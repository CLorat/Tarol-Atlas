import { expect, test, type Page } from '@playwright/test';
import { choose } from './filters';

// Edit in place and bulk edit (D-53) on the seeded example landscape. The tests run in order on one server; what one
// changes it changes back.
const rows = (page: Page) => page.locator('table[role=grid] tbody tr:not([aria-hidden])');
// by the first column's link: while rows are selected its cell also holds a checkbox
const row = (page: Page, name: string) => rows(page).filter({ has: page.getByRole('link', { name, exact: true }) });

test("a value is changed in its row, with the model's form", async ({ page }) => {
    await page.goto('/#/systems');
    await page.getByRole('button', { name: 'Change environment: Webshop Test' }).click();
    const form = page.getByRole('dialog', { name: 'Change environment' });
    // the form starts from the row's value
    await expect(form.getByLabel('Environment')).toHaveValue('QaTest');
    await form.getByLabel('Environment').selectOption({ label: 'Development' });
    await form.getByRole('button', { name: 'Change environment' }).click();
    await expect(form).toBeHidden();
    await expect(row(page, 'Webshop Test')).toContainText('Development');
    // a retired system is frozen: no edit offered
    await expect(page.getByRole('button', { name: 'Change environment: Legacy Intranet' })).toHaveCount(0);

    // back to the seed's
    await page.getByRole('button', { name: 'Change environment: Webshop Test' }).click();
    await form.getByLabel('Environment').selectOption({ label: 'QA/Test' });
    await form.getByRole('button', { name: 'Change environment' }).click();
    await expect(row(page, 'Webshop Test')).toContainText('QA/Test');
});

test('bulk: one command for every selected row, with what changed and what was refused', async ({ page }) => {
    await page.goto('/#/components');
    await choose(page, 'System', 'Webshop Test');
    await expect(rows(page)).toHaveCount(3);
    await page.getByRole('button', { name: 'Select rows' }).click();
    await page.getByRole('button', { name: 'Select all shown' }).click();
    const bulk = page.getByRole('region', { name: 'Change the selected rows' });
    await expect(bulk).toContainText('3 selected');
    await bulk.getByLabel('Change').selectOption({ label: 'Assign component host' });
    await bulk.getByLabel('Host').selectOption({ label: 'dev-fra1-01' });
    await bulk.getByRole('button', { name: 'Apply to 3' }).click();
    await expect(bulk.getByRole('status')).toHaveText('3 changed, 0 refused.');
    // the list reloads after the summary: wait for the new hosts (allTextContents doesn't wait)
    await expect(rows(page).locator('td:nth-child(7) a')).toHaveText(['dev-fra1-01', 'dev-fra1-01', 'dev-fra1-01']);
    // back to the seed's
    await bulk.getByLabel('Host').selectOption({ label: 'test-fra1-01' });
    await bulk.getByRole('button', { name: 'Apply to 3' }).click();
    await expect(bulk.getByRole('status')).toHaveText('3 changed, 0 refused.');

    // a retired system refuses: the summary names it with the model's message
    await page.goto('/#/systems');
    await page.getByRole('button', { name: 'Select rows' }).click();
    await rows(page).getByRole('checkbox', { name: 'Select CRM Test' }).check();
    await rows(page).getByRole('checkbox', { name: 'Select Legacy Intranet' }).check();
    const systems = page.getByRole('region', { name: 'Change the selected rows' });
    await systems.getByLabel('Change').selectOption({ label: 'Change environment' });
    await systems.getByLabel('Environment').selectOption({ label: 'Development' });
    await systems.getByRole('button', { name: 'Apply to 2' }).click();
    await expect(systems.getByRole('status')).toContainText('1 changed, 1 refused.');
    await expect(systems.getByRole('list', { name: 'Refused' })).toContainText(
        "Legacy Intranet: The system is retired; it can't be changed.",
    );
    await expect(row(page, 'CRM Test')).toContainText('Development');
    // back to the seed's
    await systems.getByRole('button', { name: 'Clear selection' }).click();
    await page.getByRole('button', { name: 'Done selecting' }).click();
    await page.getByRole('button', { name: 'Change environment: CRM Test' }).click();
    const form = page.getByRole('dialog', { name: 'Change environment' });
    await form.getByLabel('Environment').selectOption({ label: 'QA/Test' });
    await form.getByRole('button', { name: 'Change environment' }).click();
    await expect(row(page, 'CRM Test')).toContainText('QA/Test');
});

test("a system's page changes its values in place", async ({ page }) => {
    await page.goto('/#/systems');
    await page.getByRole('link', { name: 'Reporting', exact: true }).click();
    await page.getByRole('button', { name: 'Set recovery objectives: Reporting' }).click();
    const form = page.getByRole('dialog', { name: 'Set recovery objectives' });
    // it starts from the system's objectives and reason, so nothing is lost by changing one
    await expect(form.getByLabel('Reason')).toHaveValue(
        "Rebuilt from the sources overnight; nobody decides on today's numbers.",
    );
    await form.getByRole('button', { name: 'Cancel' }).click();
    await expect(form).toBeHidden();
    await expect(page.getByRole('button', { name: 'Change system owner: Reporting' })).toBeVisible();
});
