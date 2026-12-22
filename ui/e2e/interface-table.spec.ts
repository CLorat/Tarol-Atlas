import { expect, test } from '@playwright/test';

// D-121 on the seeded fictional company: an editor changes interfaces as a table, cell by cell; each kept cell is one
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

// D-122 (the owner's T-1, T-3): an end is changed in its cell by Reconnect, and a row is retired from its menu after a
// confirmation; on an interface of the test's own, so the seed's interfaces stay as the other specs expect them
test('an editor reconnects an end in its cell and retires the row from its menu', async ({ page }) => {
    const get = async <T>(path: string): Promise<T> => (await (await page.request.get(path)).json()) as T;
    interface Named {
        items: { id: string; name: string }[];
    }
    const apps = await get<Named>('/api/applications?limit=200');
    const stores = await get<Named>('/api/data-stores?limit=200');
    const teams = await get<Named>('/api/teams?limit=200');
    const categories = await get<Named>('/api/data-categories?limit=200');
    const id = (list: Named, name: string): string => list.items.find((i) => i.name === name)?.id ?? '';
    const name = 'Table test: TMS to its database';
    const added = await page.request.post('/api/interfaces', {
        data: {
            name,
            kind: null,
            fromDevice: null,
            fromApplication: id(apps, 'TMS core'),
            fromDataStore: null,
            fromExternal: null,
            toDevice: null,
            toApplication: null,
            toDataStore: id(stores, 'TMS database'),
            toExternal: null,
            protocol: 'HTTPS',
            ports: null,
            performedBy: null,
            performedByRole: null,
            frequency: null,
            purpose: 'A test of the table.',
            data: [id(categories, 'Orders and tours')],
            owner: id(teams, 'Transport'),
        },
    });
    expect(added.ok(), await added.text()).toBe(true);
    // the list catches up with the add (the request sends no read-after)
    await expect
        .poll(async () => (await get<Named>('/api/interfaces?limit=200')).items.some((i) => i.name === name))
        .toBe(true);
    await page.goto('/#/interfaces/table');
    await page.getByRole('button', { name: `To, ${name}: TMS database` }).focus();
    await page.keyboard.press('Enter');
    await page.getByRole('combobox', { name: `To, ${name}` }).fill('External: Carrier portal');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('button', { name: `To, ${name}: External: Carrier portal` })).toBeVisible();
    await expect
        .poll(async () => {
            const rows = await get<{ items: { name: string; toExternal: string | null }[] }>(
                '/api/interfaces?limit=200',
            );
            return rows.items.find((i) => i.name === name)?.toExternal;
        })
        .toBe('Carrier portal');

    await page.getByRole('button', { name: new RegExp(`^(Actions|Saved · open) ?: ${name}$`) }).click();
    await page.getByRole('menuitem', { name: 'Retire…' }).click();
    const dialog = page.getByRole('dialog', { name: `Retire ${name}?` });
    await dialog.getByRole('button', { name: 'Retire' }).click();
    // the table shows the active ones: a retired interface leaves it
    await expect(page.getByRole('button', { name: `Name, ${name}: ${name}` })).toHaveCount(0);
    await expect
        .poll(async () => {
            const rows = await get<{ items: { name: string; state: string }[] }>('/api/interfaces?limit=200');
            return rows.items.find((i) => i.name === name)?.state;
        })
        .toBe('Retired');
});
