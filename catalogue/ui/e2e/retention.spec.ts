import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { choose } from './filters';

// Retention (D-37) on the seeded example landscape: most systems record how long they keep each category; the Warehouse,
// the Integration Platform and CRM Test hold personal data without. The tests run in order on one server; what one
// changes it changes back.
const rows = (page: Page) => page.locator('table[role=grid] tbody tr:not([aria-hidden])');
const column = async (page: Page, index: number): Promise<string[]> =>
    (await rows(page).locator(`td:nth-child(${index})`).allTextContents()).map((s) => s.trim());

test('which systems hold personal data without a retention period', async ({ page }) => {
    await page.goto('/#/retention');
    await choose(page, 'Personal data', 'Yes');
    await choose(page, 'Retention recorded', 'No');
    expect(await column(page, 1)).toEqual(['CRM Test', 'Integration Platform', 'Warehouse']);
    await expect(rows(page).first()).toContainText('Not recorded');
});

test('retention by regime: every category of the systems under PCI DSS', async ({ page }) => {
    await page.goto('/#/retention');
    await choose(page, 'Regimes', 'PCI DSS');
    expect(await column(page, 1)).toEqual(['Webshop', 'Webshop']);
    await expect(rows(page).nth(0)).toContainText('Until the purpose ends: the customer account is closed');
    await expect(rows(page).nth(1)).toContainText('1 month');
    await choose(page, 'Regimes', 'All');
    // ten years of books in the ERP
    await expect(rows(page).filter({ hasText: 'ERP' }).first()).toContainText('10 years');
});

test('CSV for the record of processing activities holds the rows shown', async ({ page }) => {
    await page.goto('/#/retention');
    await choose(page, 'Regimes', 'GDPR');
    const shown = await rows(page).count();
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download CSV' }).click();
    const file = await download;
    expect(file.suggestedFilename()).toBe('retention.csv');
    const lines = (await readFile(await file.path(), 'utf8'))
        .replace(/^\uFEFF/, '')
        .trimEnd()
        .split('\r\n');
    expect(lines[0]).toBe(
        'System,Environment,Classification,Data category,Regimes,Kept,Legal basis or reason,Deletion',
    );
    expect(lines).toHaveLength(shown + 1);
    expect(lines.some((l) => l.startsWith('HR,Production,Strictly confidential,Special categories'))).toBe(true);
});

test("a system's page shows its retention; a retention is set and cleared", async ({ page }) => {
    await page.goto('/#/systems');
    await page.getByRole('link', { name: 'HR', exact: true }).click();
    const kept = page.locator('table.retention');
    await expect(kept).toContainText('3 years');
    await expect(kept).toContainText('Sick notes');

    // the Warehouse keeps delivery addresses: record it, then clear it again (the seed has none)
    await page.goto('/#/regimes/retentions');
    await page.getByRole('button', { name: 'Set retention' }).click();
    const form = page.getByRole('dialog', { name: 'Set retention' });
    await form.getByRole('combobox', { name: 'System (required)' }).fill('Warehouse');
    await form.getByRole('option', { name: 'Warehouse', exact: true }).click();
    await form.getByRole('combobox', { name: 'Category (required)' }).selectOption({ label: 'Personal data' });
    await form.getByRole('combobox', { name: 'Kind (required)' }).selectOption({ label: 'Fixed period' });
    await form.getByRole('combobox', { name: 'Deletion (required)' }).selectOption({ label: 'Automatic' });
    await form.getByRole('button', { name: 'Set retention' }).click();
    // a fixed period needs its months
    await expect(form).toContainText('A fixed period needs its months.');
    await form.getByRole('spinbutton', { name: 'Months' }).fill('6');
    await form.getByRole('button', { name: 'Set retention' }).click();
    await expect(form).toBeHidden();

    await page.goto('/#/retention');
    await choose(page, 'Personal data', 'Yes');
    await choose(page, 'Retention recorded', 'No');
    expect(await column(page, 1)).toEqual(['CRM Test', 'Integration Platform']);

    // back to the seed's: cleared, the Warehouse holds personal data without a period again
    await page.goto('/#/regimes/retentions');
    await page.getByRole('button', { name: 'Clear retention' }).click();
    const clear = page.getByRole('dialog', { name: 'Clear retention' });
    await clear.getByRole('combobox', { name: 'System (required)' }).fill('Warehouse');
    await clear.getByRole('option', { name: 'Warehouse', exact: true }).click();
    await clear.getByRole('combobox', { name: 'Category (required)' }).selectOption({ label: 'Personal data' });
    await clear.getByRole('button', { name: 'Clear retention' }).click();
    await expect(clear).toBeHidden();
    await page.goto('/#/retention');
    await choose(page, 'Personal data', 'Yes');
    await choose(page, 'Retention recorded', 'No');
    expect(await column(page, 1)).toEqual(['CRM Test', 'Integration Platform', 'Warehouse']);
});
