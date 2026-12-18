import { expect, test } from '@playwright/test';

// D-86 on the seeded fictional company: the door risk on the kind of space Cold room is reduced by two requirements; both are
// reviewed fulfilled on cold store 1 and the door alarm only partly on cold store 2. Its residual (42) is acceptable to
// ISO/IEC 27001 (60) and not to GDP (40). The snapshot risk is accepted under ISO. The tests run in order on one server.
test('the audit view groups a regime’s risks per asset: reduced, accepted, open', async ({ page }) => {
    await page.goto('/#/audit');
    await page.getByLabel('Regime').selectOption({ label: 'ISO/IEC 27001:2022' });
    const reduced = page.getByRole('region', { name: /^Reduced to an acceptable level/ });
    await expect(reduced.getByRole('row').filter({ hasText: 'Cold room door left open' })).toContainText(
        'Cold store 1',
    );
    await expect(reduced).not.toContainText('Cold store 2');
    const accepted = page.getByRole('region', { name: /^Accepted/ });
    await expect(accepted).toContainText('Snapshots fill the datastore');
    await expect(accepted).toContainText('Head of IT');
    const open = page.getByRole('region', { name: /^Open, not yet reduced/ });
    const door2 = open.getByRole('row').filter({ hasText: 'Cold store 2' });
    await expect(door2).toContainText('Cold room doors alarm after 60 seconds: Partly fulfilled');
    await expect(door2).toContainText('160');
    await expect(door2).toContainText('42');
});

test('a residual a regime does not accept stays open there, however well it is met', async ({ page }) => {
    await page.goto('/#/audit');
    await page.getByLabel('Regime').selectOption({ label: 'EU GDP guidelines 2013/C 343/01' });
    await expect(page.getByRole('region', { name: /^Reduced to an acceptable level/ })).not.toContainText(
        'Cold store 1',
    );
    await expect(
        page
            .getByRole('region', { name: /^Open, not yet reduced/ })
            .getByRole('row')
            .filter({ hasText: 'Cold store 1' }),
    ).toContainText('Cold room door left open');
});

test('a requirement only partly met on an asset is to do on the overview', async ({ page }) => {
    await page.goto('/#/overview');
    await expect(page.getByRole('region', { name: 'To do' })).toContainText(
        'Meet Cold room doors alarm after 60 seconds: its last review found it not fully met',
    );
});
