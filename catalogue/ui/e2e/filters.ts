import type { Locator, Page } from '@playwright/test';

// A list's filters are chips (tarol-components 0.1.0-preview.24): a button named by the filter's label, or "label: value"
// once a value is chosen, that opens a menu of "All" and the values (each with the number of rows it keeps). Every filter
// takes several values (ADR-005 M3): the values are checkboxes and the menu stays open until Escape.
const escape = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** A filter's chip, by the filter's label. Only the chip row: a column header can have the same name. */
export const chip = (page: Page, label: string): Locator =>
    page.locator('.t-list-chips').getByRole('button', { name: new RegExp(`^${escape(label)}(: .*)?$`) });

/** The query bar in place of the search field (`kind:database,file-share shop`). */
export const queryBar = (page: Page): Locator => page.getByRole('combobox', { name: 'Filter and search' });

const item = (page: Page, label: string, value: string): Locator =>
    page
        .getByRole('menu', { name: label })
        .getByRole('menuitemcheckbox', { name: new RegExp(`^${escape(value)}( \\d+)?$`) });

/** Sets a filter to exactly one value by its text ("All" for none): "All" first, then the value. */
export async function choose(page: Page, label: string, value: string): Promise<void> {
    await chip(page, label).click();
    await item(page, label, 'All').click(); // clears and closes
    if (value === 'All') return;
    await also(page, label, value);
}

/** Adds a value to a filter's chosen values. */
export async function also(page: Page, label: string, value: string): Promise<void> {
    await chip(page, label).click();
    await item(page, label, value).click();
    await page.keyboard.press('Escape');
}
