import { expect, test, type Page } from '@playwright/test';

// D-20 on the seeded fictional company: 5 site categories, 12 space types, 23 spaces (HAM-2 divided into halls with cold
// stores and a high-value cage inside), 19 needs of the processes. The tests run in order on one server.
const rows = (page: Page) => page.locator('table[role=grid] tbody tr:not([aria-hidden])');
const row = (page: Page, name: string) => rows(page).filter({ has: page.getByRole('link', { name, exact: true }) });
// A space's row also links its site, parent and type, so open it by its own link.
const open = (page: Page, name: string) =>
    page
        .locator('a[href^="#/spaces/"]', { hasText: new RegExp(`^${name}$`) })
        .first()
        .click();

test('a site is divided into spaces, and a space into further spaces', async ({ page }) => {
    await page.goto('/#/sites');
    await expect(row(page, 'HAM-2')).toContainText('9');
    await row(page, 'HAM-2').getByRole('link', { name: 'HAM-2', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'HAM-2', level: 1 })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Spaces' })).toContainText('Cold store 1');
    await page.goto('/#/spaces');
    await open(page, 'Hall B');
    await expect(page.getByRole('heading', { name: 'Hall B', level: 1 })).toBeVisible();
    const inside = page.getByRole('region', { name: 'Divided into' });
    await expect(inside).toContainText('Cold store 1');
    await expect(inside).toContainText('High-value cage');
});

test('sensitive spaces are found by their protection level, not by their type', async ({ page }) => {
    await page.goto('/#/spaces');
    await page.getByRole('tab', { name: 'High security' }).click();
    await expect(rows(page)).toHaveCount(2);
    await expect(row(page, 'Server room')).toContainText('Server room');
    await page.getByRole('tab', { name: 'Restricted' }).click();
    await expect(row(page, 'HR offices')).toContainText('Office area');
    await expect(row(page, 'Management floor')).toContainText('Office area');
});

test('a process shows the spaces it needs, and a space the processes that need it', async ({ page }) => {
    await page.goto('/#/processes');
    await page.getByRole('link', { name: 'Storage and cold chain', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Storage and cold chain', level: 1 })).toBeVisible();
    const needs = page.getByRole('region', { name: 'Needs' });
    await expect(needs).toContainText('Cold store 1');
    await expect(needs).toContainText('High-value cage');
    await page.goto('/#/spaces');
    await open(page, 'Cross-dock hall');
    const neededBy = page.getByRole('region', { name: 'Needed by' });
    await expect(neededBy).toContainText('Line haul');
    await expect(neededBy).toContainText('Regional distribution');
});

test('the site categories and space types are configured as data', async ({ page }) => {
    await page.goto('/#/site-categories');
    await expect(rows(page)).toHaveCount(5);
    await expect(row(page, 'Office')).toContainText('4');
    await page.goto('/#/space-types');
    await page.getByRole('button', { name: 'Add a space type' }).click();
    const dialog = page.getByRole('dialog', { name: 'Add a space type' });
    await dialog.getByRole('textbox', { name: /^Name/ }).fill('Battery charging room');
    await dialog.getByRole('button', { name: 'Add a space type' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole('heading', { name: 'Battery charging room', level: 1 })).toBeVisible();
    await page.goto('/#/space-types');
    await expect(rows(page)).toHaveCount(13);
});

test('a space divided into active spaces is not retired', async ({ page }) => {
    await page.goto('/#/spaces');
    await open(page, 'Hall B');
    await page.getByRole('button', { name: 'Actions' }).click();
    await page.getByRole('menuitem', { name: 'Retire' }).click();
    const dialog = page.getByRole('dialog', { name: 'Retire' });
    await dialog.getByRole('button', { name: 'Retire' }).click();
    await expect(dialog).toContainText('still divided into active spaces');
});
