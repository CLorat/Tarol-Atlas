import { expect, test, type Page } from '@playwright/test';

// D-126 (the owner: "do hosts and devices as tables too") on the seeded fictional company: an editor adds a device as a
// row, sets its model and a segment in place and retires it; a viewer keeps the plain list. The device is the test's own.
const name = 'Table test: Dock scale 9';

interface Row {
    name: string;
    model: string | null;
    segments: string[];
    state: string;
}
const row = async (page: Page): Promise<Row | undefined> =>
    ((await (await page.request.get('/api/devices?limit=200')).json()) as { items: Row[] }).items.find(
        (d) => d.name === name,
    );

test('an editor adds a device as a row, changes it in place and retires it', async ({ page }) => {
    const segments = (await (await page.request.get('/api/segments?limit=200')).json()) as {
        items: { name: string }[];
    };
    const segment = segments.items[0]?.name ?? '';

    await page.goto('/#/devices');
    await page.getByRole('link', { name: 'Edit as table' }).click();
    await page.getByRole('button', { name: 'Add a row' }).click();
    await page.keyboard.type(name);
    await page.keyboard.press('Enter');
    await page.getByRole('button', { name: `Part of, ${name}: —` }).click();
    await page.getByRole('combobox', { name: `Part of, ${name}` }).fill('Temperature monitoring');
    await page.keyboard.press('Enter');
    await page.getByRole('button', { name: `Owner, ${name}: —` }).click();
    await page.getByRole('combobox', { name: `Owner, ${name}` }).selectOption({ label: 'Warehousing' });
    await page.keyboard.press('Enter');
    await expect.poll(async () => (await row(page))?.state).toBe('InUse');

    await page.getByRole('button', { name: `Model, ${name}: —` }).click();
    await page.getByRole('textbox', { name: `Model, ${name}` }).fill('DS-9');
    await page.keyboard.press('Enter');
    await page.getByRole('button', { name: `Segments, ${name}: —` }).click();
    await page.getByRole('checkbox', { name: segment, exact: true }).check();
    await page.keyboard.press('Enter');
    await expect.poll(async () => await row(page)).toMatchObject({ model: 'DS-9', segments: [expect.any(String)] });

    await page.getByRole('button', { name: new RegExp(`^(Actions|Saved · open) ?: ${name}$`) }).click();
    await page.getByRole('menuitem', { name: 'Retire…' }).click();
    await page
        .getByRole('dialog', { name: `Retire ${name}?` })
        .getByRole('button', { name: 'Retire' })
        .click();
    await expect.poll(async () => (await row(page))?.state).toBe('Retired');
});

test('a viewer sees the plain list of devices, with no table to edit', async ({ browser }) => {
    const page = await browser.newPage({ extraHTTPHeaders: { 'X-Dev-Roles': 'viewer' } });
    await page.goto('/#/devices');
    await expect(page.getByRole('link', { name: 'Edit as table' })).toHaveCount(0);
    await page.close();
});
