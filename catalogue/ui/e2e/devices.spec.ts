import { expect, test, type Page } from '@playwright/test';
import { choose, queryBar } from './filters';

// Network devices (D-38) and HA groups (D-39) on the seeded example landscape: a FortiGate pair at each site (fw-fra, fw-ham,
// fw-muc); the Hamburg pair's members share a patch window; the VPN Hamburg – Frankfurt ends on fw-ham-1 and fw-fra-1.
const rows = (page: Page) => page.locator('table[role=grid] tbody tr:not([aria-hidden])');
const column = async (page: Page, index: number): Promise<string[]> =>
    (await rows(page).locator(`td:nth-child(${index})`).allTextContents()).map((s) => s.trim());
const row = (page: Page, name: string) => rows(page).filter({ has: page.getByRole('link', { name, exact: true }) });

test('network devices: kind, site, operating system and its support, HA group, patch window', async ({ page }) => {
    await page.goto('/#/network-devices');
    // six firewalls, six core switches in three stacks, seven access switches (D-40), one wireless controller (D-41)
    await expect(rows(page)).toHaveCount(20);
    const fw = row(page, 'fw-fra-1');
    await expect(fw).toContainText('Firewall');
    await expect(fw).toContainText('Fortinet FortiGate 600F');
    await expect(fw).toContainText('Frankfurt DC');
    await expect(fw).toContainText('FortiOS 7.4');
    await expect(fw).toContainText('fw-fra · Active (Active/passive)');
    await expect(fw).toContainText('Firewall A');
    await expect(fw).toContainText('FRA DMZ');
    // what ends on it: the VPN from Hamburg and the client networks
    await expect(fw).toContainText('VPN Hamburg – Frankfurt');
    await expect(fw).toContainText('Admins');
    // Munich's FortiOS 7.0 is out of support, as an old host's operating system
    await choose(page, 'OS support', 'Ended');
    // and the scanner closet's switch on IOS XE 16
    expect(await column(page, 1)).toEqual(['acc-ham-1', 'fw-muc-1', 'fw-muc-2']);
    await queryBar(page).fill('');
    await choose(page, 'OS support', 'All');
    await page.getByRole('tab', { name: 'Firewalls' }).click();
    await expect(rows(page)).toHaveCount(6);
});

test('HA groups: members and roles; members sharing a patch window are a column, not a finding', async ({ page }) => {
    await page.goto('/#/network-devices/ha-groups');
    // three firewall pairs and three core stacks
    await expect(rows(page)).toHaveCount(6);
    await expect(row(page, 'fw-ham')).toContainText('fw-ham-1 (Active), fw-ham-2 (Passive)');
    await choose(page, 'Members share a patch window', 'Yes');
    expect(await column(page, 1)).toEqual(['fw-ham']);
    await row(page, 'fw-ham').getByRole('link', { name: 'fw-ham' }).click();
    await expect(page.getByRole('heading', { name: 'fw-ham', level: 1 })).toBeVisible();
    await expect(page.getByRole('link', { name: 'fw-ham-2', exact: true })).toBeVisible();
});

test('required openings name the firewall or HA group a flow passes (D-28, D-38)', async ({ page }) => {
    await page.goto('/#/openings');
    const web = rows(page)
        .filter({ hasText: 'web-fra1-01 (FRA DMZ)' })
        .filter({ hasText: 'app-fra1-01 (FRA Application)' });
    // the pair once, not each member (the 7th column: through a firewall)
    await expect(web.locator('td:nth-child(7)')).toHaveText('fw-fra (Active/passive)');
    // the scanner gateway in Hamburg reaches the WMS in Frankfurt through both sites' pairs
    const scanner = rows(page).filter({ hasText: 'wms-ham-01 (HAM Warehouse LAN)' });
    await expect(scanner.first().locator('td:nth-child(7)')).toHaveText(
        'fw-fra (Active/passive), fw-ham (Active/passive)',
    );
    await choose(page, 'Firewall', 'fw-ham');
    for (const text of await rows(page).allTextContents()) expect(text).toContain('fw-ham');
});

