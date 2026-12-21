import { expect, test } from '@playwright/test';

// D-120 on the seeded fictional company: an editor changes interfaces as a table, cell by cell; each kept cell is one
// command, refused cells show the server's message where they are; a viewer keeps the plain list.
const row = 'WMS to label printer';

test('an editor changes a cell in place and it is saved as one change', async ({ page }) => {
    await page.goto('/#/interfaces');
    await page.getByRole('link', { name: 'Edit as table' }).click();
    await expect(page.getByRole('heading', { name: 'Interfaces as a table' })).toBeVisible();
    await page.getByRole('button', { name: `Ports, ${row}: 9100/tcp` }).focus();
    await page.keyboard.press('Enter');
    await page.getByRole('textbox', { name: `Ports, ${row}` }).fill('9101/tcp');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('button', { name: `Ports, ${row}: 9101/tcp` })).toBeVisible();
    // the list catches up with the change (a projection lags the event)
    await expect
        .poll(async () => {
            const page1 = (await (await page.request.get('/api/interfaces?limit=200')).json()) as {
                items: { name: string; ports: string | null }[];
            };
            return page1.items.find((i) => i.name === row)?.ports;
        })
        .toBe('9101/tcp');
});

test('a refused cell shows the server’s message at the cell it names, and the draft can be discarded', async ({
    page,
}) => {
    await page.goto('/#/interfaces/table');
    await page.getByRole('button', { name: `How, ${row}: Automatic` }).focus();
    await page.keyboard.press('Enter');
    await page.getByRole('combobox', { name: `How, ${row}` }).selectOption('Email');
    await page.keyboard.press('Enter');
    const performer = page.getByRole('button', { name: `Performed by (team), ${row}: —` });
    await expect(performer).toHaveAccessibleDescription(
        'A manual interface names who carries it out: a team or a role.',
    );
    await page
        .getByRole('row')
        .filter({ hasText: row })
        .getByRole('button', { name: /Not saved/ })
        .click();
    await page.getByRole('menuitem', { name: 'Discard my changes' }).click();
    await expect(page.getByRole('button', { name: `How, ${row}: Automatic` })).toBeVisible();
});

test('a viewer sees the plain list, with no table to edit', async ({ browser }) => {
    const page = await browser.newPage({ extraHTTPHeaders: { 'X-Dev-Roles': 'viewer' } });
    await page.goto('/#/interfaces');
    await expect(page.getByRole('heading', { name: 'Interfaces', exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Edit as table' })).toHaveCount(0);
    await page.goto('/#/interfaces/table');
    await expect(page.getByRole('heading', { name: 'Interfaces as a table' })).toHaveCount(0);
    await page.close();
});
