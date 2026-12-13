import { expect, test, type Page } from '@playwright/test';

// Step 2 on the seeded fictional company: 8 business areas (Transport and Warehousing core), 14 processes (7 of them in the
// core), 6 open issues (the GDP audit's review date, 2026-12-01, is past). The tests run in order on one server; the issue the
// last one raises is left out of the other tests' counts.
const rows = (page: Page) => page.locator('table[role=grid] tbody tr:not([aria-hidden])');
const row = (page: Page, name: string) => rows(page).filter({ has: page.getByRole('link', { name, exact: true }) });

test('the overview shows the business domain in figures and what is to do in it', async ({ page }) => {
    await page.goto('/');
    const figures = page.getByRole('region', { name: 'The organisation in figures' });
    await expect(figures).toContainText('Business areas 8');
    await expect(figures).toContainText('Value-creating processes 7');
    await expect(figures).toContainText('Open issues 6');
    const kinds = page.getByRole('region', { name: 'Business areas by kind' });
    await expect(kinds).toContainText('Core (value-creating) 2');
    await expect(kinds).toContainText('Supporting 5');
    await expect(kinds).toContainText('Management 1');
    const todo = page.getByRole('region', { name: 'To do' });
    await expect(todo).toContainText('Review Customers audit GDP for pharma storage and transport (due 2026-12-01)');
    await expect(todo).not.toContainText('Describe the processes of');
    await todo.getByRole('link', { name: /Review Customers audit GDP/ }).click();
    await expect(
        page.getByRole('heading', { name: 'Customers audit GDP for pharma storage and transport', level: 1 }),
    ).toBeVisible();
});

test('the process landscape puts the core between management and the supporting areas', async ({ page }) => {
    await page.goto('/#/landscape');
    await expect(page.getByRole('heading', { name: 'Process landscape', level: 1 })).toBeVisible();
    const bands = page.locator('section h2');
    await expect(bands).toHaveText(['Management', 'Core: value creation', 'Supporting']);
    const core = page.getByRole('region', { name: 'Core: value creation' });
    await expect(core.getByRole('heading', { level: 3 })).toHaveText(['Transport', 'Warehousing']);
    const transport = core.getByRole('list', { name: 'Processes of Transport' });
    await expect(transport.getByRole('listitem')).toHaveCount(4);
    await transport.getByRole('link', { name: 'Line haul' }).click();
    await expect(page.getByRole('heading', { name: 'Line haul', level: 1 })).toBeVisible();
});

test('the value-creating processes are the active ones of the core areas', async ({ page }) => {
    await page.goto('/#/processes');
    await page.getByRole('tab', { name: 'Value-creating' }).click();
    await expect(rows(page)).toHaveCount(7);
    await expect(row(page, 'Picking and outbound')).toContainText('Warehousing');
    await expect(row(page, 'Vehicle maintenance')).toHaveCount(0);
});

test('a business area with active processes is not retired', async ({ page }) => {
    await page.goto('/#/business-areas');
    await page.locator('a[href^="#/business-areas/"]', { hasText: /^Transport$/ }).click();
    await expect(page.getByRole('heading', { name: 'Transport', level: 1 })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Processes' })).toContainText('Dispatch');
    await page.getByRole('button', { name: 'Actions' }).click();
    await page.getByRole('menuitem', { name: 'Retire' }).click();
    const dialog = page.getByRole('dialog', { name: 'Retire' });
    await dialog.getByRole('button', { name: 'Retire' }).click();
    await expect(dialog).toContainText('still has active processes');
});

test('an issue raised without a review date becomes a to-do', async ({ page }) => {
    await page.goto('/#/issues');
    await page.getByRole('button', { name: 'Raise an issue' }).click();
    const dialog = page.getByRole('dialog', { name: 'Raise an issue' });
    await dialog.getByRole('textbox', { name: /^Title/ }).fill('Fuel prices rise');
    await dialog.getByRole('combobox', { name: /^Kind/ }).selectOption({ label: 'External' });
    await dialog.getByRole('combobox', { name: /^Owner/ }).fill('Purch');
    await page.getByRole('option', { name: 'Purchasing' }).click();
    await dialog.getByRole('button', { name: 'Raise an issue' }).click();
    await expect(dialog).toBeHidden();
    await page.goto('/');
    await expect(page.getByRole('region', { name: 'To do' })).toContainText('Set a review date for Fuel prices rise');
});

// D-17: the regimes the management system follows, with their clauses as data, and the processes that fall under them
test('a regime shows its clauses and the processes that fall under it', async ({ page }) => {
    await page.goto('/#/regimes');
    const rows = page.locator('table[role=grid] tbody tr:not([aria-hidden])');
    await expect(rows).toHaveCount(10);
    await page.getByRole('tab', { name: 'Laws' }).click();
    await expect(rows).toHaveCount(5);
    await page.getByRole('link', { name: 'GDPR', exact: true }).click();
    await expect(page.getByRole('region', { name: 'Clauses and controls' })).toContainText('Security of processing');
    await expect(page.getByRole('region', { name: 'Asked for by' })).toContainText(
        'Protect personal data by appropriate technical and organisational measures',
    );
    await page.goto('/#/regimes');
    await page.getByRole('link', { name: 'ISO/IEC 27001:2022', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'ISO/IEC 27001:2022', level: 1 })).toBeVisible();
    const clauses = page.getByRole('region', { name: 'Clauses and controls' });
    await expect(clauses).toContainText('Scope of the ISMS');
    await expect(clauses).toContainText('K1');
    await expect(page.getByRole('region', { name: 'Processes under it' })).toContainText('Storage and cold chain');
    await expect(page.getByRole('region', { name: 'Asked for by' })).toContainText(
        'Run a certified information security management system',
    );
});

test('a process says which regimes it falls under', async ({ page }) => {
    await page.goto('/#/processes');
    await page.getByRole('link', { name: 'Vehicle maintenance', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Vehicle maintenance', level: 1 })).toBeVisible();
    await expect(page.getByText('ISO 9001:2015')).toBeVisible();
    await expect(page.getByText('TAPA FSR 2023')).toHaveCount(0);
});
