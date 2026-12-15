import { expect, type Page } from '@playwright/test';

// The overview's figures (D-35): Tarol-Svelte's Figures, the backend's counts. A figure is a link with its number and its
// label; a figure by a filter lists its values, named after the figure.
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The figure `label` reads `count`. */
export async function expectFigure(page: Page, label: string, count: number): Promise<void> {
    const figures = page.getByRole('region', { name: 'The organisation in figures' });
    await expect(figures.getByRole('link', { name: label, exact: false })).toHaveText(
        new RegExp(`^\\s*${count}\\s*${escape(label)}\\s*$`),
    );
}

/** The figure `label`, by its filter, counts `count` rows of `value`. */
export async function expectFigureValue(page: Page, label: string, value: string, count: number): Promise<void> {
    const values = page.getByRole('list', { name: label, exact: true });
    await expect(
        values.getByRole('listitem').filter({ hasText: new RegExp(`^\\s*${escape(value)}\\s*\\d`) }),
    ).toHaveText(new RegExp(`^\\s*${escape(value)}\\s*${count}\\s*$`));
}
