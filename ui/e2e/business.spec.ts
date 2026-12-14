import { expect, test, type Page } from '@playwright/test';

// Step 2 and D-19 on the seeded fictional company: 2 business domains (Warehousing and Transport), 8 business areas,
// 15 processes (6 value-creating, 3 management, 6 supporting), 6 open issues (the GDP audit's review date, 2026-12-01, is past). The tests run in order on one server; the issue the
// last one raises is left out of the other tests' counts.
const rows = (page: Page) => page.locator('table[role=grid] tbody tr:not([aria-hidden])');
const row = (page: Page, name: string) => rows(page).filter({ has: page.getByRole('link', { name, exact: true }) });

test('the overview shows the business domain in figures and what is to do in it', async ({ page }) => {
    await page.goto('/');
    const figures = page.getByRole('region', { name: 'The organisation in figures' });
    await expect(figures).toContainText('Business areas 8');
    await expect(figures).toContainText('Value-creating processes 6');
    await expect(figures).toContainText('Open issues 6');
    const kinds = page.getByRole('region', { name: 'Active processes by kind' });
    await expect(kinds).toContainText('Value-creating 6');
    await expect(kinds).toContainText('Management 3');
    await expect(kinds).toContainText('Supporting 6');
    const todo = page.getByRole('region', { name: 'To do' });
    await expect(todo).toContainText('Review Customers audit GDP for pharma storage and transport (due 2026-12-01)');
    await expect(todo).not.toContainText('Describe the value-creating processes of');
    await todo.getByRole('link', { name: /Review Customers audit GDP/ }).click();
    await expect(
        page.getByRole('heading', { name: 'Customers audit GDP for pharma storage and transport', level: 1 }),
    ).toBeVisible();
});

test('the process landscape puts one pillar per business domain between management and support', async ({ page }) => {
    await page.goto('/#/landscape');
    await expect(page.getByRole('heading', { name: 'Process landscape', level: 1 })).toBeVisible();
    const bands = page.locator('section h2');
    await expect(bands).toHaveText(['Management', 'Value creation, by business domain', 'Supporting']);
    const value = page.getByRole('region', { name: 'Value creation, by business domain' });
    await expect(value.getByRole('heading', { level: 3 })).toHaveText(['Transport', 'Warehousing']);
    const transport = value.getByRole('list', { name: 'Value-creating processes of Transport' });
    await expect(transport.getByRole('listitem')).toHaveCount(3);
    // Dispatch is Transport's own management process, Inventory control Warehousing's own support (D-19)
    const management = page.getByRole('region', { name: 'Management', exact: true });
    await expect(management.getByRole('listitem').filter({ hasText: 'Dispatch' })).toContainText(
        'Transport · Transport',
    );
    const supporting = page.getByRole('region', { name: 'Supporting', exact: true });
    await expect(supporting.getByRole('listitem').filter({ hasText: 'Inventory control' })).toContainText(
        'Warehousing · Warehousing',
    );
    await expect(supporting.getByRole('listitem').filter({ hasText: 'IT operations' })).toContainText(
        'IT · Transport, Warehousing',
    );
    await transport.getByRole('link', { name: 'Line haul' }).click();
    await expect(page.getByRole('heading', { name: 'Line haul', level: 1 })).toBeVisible();
});

test('a process has its own kind: the value-creating ones are chosen, not derived from the area', async ({ page }) => {
    await page.goto('/#/processes');
    await page.getByRole('tab', { name: 'Value-creating' }).click();
    await expect(rows(page)).toHaveCount(6);
    await expect(row(page, 'Picking and outbound')).toContainText('Warehousing');
    await expect(row(page, 'Dispatch')).toHaveCount(0);
    await page.getByRole('tab', { name: 'Management' }).click();
    await expect(rows(page)).toHaveCount(3);
    await expect(row(page, 'Dispatch')).toContainText('Transport');
});

test('a business domain shows the areas that serve it and its processes', async ({ page }) => {
    await page.goto('/#/business-domains');
    await expect(rows(page)).toHaveCount(2);
    await page.getByRole('link', { name: 'Warehousing', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Warehousing', level: 1 })).toBeVisible();
    const processes = page.getByRole('region', { name: 'Processes' });
    await expect(processes).toContainText('Inventory control');
    await expect(processes).toContainText('IT operations');
    await expect(processes).not.toContainText('Line haul');
    const areas = page.getByRole('region', { name: 'Business areas' });
    await expect(areas).toContainText('Warehousing');
    await expect(areas).not.toContainText('Fleet garage');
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
