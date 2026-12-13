import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { chip, choose } from './filters';

// Review campaigns (E-11, D-56, D-57) on the seeded example landscape: "Yearly review 2027" (team Security) covers the live
// production systems; Webshop and ERP are confirmed, HR handed back as "not mine", the rest wait.
const rows = (page: Page) => page.locator('table[role=grid] tbody tr:not([aria-hidden])');
const campaignPage = async (page: Page, name: string): Promise<void> => {
    await page.goto('/#/reviews');
    await page.getByRole('link', { name, exact: true }).click();
    await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible();
};

test("a campaign's progress per team, its checklist and what changed during it", async ({ page }) => {
    await campaignPage(page, 'Yearly review 2027');
    const progress = page.getByRole('table', { name: 'Progress per team' });
    await expect(progress.getByRole('row', { name: /^Payments/ })).toContainText('Done');
    await expect(progress.getByRole('row', { name: /^Platform/ })).toContainText('In time');
    const checklist = page.getByRole('table', { name: 'Systems' });
    await expect(checklist.getByRole('row', { name: /^HR/ })).toContainText('Not mine');
    await expect(checklist.getByRole('row', { name: /^HR/ })).toContainText(
        'People data is reviewed with the works council',
    );
    await expect(checklist.getByRole('row', { name: /^Webshop/ })).toContainText('Still right');
    await expect(page.getByRole('heading', { name: 'What changed during the review', level: 2 })).toBeVisible();
    await expect(page.getByRole('list', { name: 'What changed during the review' })).toContainText(
        'Confirmed as still right',
    );
});

test('a system is fixed in place, with a reason for its new needs, then confirmed as still right', async ({ page }) => {
    await page.goto('/#/systems');
    await page.getByRole('link', { name: 'Reporting', exact: true }).first().click();
    const note = page.getByRole('note', { name: 'Review' });
    await expect(note).toContainText('Waiting for review in Yearly review 2027, due 2027-03-31.');

    // reclassifying during the review needs a reason
    await page.getByRole('button', { name: 'Actions' }).click();
    await page.getByRole('menuitem', { name: 'Classify system' }).click();
    const classify = page.getByRole('dialog', { name: 'Classify system' });
    await classify.getByLabel('Availability').selectOption({ label: 'High' });
    await classify.getByRole('button', { name: 'Classify system' }).click();
    await expect(classify).toContainText('During a review, say why the protection needs change.');
    await classify.getByLabel('Reason').fill('The board report moved to a weekly run');
    await classify.getByRole('button', { name: 'Classify system' }).click();
    await expect(classify).toBeHidden();

    await note.getByRole('button', { name: 'Still right' }).click();
    const confirm = page.getByRole('dialog', { name: 'Still right' });
    await confirm.getByRole('button', { name: 'Still right' }).click();
    await expect(confirm).toBeHidden();
    await expect(note).toBeHidden();
    await expect(page.getByText(/^Last confirmed on \d{4}-\d{2}-\d{2} by /)).toBeVisible();

    await campaignPage(page, 'Yearly review 2027');
    await expect(page.getByRole('table', { name: 'Systems' }).getByRole('row', { name: /^Reporting/ })).toContainText(
        'Still right',
    );
    await expect(page.getByRole('list', { name: 'What changed during the review' })).toContainText(
        'The board report moved to a weekly run',
    );
});

test('a campaign starts over the live systems its scope picks, and closing it ends the reviews still waiting', async ({
    page,
}) => {
    await page.goto('/#/reviews');
    await page.getByRole('button', { name: 'Start review campaign' }).click();
    const form = page.getByRole('dialog', { name: 'Start review campaign' });
    await form.getByRole('combobox', { name: /^Team/ }).fill('Secu');
    await form.getByRole('option', { name: 'Security' }).click();
    await form.getByLabel('Name').fill('Test systems 2027');
    await form.getByLabel('Due').fill('2027-02-28');
    await form.getByLabel('Scope environment').selectOption({ label: 'QA/Test' });
    await expect(form).toContainText('2 live systems: CRM Test, Webshop Test.');
    await form.getByRole('button', { name: 'Start review campaign' }).click();
    // the new campaign's page; its systems are put under review shortly after (a reaction)
    await expect(page.getByRole('heading', { name: 'Test systems 2027', level: 1 })).toBeVisible();
    const checklist = page.getByRole('table', { name: 'Systems' });
    await expect(async () => {
        await page.getByRole('button', { name: 'Reload' }).click();
        await expect(checklist.getByRole('row', { name: /^CRM Test/ })).toContainText('Waiting for review', {
            timeout: 1000,
        });
    }).toPass();

    await page.getByRole('button', { name: 'Actions' }).click();
    await page.getByRole('menuitem', { name: 'Close campaign' }).click();
    const close = page.getByRole('dialog', { name: 'Close campaign' });
    await close.getByRole('button', { name: 'Close campaign' }).click();
    await expect(close).toBeHidden();
    await expect(async () => {
        await page.getByRole('button', { name: 'Reload' }).click();
        await expect(checklist.getByRole('row', { name: /^CRM Test/ })).toContainText('Not reviewed', {
            timeout: 1000,
        });
    }).toPass();
});

test('review due: every system with its interval and the day its next review is due, CSV', async ({ page }) => {
    await page.goto('/#/review-due');
    const webshop = rows(page).filter({ has: page.getByRole('link', { name: 'Webshop', exact: true }) });
    await expect(webshop).toContainText('Every 6 months');
    await expect(webshop).toContainText('Still right');
    await choose(page, 'Next review', 'Never confirmed');
    await expect(chip(page, 'Next review')).toHaveAccessibleName('Next review: Never confirmed');
    await expect(
        rows(page).filter({ has: page.getByRole('link', { name: 'Document Archive', exact: true }) }),
    ).toHaveCount(1);
    await expect(webshop).toHaveCount(0);
    const shown = await rows(page).count();
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download CSV' }).click();
    const file = await download;
    expect(file.suggestedFilename()).toBe('review-due.csv');
    const lines = (await readFile(await file.path(), 'utf8'))
        .replace(/^\uFEFF/, '')
        .trimEnd()
        .split('\r\n');
    expect(lines).toHaveLength(shown + 1);
});
