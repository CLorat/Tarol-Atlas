import { expect, test } from '@playwright/test';

// D-90 on the seeded fictional company: Dispatch receives transport orders from retail customers and positions from
// Webfleet, and hands tour plans to Regional distribution and freight offers to Transporeon; it says why and on what basis.
// Hiring and qualification receives driver records from HR Cloud GmbH and says neither why nor on what basis: both are
// marked missing. Storage and cold chain's temperature records carry no personal data, so it has no entry.
test('the record of processing shows each process that handles personal data', async ({ page }) => {
    await page.goto('/#/processing-record');
    const dispatch = page.getByRole('region', { name: 'Dispatch' });
    await expect(dispatch).toContainText('Planning tours and telling customers when their goods arrive');
    await expect(dispatch).toContainText('Contract (b)');
    await expect(dispatch).toContainText('Positions and driving times');
    await expect(dispatch).toContainText('Retail customers');
    await expect(dispatch).toContainText('Webfleet');
    await expect(dispatch).toContainText('Regional distribution');
    await expect(dispatch).toContainText('Transporeon');
    await expect(dispatch).toContainText('TMS core');
    await expect(page.getByRole('region', { name: 'Hiring and qualification' })).toContainText('Missing');
    await expect(page.getByRole('region', { name: 'Storage and cold chain' })).toHaveCount(0);
});

test('a process lists what it receives and delivers', async ({ page }) => {
    await page.goto('/#/processes');
    await page.getByRole('link', { name: 'Dispatch', exact: true }).first().click();
    const flows = page.getByRole('region', { name: 'Inputs and outputs' });
    await expect(flows).toContainText('Transport orders');
    await expect(flows).toContainText('Tour plans');
});
