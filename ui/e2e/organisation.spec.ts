import { expect, test, type Page } from '@playwright/test';

// Steps 1 and 2 (the organisation part) on the seeded fictional company (seed/organisation.json): 5 sites, 9 teams, each led by a management role (no named people, D-24). The tests run in order on one
// server; what one changes it changes back or leaves out of the others' counts.
const rows = (page: Page) => page.locator('table[role=grid] tbody tr:not([aria-hidden])');
const row = (page: Page, name: string) => rows(page).filter({ has: page.getByRole('link', { name, exact: true }) });

test('the overview shows the organisation, its figures and what is to do', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Nordwind Logistik', level: 1 })).toBeVisible();
    await expect(page.getByText('contract warehousing for retail and pharma customers')).toBeVisible();
    const figures = page.getByRole('region', { name: 'The organisation in figures' });
    await expect(figures).toContainText('Open sites 5');
    await expect(figures).toContainText('Teams 9');
    await expect(figures).not.toContainText('People');
    // D-20: a site may be used as several categories, so it counts in each
    await expect(page.getByRole('region', { name: 'Open sites by category' })).toContainText('Office 4');
    const todo = page.getByRole('region', { name: 'To do' });
    await expect(todo).toBeVisible();
    await expect(todo).not.toContainText('Name the role that leads');
});

test('sites, with their categories and owner team', async ({ page }) => {
    await page.goto('/#/sites');
    await expect(rows(page)).toHaveCount(5);
    await expect(row(page, 'HAM-W')).toContainText('Fleet garage');
    await expect(row(page, 'HAM-2')).toContainText('Warehouse, Office');
});

test('teams, with their lead and the open sites they own', async ({ page }) => {
    await page.goto('/#/teams');
    await expect(rows(page)).toHaveCount(9);
    await expect(row(page, 'IT')).toContainText('Head of IT');
    await row(page, 'Facility').getByRole('link', { name: 'Facility', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Facility', level: 1 })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Sites' })).toContainText('BRE');
});

test('a team that owns open sites is not disbanded', async ({ page }) => {
    await page.goto('/#/teams');
    await row(page, 'Fleet garage').getByRole('link', { name: 'Fleet garage', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Fleet garage', level: 1 })).toBeVisible();
    await page.getByRole('button', { name: 'Actions' }).click();
    await page.getByRole('menuitem', { name: 'Disband' }).click();
    const dialog = page.getByRole('dialog', { name: 'Disband' });
    await dialog.getByRole('button', { name: 'Disband' }).click();
    await expect(dialog).toContainText('The team still owns open sites');
});

test('a new site needs an owner team, and then appears with it', async ({ page }) => {
    await page.goto('/#/sites');
    await page.getByRole('button', { name: 'Open a site' }).click();
    const dialog = page.getByRole('dialog', { name: 'Open a site' });
    await dialog.getByRole('textbox', { name: /^Name/ }).fill('HAN');
    await dialog.getByRole('button', { name: 'Open a site' }).click();
    await expect(dialog).toBeVisible();
    await dialog.getByRole('combobox', { name: /^Owner/ }).fill('Fac');
    await page.getByRole('option', { name: 'Facility' }).click();
    await dialog.getByRole('button', { name: 'Open a site' }).click();
    await expect(dialog).toBeHidden();
    await page.goto('/#/sites');
    await expect(row(page, 'HAN')).toContainText('Facility');
});

test('the search finds a role and opens its page, with the teams it leads', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('combobox', { name: 'Find' }).fill('security officer');
    await page.getByRole('option', { name: /Information security officer/ }).click();
    await expect(page.getByRole('heading', { name: 'Information security officer', level: 1 })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Leads the teams' })).toContainText('Compliance');
});
