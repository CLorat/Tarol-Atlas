import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

// Activity (E-14, D-58) on the seeded example landscape: the seed made every change, as the actor "Seed"; nobody of a
// team has changed anything yet.
const feed = (page: Page) => page.getByRole('list', { name: 'Changes', exact: true });
const changes = (page: Page) => feed(page).locator(':scope > li');
const count = (page: Page) => page.getByText(/^\d+ changes?/);
const filter = (page: Page, name: string) => page.getByRole('combobox', { name, exact: true });

test('the landscape-wide feed, narrowed by kind, system, person and team', async ({ page }) => {
    await page.goto('/#/activity');
    await expect(page.getByRole('heading', { name: 'Activity', level: 1 })).toBeVisible();
    await expect(changes(page).first()).toContainText('Seed');

    // a kind: the hosts' changes only, each named by its host
    await filter(page, 'Kind').selectOption({ label: 'Host' });
    await expect(changes(page).first()).toContainText('intranet-01: Decommissioned');
    await expect(feed(page)).not.toContainText('Webshop: ');

    // a system: the system and its components, nothing else
    await filter(page, 'Kind').selectOption({ label: 'All' });
    await filter(page, 'System').selectOption({ label: 'Webshop' });
    await expect(changes(page).first()).toBeVisible();
    // each change says "<object>: <what happened>"
    const targets = (await changes(page).locator('strong').allTextContents()).map((x) => x.trim().split(': ')[0]);
    expect(targets.length).toBeGreaterThan(0);
    for (const target of targets)
        expect([
            'Webshop',
            'shop-web',
            'shop-api',
            'shop-accounts',
            'shop-search',
            'shop-db',
            'shop-images',
            'payflow',
        ]).toContain(target);

    // a person: the seed, read by the server as its actor
    await filter(page, 'Person').selectOption({ label: 'Seed' });
    await expect(changes(page).first()).toContainText('Seed');

    // a team whose members changed nothing
    await filter(page, 'Person').selectOption({ label: 'All' });
    await filter(page, 'Team').selectOption({ label: 'Security' });
    await expect(count(page)).toHaveText('0 changes');
});

test('the changes shown download as CSV', async ({ page }) => {
    await page.goto('/#/activity');
    await filter(page, 'System').selectOption({ label: 'ERP' });
    await expect(changes(page).first()).toBeVisible();
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download CSV' }).click();
    const file = await download;
    expect(file.suggestedFilename()).toBe('activity.csv');
    const lines = (await readFile(await file.path(), 'utf8'))
        .replace(/^\uFEFF/, '')
        .trimEnd()
        .split('\r\n');
    expect(lines[0]).toBe('When,Who,Kind,Object,What happened,Changed fields');
    expect(lines.length).toBeGreaterThan(1);
    for (const line of lines.slice(1)) expect(line).toMatch(/^\d{4}-\d{2}-\d{2}T[^,]+,Seed,(System|Component),/);
});
