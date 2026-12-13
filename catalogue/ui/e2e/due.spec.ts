import { expect, test, type Page } from '@playwright/test';
import { choose } from './filters';

// The Due inbox (D-51) on the seeded example landscape, on today's date: the assertions hold on any day. .NET 6 ended in
// 2024 (it has passed, so it is in every horizon); the weekly Tuesday night window always comes within a week.
const rows = (page: Page) => page.locator('table[role=grid] tbody tr:not([aria-hidden])');
const column = async (page: Page, index: number): Promise<string[]> =>
    (await rows(page).locator(`td:nth-child(${index})`).allTextContents()).map((s) => s.trim());

test('due: one page by date, each line with what, when, whose and what to do', async ({ page }) => {
    await page.goto('/#/due');
    await expect(rows(page).first()).toBeVisible();
    const when = await column(page, 1);
    expect(when.length).toBeGreaterThan(5);
    expect([...when].sort()).toEqual(when);
    const net6 = rows(page).filter({ hasText: '.NET 6 reaches end of support' });
    await expect(net6).toContainText('Plan migration');
    await expect(net6).toContainText('days ago');
    await expect(rows(page).filter({ hasText: 'Patch window Tuesday night' })).toContainText('Prepare patching');
    // the menu has it right under the map
    await expect(
        page.getByRole('navigation', { name: 'Lists' }).getByRole('link', { name: 'Due', exact: true }),
    ).toBeVisible();
});

test('due: the next 30 days, in the URL; by kind and by owner team', async ({ page }) => {
    await page.goto('/#/due');
    await expect(rows(page).first()).toBeVisible();
    const all = await rows(page).count();
    await choose(page, 'Within', 'Next 30 days');
    await expect(page).toHaveURL(/within=30/);
    const soon = await rows(page).count();
    expect(soon).toBeLessThan(all);
    await expect(rows(page).filter({ hasText: '.NET 6' })).toHaveCount(1);
    await expect(rows(page).filter({ hasText: 'Tuesday night' })).toHaveCount(1);
    // the link reopens the same list
    await page.reload();
    await expect(rows(page)).toHaveCount(soon);

    await choose(page, 'Within', 'All');
    await choose(page, 'Kind', 'Certificates');
    for (const action of await column(page, 3)) expect(action).toBe('Renew');
    await choose(page, 'Kind', 'All');
    await choose(page, 'Owner team', 'Platform');
    for (const team of await column(page, 4)) expect(team).toContain('Platform');
});
