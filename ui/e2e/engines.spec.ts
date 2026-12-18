import { expect, test } from '@playwright/test';

// D-92 on the seeded fictional company: the TMS database runs on PostgreSQL 16 and the WMS database on Microsoft SQL Server
// 2022, both frameworks of the family Database; the temperature history's engine is noted only as text, a to-do.
test('a database engine is a framework that counts the data stores on it', async ({ page }) => {
    await page.goto('/#/frameworks');
    const pg = page.getByRole('row').filter({ hasText: 'PostgreSQL 16' });
    await expect(pg).toContainText('Database engine');
    await expect(pg).toContainText('2028-11-09');
    await pg.getByRole('link', { name: 'PostgreSQL 16', exact: true }).click();
    await expect(page.getByRole('region', { name: 'Data stores' })).toContainText('TMS database');
});

test('a database without its engine is to do on the overview', async ({ page }) => {
    await page.goto('/#/overview');
    await expect(page.getByRole('region', { name: 'To do' })).toContainText(
        'Choose the database engine of Temperature history, so its end of support comes due',
    );
});
