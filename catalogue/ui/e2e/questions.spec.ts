import { expect, test, type Page } from '@playwright/test';
import { choose } from './filters';

// Open questions (D-52) on the seeded example landscape: payflow (the Webshop's payment service) runs on no recorded host,
// the Warehouse, the Integration Platform and CRM Test hold personal data without a retention. The tests run in order on
// one server; what one changes it changes back.
const rows = (page: Page) => page.locator('table[role=grid] tbody tr:not([aria-hidden])');
const row = (page: Page, item: string) => rows(page).filter({ has: page.getByRole('gridcell', { name: item }) });

test('open questions: a named list per question with its count, no severity', async ({ page }) => {
    await page.goto('/#/questions');
    await expect(page.getByRole('heading', { name: 'Open questions', level: 1 })).toBeVisible();
    const question = (name: string) => page.getByRole('listitem').filter({ hasText: name });
    await expect(question('Where does this component run?')).toContainText('1 open');
    await expect(question('How long is this personal data kept?')).toContainText('3 open');
    // a count opens its lines
    await question('Where does this component run?').getByRole('link').click();
    await expect(page).toHaveURL(/question=componentHost#\/questions\/list$/);
    await expect(rows(page)).toHaveCount(1);
    await expect(rows(page).first()).toContainText('Webshop/payflow');
    // the menu has the page; nothing counts or colours it there (D-50)
    await expect(
        page.getByRole('navigation', { name: 'Lists' }).getByRole('link', { name: 'Open questions' }),
    ).toHaveText('Open questions');
});

test('open questions: the most important first, and answered in the row', async ({ page }) => {
    await page.goto('/#/questions/list');
    await choose(page, 'Question', 'How long is this personal data kept?');
    await expect(rows(page)).toHaveCount(3);
    // the Integration Platform's availability is very high: first
    await expect(rows(page).first()).toContainText('Integration Platform');
    await expect(rows(page).first()).toContainText('Very high');

    await choose(page, 'Question', 'Where does this component run?');
    await row(page, 'Webshop/payflow').getByRole('button', { name: 'Assign component host: Webshop/payflow' }).click();
    const form = page.getByRole('dialog', { name: 'Assign component host' });
    await form.getByLabel('Host').selectOption({ label: 'nas-fra1-01 · Appliance' });
    await form.getByRole('button', { name: 'Assign component host' }).click();
    await expect(form).toBeHidden();
    // answered: the question has no line left
    await expect(rows(page)).toHaveCount(0);

    // back to the seed's: the component runs on no host again
    await page.goto('/#/components');
    await page.getByRole('link', { name: 'payflow', exact: true }).click();
    await page.getByRole('button', { name: 'Actions' }).click();
    await page.getByRole('menuitem', { name: 'Clear component host' }).click();
    const clear = page.getByRole('dialog', { name: 'Clear component host' });
    await clear.getByRole('button', { name: 'Clear component host' }).click();
    await expect(clear).toBeHidden();
});
