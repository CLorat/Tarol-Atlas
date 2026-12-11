import type { Locator, Page } from '@playwright/test';

// A list's filters are chips (tarol-components 0.1.0-preview.24): a button named by the filter's label, or "label: value"
// once a value is chosen, that opens a menu of "All" and the values (each with the number of rows it keeps).
const escape = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** A filter's chip, by the filter's label. Only the chip row: a column header can have the same name. */
export const chip = (page: Page, label: string): Locator =>
    page.locator('.t-list-chips').getByRole('button', { name: new RegExp(`^${escape(label)}(: .*)?$`) });

/** Opens a filter's chip and chooses a value by its text ("All" for none). */
export async function choose(page: Page, label: string, value: string): Promise<void> {
    await chip(page, label).click();
    await page
        .getByRole('menu', { name: label })
        .getByRole('menuitemradio', { name: new RegExp(`^${escape(value)}( \\d+)?$`) })
        .click();
}
