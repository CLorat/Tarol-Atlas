import { expect, test } from '@playwright/test';

// D-91 on the seeded fictional company: devices, equipment and applications name their manufacturer from the list; the pallet
// scale's maker stays noted only as text (Mettler Toledo), a to-do on the overview.
test('the manufacturers list counts what each one makes', async ({ page }) => {
    await page.goto('/#/manufacturers');
    const apc = page.getByRole('row').filter({ hasText: 'APC' });
    await expect(apc).toContainText('3');
    await apc.getByRole('link', { name: 'APC', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'APC', level: 1 })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Equipment' })).toContainText('ham-pdu-a');
});

test('the equipment list shows the manufacturer chosen from the list', async ({ page }) => {
    await page.goto('/#/equipment');
    await expect(page.getByRole('row').filter({ hasText: 'ham-fw-01' })).toContainText('Fortinet');
});

test('a maker noted only as text is to do on the overview', async ({ page }) => {
    await page.goto('/#/overview');
    await expect(page.getByRole('region', { name: 'To do' })).toContainText(
        'Choose the manufacturer of Pallet scale dock 1: its maker is noted only as text (Mettler Toledo)',
    );
});
