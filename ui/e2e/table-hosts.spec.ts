import { expect, test, type Page } from '@playwright/test';

// D-127 (the owner: "do hosts and devices as tables too") on the seeded fictional company: an editor adds a virtual machine
// as a row, sets its IP address in place, sees the rule that a virtual machine runs on a host refused at its cell, and
// retires it; a viewer keeps the plain list. The host is the test's own.
const name = 'table-test-vm-01';

interface Row {
    name: string;
    kind: string;
    address: string | null;
    state: string;
}
const row = async (page: Page): Promise<Row | undefined> =>
    ((await (await page.request.get('/api/host-table?limit=200')).json()) as { items: Row[] }).items.find(
        (h) => h.name === name,
    );

test('an editor adds a host as a row, changes it in place, meets a rule per kind and retires it', async ({ page }) => {
    await page.goto('/#/hosts');
    await page.getByRole('link', { name: 'Edit as table' }).click();
    await page.getByRole('button', { name: 'Add a row' }).click();
    await page.keyboard.type(name);
    await page.keyboard.press('Enter');
    await page.getByRole('button', { name: `Kind, ${name}: Physical server` }).click();
    await page.getByRole('combobox', { name: `Kind, ${name}` }).selectOption({ label: 'Virtual machine' });
    await page.keyboard.press('Enter');
    await page.getByRole('button', { name: `Runs on, ${name}: —` }).click();
    await page.getByRole('combobox', { name: `Runs on, ${name}` }).fill('ham-esx-01');
    await page.keyboard.press('Enter');
    await page.getByRole('button', { name: `Owner, ${name}: —` }).click();
    await page.getByRole('combobox', { name: `Owner, ${name}` }).selectOption({ label: 'IT' });
    await page.keyboard.press('Enter');
    await expect.poll(async () => (await row(page))?.kind).toBe('Virtual');

    await page.getByRole('button', { name: `IP address, ${name}: —` }).click();
    await page.getByRole('textbox', { name: `IP address, ${name}` }).fill('10.10.20.99');
    await page.keyboard.press('Enter');
    await expect.poll(async () => (await row(page))?.address).toBe('10.10.20.99');

    // a virtual machine without a host: refused at Runs on, then discarded
    await page.getByRole('button', { name: `Runs on, ${name}: ham-esx-01` }).focus();
    await page.keyboard.press('Delete');
    await expect(page.getByRole('button', { name: `Runs on, ${name}: —` })).toHaveAccessibleDescription(
        'Name the host the virtual machine runs on.',
    );
    await page.getByRole('button', { name: `Not saved : ${name}` }).click();
    await page.getByRole('menuitem', { name: 'Discard my changes' }).click();
    await expect(page.getByRole('button', { name: `Runs on, ${name}: ham-esx-01` })).toBeVisible();

    await page.getByRole('button', { name: new RegExp(`^(Actions|Saved · open) ?: ${name}$`) }).click();
    await page.getByRole('menuitem', { name: 'Retire…' }).click();
    await page
        .getByRole('dialog', { name: `Retire ${name}?` })
        .getByRole('button', { name: 'Retire' })
        .click();
    await expect.poll(async () => (await row(page))?.state).toBe('Retired');
});

test('a viewer sees the plain list of hosts, with no table to edit', async ({ browser }) => {
    const page = await browser.newPage({ extraHTTPHeaders: { 'X-Dev-Roles': 'viewer' } });
    await page.goto('/#/hosts');
    await expect(page.getByRole('link', { name: 'Edit as table' })).toHaveCount(0);
    await page.close();
});
