import { expect, test, type Page } from '@playwright/test';

// D-124 (the owner's T-2) on the seeded fictional company: an editor adds a data category as a row and classifies it in
// place; a special category without personal data and data subjects is refused at its cell, and the row keeps its draft
// until they are in, then one Classify saves all three. The category is the test's own and retired at the end.
const name = 'Table test: Health data';

interface Row {
    name: string;
    personal: boolean;
    special: boolean;
    subjects: string[];
    state: string;
}
const row = async (page: Page): Promise<Row | undefined> =>
    ((await (await page.request.get('/api/data-categories?limit=200')).json()) as { items: Row[] }).items.find(
        (c) => c.name === name,
    );

test('an editor adds a data category and classifies it, the guards deciding per row', async ({ page }) => {
    await page.goto('/#/data-categories');
    await page.getByRole('link', { name: 'Edit as table' }).click();
    await page.getByRole('button', { name: 'Add a row' }).click();
    await page.keyboard.type(name);
    await page.keyboard.press('Enter');
    await expect.poll(async () => (await row(page))?.state).toBe('Active');

    // special without personal data: refused at the cell, kept as a draft
    await page.getByRole('button', { name: `Special category (Art. 9), ${name}: No` }).click();
    await page.getByRole('checkbox', { name: `Special category (Art. 9), ${name}` }).check();
    await page.keyboard.press('Enter');
    await expect(page.getByText('A special category (Art. 9) is personal data.')).toBeVisible();

    await page.getByRole('button', { name: `Personal data, ${name}: No` }).click();
    await page.getByRole('checkbox', { name: `Personal data, ${name}` }).check();
    await page.keyboard.press('Enter');
    await expect(page.getByText('Say whose personal data it is: at least one kind of data subject.')).toBeVisible();

    await page.getByRole('button', { name: `Data subjects, ${name}: —` }).click();
    await page.getByRole('checkbox', { name: 'Employees' }).check();
    await page.keyboard.press('Enter');
    await expect
        .poll(async () => await row(page))
        .toMatchObject({ personal: true, special: true, subjects: ['Employees'] });

    await page.getByRole('button', { name: new RegExp(`^(Actions|Saved · open) ?: ${name}$`) }).click();
    await page.getByRole('menuitem', { name: 'Retire…' }).click();
    await page
        .getByRole('dialog', { name: `Retire ${name}?` })
        .getByRole('button', { name: 'Retire' })
        .click();
    await expect.poll(async () => (await row(page))?.state).toBe('Retired');
});

test('a viewer sees the plain list of data categories, with no table to edit', async ({ browser }) => {
    const page = await browser.newPage({ extraHTTPHeaders: { 'X-Dev-Roles': 'viewer' } });
    await page.goto('/#/data-categories');
    await expect(page.getByRole('link', { name: 'Edit as table' })).toHaveCount(0);
    await page.close();
});
