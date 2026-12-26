import { expect, test } from '@playwright/test';

// D-99 on the seeded fictional company: the automatic interfaces placed through the hosts their applications and data stores
// run on and the segments those hosts and devices are in. The driver app at AWS reaches the TMS from the Cloud zone into
// the Server zone; the pallet scale in OT reaches the WMS; the Webfleet portal's host and the proof-of-delivery archive can't
// be placed.
test('the network plan derives the flows between zones from the interfaces', async ({ page }) => {
    await page.goto('/#/network-plan?part=flows');
    const flows = page.getByRole('table', { name: 'Required flows' });
    const driver = flows.getByRole('row').filter({ hasText: 'Driver app to TMS' });
    await expect(driver).toContainText('Cloud → Server');
    await expect(driver).toContainText('into higher trust');
    await expect(driver).toContainText('HTTPS (REST), 443/tcp');
    await expect(flows.getByRole('row').filter({ hasText: 'Pallet scale to WMS' })).toContainText('OT → Server');
    await expect(flows.getByRole('row').filter({ hasText: 'TMS core to its database' })).toContainText(
        'within its zone',
    );
    await expect(flows.getByRole('row').filter({ hasText: 'Monitoring server to history' })).toContainText(
        'on the same host',
    );
    await page.getByRole('tab', { name: 'Zone to zone' }).click();
    const matrix = page.getByRole('table', { name: 'Zone to zone' });
    await expect(matrix.getByRole('row').filter({ has: page.getByRole('rowheader', { name: 'Cloud' }) })).toContainText(
        '1',
    );
    await page.getByRole('tab', { name: /^Can’t be placed \(/ }).click();
    const unplaced = page.getByRole('tabpanel', { name: /^Can’t be placed \(/ });
    await expect(unplaced).toContainText('Telematics to TMS: webfleet-eu is in no network segment');
    await expect(unplaced).toContainText('Proof of delivery to the archive: Proof-of-delivery archive runs on no host');
    await expect(unplaced).toContainText('2 manual interfaces');
});
