import { expect, test } from '@playwright/test';

// D-96 on the seeded fictional company: the HAM server room's cabling. Each ESX server hangs off both core switches (a
// redundant pair of links), the switches are linked to each other and both uplink to the firewall; the UPS's management
// port hangs off the first switch.
test('the topology shows what hangs off a switch, port by port, per site', async ({ page }) => {
    await page.goto('/#/topology');
    const ham = page.getByRole('region', { name: 'HAM', exact: true });
    const sw = ham.getByRole('region', { name: 'ham-core-sw-01' });
    const connected = sw.getByRole('table', { name: 'What hangs off it', exact: true });
    const esx = connected.getByRole('row').filter({ hasText: 'ham-esx-01' });
    await expect(esx).toContainText('Te1/0/1');
    await expect(esx).toContainText('vmnic0');
    await expect(esx).toContainText('10 Gbit/s');
    await expect(esx).toContainText('HAM-SRV (20)');
    await expect(esx).toContainText('(redundant)');
    await expect(connected).toContainText('ham-ups-01');
    await expect(sw.getByRole('table', { name: 'Hangs off', exact: true })).toContainText('ham-fw-01');
    await expect(sw.getByRole('table', { name: 'Redundant partners', exact: true })).toContainText('ham-core-sw-02');
    // seen from the firewall: both switches hang off it
    const fw = ham
        .getByRole('region', { name: 'ham-fw-01' })
        .getByRole('table', { name: 'What hangs off it', exact: true });
    await expect(fw).toContainText('ham-core-sw-01');
    await expect(fw).toContainText('ham-core-sw-02');
});

test('a host lists its links, and a link its redundant partner', async ({ page }) => {
    await page.goto('/#/network-links');
    await page.getByRole('link', { name: 'C-HAM-001', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'C-HAM-001', level: 1 })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Redundant partner of' })).toContainText('C-HAM-002');
    await page.goto('/#/hosts');
    await page.getByRole('link', { name: 'ham-esx-02', exact: true }).first().click();
    const links = page.getByRole('region', { name: 'Network links' });
    await expect(links).toContainText('C-HAM-003');
    await expect(links).toContainText('C-HAM-004');
});