test('a site connection names the firewalls it ends on (D-38)', async ({ page }) => {
    await page.goto('/#/site-connections');
    await expect(row(page, 'VPN Hamburg – Frankfurt')).toContainText('fw-ham-1 – fw-fra-1');
    await page.goto('/#/network-devices');
    await row(page, 'fw-ham-1').getByRole('link', { name: 'fw-ham-1' }).click();
    await expect(page.getByRole('heading', { name: 'fw-ham-1', level: 1 })).toBeVisible();
    await expect(page.getByRole('link', { name: 'VPN Hamburg – Frankfurt', exact: true })).toBeVisible();
});

test('only a firewall separates segments; a firewall joins an HA group (D-38, D-39)', async ({ page }) => {
    await page.goto('/#/network-devices');
    await page.getByRole('button', { name: 'Register network device' }).click();
    const form = page.getByRole('dialog', { name: 'Register network device' });
    await form.getByLabel('Name').fill('core-sw-test');
    await form.getByLabel('Kind').selectOption({ label: 'Core switch' });
    await form.getByRole('button', { name: 'Register network device' }).click();
    await expect(form).toBeHidden();
    await page.goto('/#/network-devices');
    await row(page, 'core-sw-test').getByRole('link', { name: 'core-sw-test' }).click();
    await page.getByRole('button', { name: 'Actions' }).click();
    await page.getByRole('menuitem', { name: 'Set separated segments' }).click();
    const separate = page.getByRole('dialog', { name: 'Set separated segments' });
    await separate.getByRole('button', { name: 'Set separated segments' }).click();
    await expect(separate).toContainText('Only a firewall separates segments.');
    await separate.getByRole('button', { name: 'Cancel' }).click();
    await page.getByRole('button', { name: 'Actions' }).click();
    await page.getByRole('menuitem', { name: 'Decommission network device' }).click();
    const off = page.getByRole('dialog', { name: 'Decommission network device' });
    await off.getByRole('button', { name: 'Decommission network device' }).click();
    await expect(off).toBeHidden();
});

test('switches: uplinks, the access switch on a single uplink, and what is cut off if a core fails (D-40)', async ({
    page,
}) => {
    await page.goto('/#/network-devices');
    await expect(row(page, 'acc-fra-1')).toContainText('core-fra-1, core-fra-2');
    await choose(page, 'Single uplink', 'Yes');
    expect(await column(page, 1)).toEqual(['acc-ham-1']);
    await choose(page, 'Single uplink', 'All');
    // core-ham-1 fails: the scanner closet's switch, its host and the warehouse's gateway lose connectivity
    const core = row(page, 'core-ham-1');
    await expect(core).toContainText('acc-ham-1, wms-ham-01');
    await expect(core).toContainText('Warehouse');
    // its stack partner cuts nothing off
    await expect(row(page, 'acc-fra-1')).toContainText('app-fra1-01, web-fra1-01');

    await page.goto('/#/network-devices/device-connections');
    await expect(rows(page)).toHaveCount(27);
    const closet = rows(page).filter({ hasText: 'acc-ham-1' });
    await expect(closet).toContainText('core-ham-1');
    await expect(closet).toContainText('Gi1/1/1 ↔ Gi1/0/24');
});

test('hosts: the switch each is connected to (D-40)', async ({ page }) => {
    await page.goto('/#/hosts');
    await choose(page, 'Switch', 'acc-fra-3');
    expect(await column(page, 1)).toEqual(['db-fra1-01', 'nas-fra1-01', 'ora-fra1-01', 'sql-fra1-01']);
});

test('the network view draws the devices, their uplinks, the segments a firewall separates and the hosts on a switch', async ({
    page,
}) => {
    await page.goto('/?view=network#/map');
    await expect(page.locator('g.system', { hasText: 'Network devices' })).toHaveCount(3);
    await expect(page.locator('g.component', { hasText: 'core-fra-1' })).toContainText('Core switch');
    await expect(page.locator('.arrows li', { hasText: 'acc-ham-1' }).first()).toBeVisible();
    // without the devices only the links and remote access remain
    await page.getByLabel('Network devices').uncheck();
    await expect(page.locator('g.component', { hasText: 'core-fra-1' })).toHaveCount(0);
});
