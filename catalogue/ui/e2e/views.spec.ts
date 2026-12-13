import { expect, test, type Page } from '@playwright/test';
import { also, chip, choose, queryBar } from './filters';

// Saved views per browser (ADR-005 M6): a name for a list's state, kept in localStorage.
const views = (page: Page) => page.getByRole('region', { name: 'Saved views' });

test('a list state saved as a named view, applied, kept across a reload and removed (ADR-005 M6)', async ({ page }) => {
    await page.goto('/#/components');
    // the list's defaults are no view
    await expect(views(page).getByRole('button', { name: 'Save view' })).toBeDisabled();

    await choose(page, 'Kind', 'Database');
    await also(page, 'Kind', 'File share');
    const stores = await page.locator('table[role=grid] tbody tr:not([aria-hidden])').count();
    await views(page).getByRole('button', { name: 'Save view' }).click();
    await page.getByRole('textbox', { name: 'Name of the view' }).fill('Stores');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    const link = views(page).getByRole('link', { name: 'Stores' });
    await expect(link).toHaveAttribute('aria-current', 'true');
    await expect(link).toHaveAttribute('href', '?list=components&kind=Database&kind=Share#/components');

    // another state; the view brings its own back, in place
    await queryBar(page).fill('system:erp');
    await expect(link).not.toHaveAttribute('aria-current');
    await link.click();
    await expect(chip(page, 'Kind')).toHaveAccessibleName('Kind: Database +1');
    await expect(chip(page, 'System')).toHaveAccessibleName('System');
    await expect(page.locator('table[role=grid] tbody tr:not([aria-hidden])')).toHaveCount(stores);
    await expect(page).toHaveURL(/\?list=components&kind=Database&kind=Share#\/components$/);

    // the same name replaces the view; it survives a reload; another list has its own views
    await queryBar(page).fill('kind:database');
    await views(page).getByRole('button', { name: 'Save view' }).click();
    await page.getByRole('textbox', { name: 'Name of the view' }).fill('stores');
    await expect(page.getByText('Replaces the view of this name.')).toBeVisible();
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await page.goto('/#/components');
    await expect(views(page).getByRole('link')).toHaveCount(1);
    await expect(views(page).getByRole('link', { name: 'stores' })).toHaveAttribute(
        'href',
        '?list=components&kind=Database#/components',
    );
    await page.getByRole('navigation').getByRole('link', { name: 'Systems', exact: true }).click();
    await expect(views(page).getByRole('link')).toHaveCount(0);

    // removed
    await page.goto('/#/components');
    await views(page).getByRole('button', { name: 'Remove the view stores' }).click();
    await expect(views(page).getByRole('link')).toHaveCount(0);
    await page.reload();
    await expect(views(page).getByRole('link')).toHaveCount(0);
});
