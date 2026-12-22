import { expect, test, type Page } from '@playwright/test';

// D-123 (the owner's T-2) on the seeded fictional company: an editor adds an application as a row of the table (Add, then
// its host as its own command), changes its release in place and retires it from the row's menu; a viewer keeps the plain
// list. The application is the test's own and retired at the end, so the seed stays as the other specs expect it.
const name = 'Table test: Route planner';

interface Row {
    name: string;
    release: string | null;
    hosts: string[];
    state: string;
}
const row = async (page: Page): Promise<Row | undefined> =>
    ((await (await page.request.get('/api/applications?limit=200')).json()) as { items: Row[] }).items.find(
        (a) => a.name === name,
    );

test('an editor adds an application as a row, changes it in place and retires it', async ({ page }) => {
    await page.goto('/#/applications');
    await page.getByRole('link', { name: 'Edit as table' }).click();
    await expect(page.getByRole('heading', { name: 'Applications as a table' })).toBeVisible();

    await page.getByRole('button', { name: 'Add a row' }).click();
    await page.keyboard.type(name);
    await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');
    await page.getByRole('combobox', { name: 'Part of, ' + name }).fill('TMS');
    await page.keyboard.press('Tab');
    // manufacturer, version: left empty
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Enter');
    await page.getByRole('checkbox', { name: 'tms-app-01' }).check();
    await page.keyboard.press('Enter');
    await page.getByRole('button', { name: `Owner, ${name}: —` }).click();
    await page.getByRole('combobox', { name: `Owner, ${name}` }).selectOption({ label: 'Transport' });
    await page.keyboard.press('Enter');
    await expect.poll(async () => (await row(page))?.hosts.length).toBe(1);

    await page.getByRole('button', { name: `Version, ${name}: —` }).click();
    await page.getByRole('textbox', { name: `Version, ${name}` }).fill('1.0');
    await page.keyboard.press('Enter');
    await expect.poll(async () => (await row(page))?.release).toBe('1.0');

    await page.getByRole('button', { name: new RegExp(`^(Actions|Saved · open) ?: ${name}$`) }).click();
    await page.getByRole('menuitem', { name: 'Retire…' }).click();
    await page
        .getByRole('dialog', { name: `Retire ${name}?` })
        .getByRole('button', { name: 'Retire' })
        .click();
    await expect.poll(async () => (await row(page))?.state).toBe('Retired');
});

test('the system an application is part of is fixed once added', async ({ page }) => {
    await page.goto('/#/applications/table');
    await page.getByRole('button', { name: 'Part of, TMS core: TMS' }).click();
    await expect(page.getByRole('button', { name: 'Part of, TMS core: TMS' })).toHaveAccessibleDescription(
        'This can’t be changed once it is added (no command changes it).',
    );
});

test('a viewer sees the plain list of applications, with no table to edit', async ({ browser }) => {
    const page = await browser.newPage({ extraHTTPHeaders: { 'X-Dev-Roles': 'viewer' } });
    await page.goto('/#/applications');
    await expect(page.getByRole('heading', { name: 'Applications', exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Edit as table' })).toHaveCount(0);
    await page.close();
});
