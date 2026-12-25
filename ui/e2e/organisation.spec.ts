import { expect, test, type Page } from '@playwright/test';
import { expectFigure, expectFigureValue } from './figures';

// Steps 1 and 2 (the organisation part) on the seeded fictional company (seed/organisation.json): 5 sites, 13 teams (IT with its four inside, D-52), each led by a management role (no named people, D-24). The tests run in order on one
// server; what one changes it changes back or leaves out of the others' counts.
const rows = (page: Page) => page.locator('table[role=grid] tbody tr:not([aria-hidden])');
// by the name in the first column: a team's name is also a link in the columns "Part of" and "Reports to" (D-52)
const row = (page: Page, name: string) =>
    rows(page).filter({ has: page.locator('td:first-child').getByRole('link', { name, exact: true }) });

test('the overview shows the organisation, its figures and what is to do', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Nordwind Logistik', level: 1 })).toBeVisible();
    await expect(page.getByText('contract warehousing for retail and pharma customers')).toBeVisible();
    await expectFigure(page, 'Open sites by category', 5);
    await expectFigure(page, 'Teams', 13);
    await expect(page.getByRole('region', { name: 'The organisation in figures' })).not.toContainText('People');
    // D-20: a site may be used as several categories, so it counts in each
    await expectFigureValue(page, 'Open sites by category', 'Office', 4);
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
    await expect(rows(page)).toHaveCount(13);
    await expect(row(page, 'IT')).toContainText('Head of IT');
    // the hierarchy and the organigram (D-52): IT reports to Management, Infrastructure is part of System Operations
    await expect(row(page, 'IT')).toContainText('Management');
    await expect(row(page, 'Infrastructure')).toContainText('System Operations');
    await row(page, 'Facility').getByRole('link', { name: 'Facility', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Facility', level: 1 })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Sites' })).toContainText('BRE');
});

test('a team page shows the teams inside it and those reporting to it (D-52)', async ({ page }) => {
    await page.goto('/#/teams');
    await row(page, 'IT').getByRole('link', { name: 'IT', exact: true }).click();
    const inside = page.getByRole('region', { name: 'Teams inside' });
    await expect(inside).toContainText('Development');
    await expect(inside).toContainText('System Operations');
    await expect(inside).not.toContainText('Infrastructure');
    await page.goto('/#/teams');
    await row(page, 'Management').getByRole('link', { name: 'Management', exact: true }).click();
    await expect(page.getByRole('region', { name: 'Reporting to it' })).toContainText('IT');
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

// D-133: what the event store refuses (Tarol 0.8.0-beta.4) is said at the field, and nothing is saved
test('text the store can’t keep is refused at its field, in words', async ({ page }) => {
    await page.goto('/#/teams');
    await page.getByRole('button', { name: 'Form a team', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Form a team' });
    const name = dialog.getByRole('textbox', { name: /^Name/ });
    await name.fill('tdp1.night shift');
    await dialog.getByRole('button', { name: 'Form a team' }).click();
    await expect(name).toHaveAccessibleDescription(/Text can’t start with “tdp1\.”/);
    // U+0000 can’t be typed into a field: the request is changed on its way
    await page.route('**/api/teams', async (route) => {
        const body = route.request().postDataJSON() as { name: string };
        await route.continue({ postData: JSON.stringify({ ...body, name: 'Night\u0000shift' }) });
    });
    await name.fill('Night shift');
    await dialog.getByRole('button', { name: 'Form a team' }).click();
    await expect(name).toHaveAccessibleDescription(/a character that can’t be stored/);
    await page.unroute('**/api/teams');
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog).toBeHidden();
    await expect(row(page, 'Night shift')).toHaveCount(0);
});
