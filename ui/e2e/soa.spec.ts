import { expect, test } from '@playwright/test';

// D-87 on the seeded fictional company: EU GDP's chapters 3 and 9 are covered by requirements (9 by two), chapter 10 (brokers)
// does not apply, the other seven are not covered yet.
test('the statement of applicability shows what applies and what covers it', async ({ page }) => {
    await page.goto('/#/soa');
    await page.getByRole('combobox', { name: 'Regime' }).selectOption({ label: 'EU GDP guidelines 2013/C 343/01' });
    await expect(page.getByRole('status')).toHaveText('9 clauses apply: 2 covered, 7 not covered; 1 do not apply.');
    const table = page.getByRole('table', { name: 'Statement of applicability' });
    const chapter9 = table.getByRole('row').filter({ hasText: 'Transportation' });
    await expect(chapter9).toContainText('Store and carry medicines at 15–25 °C, with records');
    await expect(chapter9).toContainText('Qualified temperature-controlled vehicles with calibrated recorders');
    const brokers = table.getByRole('row').filter({ hasText: 'Brokers' });
    await expect(brokers).toContainText('No');
    await expect(brokers).toContainText('it does not broker them');
    await expect(table.getByRole('row').filter({ hasText: 'Self-inspections' })).toContainText('Not covered');
});

test('a clause shows the requirements that cover it', async ({ page }) => {
    await page.goto('/#/soa');
    await page.getByRole('combobox', { name: 'Regime' }).selectOption({ label: 'GDPR' });
    await page.getByRole('link', { name: 'Security of processing' }).click();
    await expect(page.getByRole('heading', { name: 'Security of processing', level: 1 })).toBeVisible();
    await expect(page.getByRole('main')).toContainText(
        'Protect personal data by appropriate technical and organisational measures',
    );
});
