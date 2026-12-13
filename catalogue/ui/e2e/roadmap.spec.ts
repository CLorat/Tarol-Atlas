import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { chip, choose, queryBar } from './filters';

// The roadmap (E-7, D-54) and the lifecycle in place (E-8, D-55) on the seeded example landscape. The seed's Document
// Archive was to be retired on 2026-11-30 and is still in sunset: overdue from then on, whatever day the test runs.
const rows = (page: Page) => page.locator('table[role=grid] tbody tr:not([aria-hidden])');
const row = (page: Page, change: string, subject: string) =>
    rows(page)
        .filter({ has: page.getByRole('gridcell', { name: change, exact: true }) })
        .filter({ has: page.getByRole('link', { name: subject, exact: true }) });
const timeline = (page: Page) => page.getByRole('region', { name: 'The roadmap by quarter' });

test('roadmap: dated changes by quarter, overdue ones marked, filters in step with the timeline, CSV', async ({
    page,
}) => {
    await page.goto('/#/roadmap');
    await expect(row(page, 'Retirement', 'Document Archive')).toContainText('Overdue');
    await expect(row(page, 'Sunset starts', 'CRM')).toContainText('2027 Q3');
    await expect(row(page, 'Host decommissioned', 'win-fra1-01')).toBeVisible();
    await expect(row(page, 'End of support', 'Ubuntu 20.04')).toContainText('Overdue');
    // the timeline holds the same change, marked overdue in words
    const archive = timeline(page)
        .getByRole('list')
        .getByRole('list')
        .getByRole('listitem')
        .filter({ hasText: 'Document Archive' })
        .filter({ hasText: 'Retirement' });
    await expect(archive).toContainText('Overdue');

    // a filter applies to the list and the timeline alike
    await choose(page, 'Environment', 'Development');
    await expect(row(page, 'Retirement', 'Reporting Dev')).toBeVisible();
    await expect(row(page, 'Retirement', 'Document Archive')).toHaveCount(0);
    await expect(timeline(page)).toContainText('Reporting Dev');
    await expect(timeline(page)).not.toContainText('Document Archive');
    await expect(queryBar(page)).toHaveValue('environment:development');

    // the query bar sets the chips in one step: the overdue changes of the CRM team
    await queryBar(page).fill('status:overdue team:crm');
    await expect(chip(page, 'Status')).toHaveAccessibleName('Status: Overdue');
    await expect(chip(page, 'Owner team')).toHaveAccessibleName('Owner team: CRM');
    await expect(chip(page, 'Environment')).toHaveAccessibleName('Environment');
    await expect(row(page, 'End of support', '.NET 6')).toBeVisible();
    for (const status of await rows(page).locator('td:nth-child(5)').allTextContents())
        expect(status.trim()).toBe('Overdue');
    const shown = await rows(page).count();
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download CSV' }).click();
    const file = await download;
    expect(file.suggestedFilename()).toBe('roadmap.csv');
    const lines = (await readFile(await file.path(), 'utf8'))
        .replace(/^\uFEFF/, '')
        .trimEnd()
        .split('\r\n');
    expect(lines[0]).toBe('Date,Quarter,Change,What,Status,Systems,Owner team,Environment,Highest protection need');
    expect(lines).toHaveLength(shown + 1);
});

test("a system's page says what usually follows, with the systems that still depend on it (E-8)", async ({ page }) => {
    await page.goto('/#/systems');
    await page.getByRole('link', { name: 'Document Archive', exact: true }).first().click();
    await expect(page.getByRole('heading', { name: 'Document Archive', level: 1 })).toBeVisible();
    const next = page.getByRole('note', { name: 'What usually follows' });
    await expect(next).toContainText('The retirement was planned for 2026-11-30; the system is still in sunset.');
    await expect(next).toContainText('1 system still depends on it: ERP.');
    await next.getByRole('button', { name: 'Retire system' }).click();
    await expect(page.getByRole('dialog', { name: 'Retire system' })).toBeVisible();
    await page.getByRole('dialog', { name: 'Retire system' }).getByRole('button', { name: 'Cancel' }).click();
    // the step's day is asked for
    await page.goto('/#/systems');
    await page.getByRole('link', { name: 'CRM Test', exact: true }).first().click();
    await page.getByRole('button', { name: 'Actions' }).click();
    await page.getByRole('menuitem', { name: 'Start sunset' }).click();
    await expect(page.getByRole('dialog', { name: 'Start sunset' }).getByLabel('Started on')).toBeVisible();
});

test('planned dates follow the lifecycle, and show on the roadmap (D-54)', async ({ page }) => {
    await page.goto('/#/systems');
    await page.getByRole('link', { name: 'Webshop Test', exact: true }).first().click();
    await expect(page.getByRole('heading', { name: 'Webshop Test', level: 1 })).toBeVisible();
    await page.getByRole('button', { name: 'Actions' }).click();
    await page.getByRole('menuitem', { name: 'Plan dates' }).click();
    const form = page.getByRole('dialog', { name: 'Plan dates' });
    await form.getByLabel('Sunset on').fill('2029-06-01');
    await form.getByLabel('Retire on').fill('2029-03-01');
    await form.getByRole('button', { name: 'Plan dates' }).click();
    await expect(form).toContainText('The dates follow the lifecycle: go-live, then sunset, then retirement.');
    await form.getByLabel('Retire on').fill('2029-12-31');
    await form.getByRole('button', { name: 'Plan dates' }).click();
    await expect(form).toBeHidden();

    await page.goto('/#/roadmap');
    await expect(row(page, 'Sunset starts', 'Webshop Test')).toContainText('2029 Q2');
    await expect(row(page, 'Retirement', 'Webshop Test')).toContainText('Planned');

    // cleared again: the other tests see the seed's roadmap
    await page.goto('/#/systems');
    await page.getByRole('link', { name: 'Webshop Test', exact: true }).first().click();
    await page.getByRole('button', { name: 'Actions' }).click();
    await page.getByRole('menuitem', { name: 'Plan dates' }).click();
    await form.getByLabel('Sunset on').fill('');
    await form.getByLabel('Retire on').fill('');
    await form.getByRole('button', { name: 'Plan dates' }).click();
    await expect(form).toBeHidden();
});
