import { expect, test } from '@playwright/test';

// D-80 on the seeded fictional company: orders, proof of delivery, positions and driver master data are personal data. The
// TMS database keeps positions without a retention (a to-do on the overview), and TMS core writes orders into it without the
// database declaring them (worked out on the GDPR page). The tests run in order on one server.
test('the GDPR page lists personal data with where it is stored and processed, its basis and retention', async ({
    page,
}) => {
    await page.goto('/#/gdpr');
    await expect(page.getByRole('heading', { name: 'Personal data (GDPR)', level: 1 })).toBeVisible();
    const record = page.getByRole('region', { name: 'Personal data and where it is' });
    const positions = record.locator('tbody', { hasText: 'Positions and driving times' });
    await expect(positions).toContainText('Drivers');
    await expect(positions).toContainText('TMS database');
    await expect(positions).toContainText('Telematics portal');
    await expect(positions).toContainText('Legal obligation (c)');
    await expect(positions).toContainText('1 year');
    const delivery = record.locator('tbody', { hasText: 'Proof of delivery' });
    await expect(delivery).toContainText('10 years after the year of delivery');
    // not personal data: not on the page
    await expect(record).not.toContainText('Temperature readings');
});

test('personal data an interface brings into a data store that does not declare it is worked out on the page', async ({
    page,
}) => {
    await page.goto('/#/gdpr');
    const undeclared = page.getByRole('region', { name: 'Personal data a data store receives without declaring it' });
    await expect(undeclared).toContainText('Declare that TMS database stores Orders and tours');
    await expect(undeclared).toContainText('TMS core to its database');
    await expect(undeclared).not.toContainText('Proof-of-delivery archive');
});

test('stored personal data without a retention is to do on the overview', async ({ page }) => {
    await page.goto('/#/overview');
    const todo = page.getByRole('region', { name: 'To do' });
    await expect(todo).toContainText('Say how long TMS database keeps Positions and driving times');
    await expect(todo).not.toContainText('Say how long Proof-of-delivery archive keeps');
});
