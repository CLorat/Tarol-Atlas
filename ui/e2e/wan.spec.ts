import { expect, test } from '@playwright/test';

// D-102 on the seeded fictional company: HAM's fibre backed up by LTE, both ending at ham-fw-01, which has no redundant partner
// and routes every segment at HAM and HAM-2; HAM-2 has one fibre that ends at no named device.
test('a site lists its WAN links, a provider its links, a device what it routes', async ({ page }) => {
    await page.goto('/#/wan-links');
    const fibre = page.getByRole('row').filter({ hasText: 'HAM fibre' });
    await expect(fibre).toContainText('Elbe Fibre');
    await expect(fibre).toContainText('1,000');
    await expect(fibre).toContainText('ham-fw-01');
    await page.goto('/#/sites');
    await page.getByRole('link', { name: 'HAM', exact: true }).first().click();
    await expect(page.getByRole('region', { name: 'WAN links' })).toContainText('HAM LTE backup');
    await page.goto('/#/equipment');
    await page.getByRole('link', { name: 'ham-fw-01', exact: true }).first().click();
    await expect(page.getByRole('region', { name: 'Routes the segments' })).toContainText('HAM-2-OT');
    await expect(page.getByRole('region', { name: 'WAN links ending at it' })).toContainText('HAM fibre');
});

test('the single points of failure are on the topology and the overview', async ({ page }) => {
    await page.goto('/#/topology');
    const spof = page.getByRole('region', { name: 'Single points of failure' });
    await expect(spof).toContainText('Every WAN link of HAM ends at ham-fw-01, which has no redundant partner');
    await expect(spof).toContainText('HAM-2 reaches the outside through one WAN link only (HAM-2 fibre)');
    await expect(spof).toContainText(
        'ham-fw-01 routes HAM-2-OT, HAM-DMZ, HAM-GUEST, HAM-MGMT, HAM-OFFICE, HAM-SRV alone',
    );
    await page.goto('/#/overview');
    const todo = page.getByRole('region', { name: 'To do' });
    await expect(todo).toContainText('HAM-2 reaches the outside through one WAN link only (HAM-2 fibre)');
    await expect(todo).toContainText('Name the router or firewall HAM-2 fibre ends at');
    await expect(todo).not.toContainText('Name the device that routes HAM-SRV');
});
