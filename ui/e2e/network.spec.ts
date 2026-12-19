import { expect, test, type Page } from '@playwright/test';

// D-95 on the seeded fictional company: seven network zones with their trust, seven segments (six VLANs at HAM and HAM-2, the
// driver app's VPC at AWS), the hosts, equipment and OT devices placed in them; the Webfleet cloud instance is in none.
const rows = (page: Page) => page.locator('table[role=grid] tbody tr:not([aria-hidden])');
const row = (page: Page, name: string) =>
    rows(page).filter({ has: page.locator('td').first().getByRole('link', { name, exact: true }) });

test('a segment shows its zone, VLAN and subnet, and counts what is in it', async ({ page }) => {
    await page.goto('/#/segments');
    const srv = row(page, 'HAM-SRV');
    await expect(srv).toContainText('Server');
    await expect(srv).toContainText('10.10.20.0/24');
    await expect(srv).toContainText('20');
    await srv.getByRole('link', { name: 'HAM-SRV', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'HAM-SRV', level: 1 })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Hosts' })).toContainText('tms-app-01');
    await expect(page.getByRole('region', { name: 'Hosts' })).toContainText('10.10.20.11');
    await expect(page.getByRole('region', { name: 'Equipment' })).toContainText('ham-fw-01');
});

test('a zone lists its segments, and a site its network segments', async ({ page }) => {
    await page.goto('/#/network-zones');
    await expect(row(page, 'OT')).toContainText('High');
    await row(page, 'OT').getByRole('link', { name: 'OT', exact: true }).click();
    await expect(page.getByRole('region', { name: 'Segments' })).toContainText('HAM-2-OT');
    await page.goto('/#/sites');
    await row(page, 'HAM-2').getByRole('link', { name: 'HAM-2', exact: true }).click();
    await expect(page.getByRole('region', { name: 'Network segments' })).toContainText('HAM-2-OT');
});

test('a host in no segment is to do on the overview', async ({ page }) => {
    await page.goto('/#/overview');
    const todo = page.getByRole('region', { name: 'To do' });
    await expect(todo).toContainText('Place webfleet-eu in its network segment');
    await expect(todo).not.toContainText('Place tms-app-01 in its network segment');
    await expect(todo).not.toContainText('Place ham-vsan-01 in its network segment');
});
