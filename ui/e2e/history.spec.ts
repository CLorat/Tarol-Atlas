// D-132: every detail page shows its item's change history beside its fields, on the seeded host. A viewer reads what the
// seed recorded, with the model's words for events and fields and the names of the items a value refers to; an editor's
// own change joins the list without a reload, with who made it and the value before and after. The characteristic is the
// test's own.
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const name = 'history-test-characteristic';

test('a viewer reads how a host came to be, ids named', async ({ browser }) => {
    // a context of its own, as axe needs one
    const context = await browser.newContext({ extraHTTPHeaders: { 'X-Dev-Roles': 'viewer' } });
    const page = await context.newPage();
    await page.goto('/#/hosts');
    await page.getByRole('link', { name: 'ham-esx-01', exact: true }).first().click();
    const history = page.getByRole('region', { name: 'Change history' }).getByRole('list', { name: 'Change history' });
    // newest first; the seed is the actor; the type, the segment and the cluster are named, not shown as ids
    await expect(history.locator('> li').first()).toContainText('IP address set');
    await expect(history.locator('> li').first()).toContainText('Seed');
    await expect(history.locator('> li', { hasText: 'Type set' })).toContainText('Physical server');
    await expect(history.locator('> li', { hasText: 'Segments assigned' })).toContainText('HAM-MGMT');
    await expect(history.locator('> li', { hasText: 'Joined a cluster' })).toContainText('ham-vsan-01');
    const created = history.locator('> li').last();
    await expect(created).toContainText('Added');
    await expect(created).toContainText('Host name: ham-esx-01');
    await expect(created).toContainText('Kind: Physical server');
    await expect(history).not.toContainText(/[0-9a-f]{8}-[0-9a-f]{4}-/);
    // opened by its address (a reload, a bookmark, a link in a mail), the page is made before the roles are known:
    // the history is there all the same
    await page.reload();
    await expect(page.getByRole('heading', { name: 'ham-esx-01', level: 1 })).toBeVisible();
    await expect(history.locator('> li').first()).toContainText('IP address set');
    const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    expect(result.violations.map((v) => v.id)).toEqual([]);
    await context.close();
});

test("a scope's history names the business area and the site it leaves out", async ({ page }) => {
    await page.goto('/#/scopes');
    await page.getByRole('link', { name: 'Nordwind Logistik', exact: true }).first().click();
    const history = page.getByRole('list', { name: 'Change history' });
    // the entry starts with the item it is about; the row has its id only
    const entry = (text: string) => history.locator('> li', { hasText: text }).locator('strong');
    await expect(entry('Business area left out')).toHaveText('Fleet garage: Business area left out');
    await expect(entry('Site left out')).toHaveText('HAM-W: Site left out');
    await expect(history).not.toContainText(/[0-9a-f]{8}-[0-9a-f]{4}-/);
});

test("an editor's change joins the history with who made it and the values before and after", async ({ page }) => {
    const made = await page.request.post('/api/characteristics', {
        data: { name, description: 'Made by the history test.' },
        headers: { 'Idempotency-Key': crypto.randomUUID() },
    });
    expect(made.ok(), await made.text()).toBe(true);
    // the list catches up with the add (the request sends no read-after), and the page reads it once
    await expect
        .poll(async () => await (await page.request.get('/api/characteristics?limit=200')).text())
        .toContain(`"${name}"`);
    await page.goto('/#/characteristics');
    await page.getByRole('link', { name, exact: true }).click();
    const history = page.getByRole('list', { name: 'Change history' });
    await expect(history.locator('> li')).toHaveCount(1);
    await expect(history.locator('> li').first()).toContainText('Defined');

    await page.getByRole('button', { name: 'Actions' }).click();
    await page.getByRole('menuitem', { name: 'Rename' }).click();
    const dialog = page.getByRole('dialog', { name: 'Rename' });
    await dialog.getByRole('textbox', { name: 'Name' }).fill(`${name}-renamed`);
    await dialog.getByRole('button', { name: 'Rename' }).click();

    await expect(history.locator('> li')).toHaveCount(2);
    const renamed = history.locator('> li').first();
    await expect(renamed).toContainText('Renamed');
    await expect(renamed).toContainText('dev');
    await expect(renamed).toContainText(`Name: ${name}`);
    await expect(renamed).toContainText(`${name}-renamed`);
});
