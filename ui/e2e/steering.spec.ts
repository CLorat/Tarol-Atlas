import { expect, test, type Page } from '@playwright/test';
import { expectFigure } from './figures';

// D-18 (the DQS whitepaper's K2) on the seeded fictional company: 3 open objectives (the temperature excursions one was due
// on 2026-11-30, so it is due), the management review 2026 held and 2027 planned, and 6 rows of the communication matrix.
// The tests run in order on one server; the last one evaluates the due objective.
const rows = (page: Page) => page.locator('table[role=grid] tbody tr:not([aria-hidden])');
const row = (page: Page, name: string) => rows(page).filter({ has: page.getByRole('link', { name, exact: true }) });
const due = 'Every temperature excursion recorded and assessed';

test('the overview counts the open objectives and lists the one past its day', async ({ page }) => {
    await page.goto('/');
    await expectFigure(page, 'Open objectives', 3);
    await expect(page.getByRole('region', { name: 'To do' })).toContainText(
        `Evaluate ${due}: it was due on 2026-11-30`,
    );
});

test('an objective names its measure, target, plan, regimes and processes', async ({ page }) => {
    await page.goto('/#/objectives');
    await expect(rows(page)).toHaveCount(3);
    await row(page, 'On-time delivery of at least 97 %')
        .getByRole('link', { name: 'On-time delivery of at least 97 %' })
        .click();
    await expect(page.getByRole('heading', { name: 'On-time delivery of at least 97 %', level: 1 })).toBeVisible();
    // the fields, not the change history beside them (D-132), which holds the same values
    const fields = page.locator('.t-detail-main');
    await expect(fields.getByText('≥ 97 % in each month of the second quarter')).toBeVisible();
    await expect(fields.getByText('ISO 9001:2015')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Dispatch', exact: true })).toBeVisible();
});

test('the management reviews: one held with its decisions, the next planned', async ({ page }) => {
    await page.goto('/#/management-reviews');
    await expect(rows(page)).toHaveCount(2);
    await expect(row(page, 'Management review 2027')).toContainText('Planned');
    await row(page, 'Management review 2026').getByRole('link', { name: 'Management review 2026' }).click();
    // the fields, not the change history beside them (D-132), which holds the same values
    await expect(page.locator('.t-detail-main').getByText('Integrated scope confirmed')).toBeVisible();
});

test('a review is not recorded as held ahead', async ({ page }) => {
    await page.goto('/#/management-reviews');
    await row(page, 'Management review 2027').getByRole('link', { name: 'Management review 2027' }).click();
    await page.getByRole('button', { name: 'Actions' }).click();
    await page.getByRole('menuitem', { name: 'Record the review' }).click();
    const dialog = page.getByRole('dialog', { name: 'Record the review' });
    await dialog.getByRole('textbox', { name: /^Held on/ }).fill('2099-01-01');
    await dialog.getByRole('button', { name: 'Record the review' }).click();
    await expect(dialog).toContainText('held today or earlier');
});

test('the communication matrix says what, to whom, when, by whom and how', async ({ page }) => {
    await page.goto('/#/communication');
    await expect(rows(page)).toHaveCount(6);
    await expect(row(page, 'Personal data breaches')).toContainText('Data protection authority');
    await expect(row(page, 'Personal data breaches')).toContainText('Within 72 hours');
});

test('an evaluated objective is no longer due', async ({ page }) => {
    await page.goto('/#/objectives');
    await row(page, due).getByRole('link', { name: due }).click();
    await page.getByRole('button', { name: 'Actions' }).click();
    await page.getByRole('menuitem', { name: 'Achieved' }).click();
    const dialog = page.getByRole('dialog', { name: 'Achieved' });
    await dialog.getByRole('button', { name: 'Achieved' }).click();
    await expect(dialog).toBeHidden();
    await page.goto('/#/due');
    await expect(page.getByRole('heading', { name: 'Due', level: 1 })).toBeVisible();
    await expect(page.getByText(/^Evaluate Every temperature excursion/)).toHaveCount(0);
});
