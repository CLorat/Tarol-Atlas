import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { choose, queryBar } from './filters';

// The network (D-24) on the seeded example landscape: four sites (Frankfurt DC, Hamburg warehouse, Munich office, and
// Offenbach DC, the DR site with no host, D-48), a
// site-to-site VPN Hamburg – Frankfurt carrying the scanner gateway's call to the WMS, and a redundant MPLS line Munich –
// Frankfurt. The tests run in order on one server; what one changes it changes back.
const rows = (page: Page) => page.locator('table[role=grid] tbody tr:not([aria-hidden])');
const column = async (page: Page, index: number): Promise<string[]> =>
    (await rows(page).locator(`td:nth-child(${index})`).allTextContents()).map((s) => s.trim());
// a row by the name in its first column (a site's name is in other rows' "Connected to" too)
const row = (page: Page, name: string) => rows(page).filter({ has: page.getByRole('link', { name, exact: true }) });

test('sites: the hosts at each, what runs there and the sites it is joined to', async ({ page }) => {
    await page.goto('/#/sites');
    await expect(rows(page)).toHaveCount(4);
    expect(await column(page, 1)).toEqual(['Frankfurt DC', 'Hamburg warehouse', 'Munich office', 'Offenbach DC']);
    await expect(row(page, 'Frankfurt DC')).toContainText('Mainhaus Colocation');
    await expect(row(page, 'Frankfurt DC')).toContainText('Hamburg warehouse, Munich office');
    await expect(row(page, 'Hamburg warehouse')).toContainText('Warehouse');
    // the Munich office's old host is decommissioned; the print server and the access control run there (D-62)
    await expect(row(page, 'Munich office').locator('td').nth(4)).toHaveText('2');

    await queryBar(page).fill('kind:office');
    expect(await column(page, 1)).toEqual(['Hamburg warehouse', 'Munich office']);
});

test("site connections: what a line or VPN carries, and whether there's another path", async ({ page }) => {
    await page.goto('/#/site-connections');
    await expect(rows(page)).toHaveCount(2);
    expect(await column(page, 1)).toEqual(['MPLS Munich – Frankfurt', 'VPN Hamburg – Frankfurt']);
    const vpn = row(page, 'VPN Hamburg – Frankfurt');
    await expect(vpn).toContainText('Hamburg warehouse – Frankfurt DC');
    await expect(vpn).toContainText('Telekabel');
    // the VPN is down: the scanner gateway loses the WMS, and nothing else joins the two sites
    await expect(vpn).toContainText('Warehouse/wms-scanner-gateway → Warehouse/wms-api');
    await expect(vpn.locator('td').nth(9)).toHaveText('');

    await choose(page, 'Redundant', 'Yes');
    expect(await column(page, 1)).toEqual(['MPLS Munich – Frankfurt']);

    await queryBar(page).fill('');
    await choose(page, 'Redundant', 'All');
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download CSV' }).click();
    const file = await download;
    expect(file.suggestedFilename()).toBe('site-connections.csv');
    const lines = (await readFile(await file.path(), 'utf8'))
        .replace(/^\uFEFF/, '')
        .trimEnd()
        .split('\r\n');
    expect(lines[0]).toBe(
        'Name,Kind,Sites,Provider,Mbit/s,Redundant,Links carried,Carries,Systems,Other paths,Ends on,Contract ends,State',
    );
    expect(lines).toHaveLength(3);
});

test("hosts: each host's site, as a column and a filter", async ({ page }) => {
    await page.goto('/#/hosts');
    await choose(page, 'Site', 'Hamburg warehouse');
    expect(await column(page, 1)).toEqual(['scada-ham-01', 'wms-ham-01']);
    await row(page, 'wms-ham-01').getByRole('link', { name: 'Hamburg warehouse' }).click();
    await expect(page.getByRole('heading', { name: 'Hamburg warehouse', level: 1 })).toBeVisible();
    await expect(page.getByRole('link', { name: 'wms-ham-01', exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: 'VPN Hamburg – Frankfurt', exact: true })).toBeVisible();
});

test('a site connection joins two open sites; a site with active hosts is not closed (D-24)', async ({ page }) => {
    await page.goto('/#/site-connections');
    await page.getByRole('button', { name: 'Add site connection' }).click();
    const form = page.getByRole('dialog', { name: 'Add site connection' });
    await form.getByLabel('Name').fill('VPN Munich – Hamburg');
    await form.getByLabel('Kind').selectOption({ label: 'Site-to-site VPN' });
    const site = form.getByRole('combobox', { name: 'Site (required)' });
    // each open site with its kind and location
    await expect(site.getByRole('option', { name: 'Munich office · Office · Munich, Leopoldstraße 40' })).toHaveCount(
        1,
    );
    await site.selectOption({ label: 'Munich office · Office · Munich, Leopoldstraße 40' });
    await form
        .getByRole('combobox', { name: 'Peer (required)' })
        .selectOption({ label: 'Munich office · Office · Munich, Leopoldstraße 40' });
    await form.getByRole('button', { name: 'Add site connection' }).click();
    await expect(form).toContainText('A connection joins two different sites.');
    await form
        .getByRole('combobox', { name: 'Peer (required)' })
        .selectOption({ label: 'Hamburg warehouse · Office · Hamburg, Am Hafen 12' });
    await form.getByRole('button', { name: 'Add site connection' }).click();
    await expect(form).toBeHidden();

    await page.goto('/#/site-connections');
    await expect(row(page, 'VPN Munich – Hamburg')).toContainText('Munich office – Hamburg warehouse');
    // ended again: the list shows it as history
    await row(page, 'VPN Munich – Hamburg').getByRole('link', { name: 'VPN Munich – Hamburg' }).click();
    await page.getByRole('button', { name: 'Actions' }).click();
    await page.getByRole('menuitem', { name: 'End site connection' }).click();
    const end = page.getByRole('dialog', { name: 'End site connection' });
    await end.getByRole('button', { name: 'End site connection' }).click();
    await expect(end).toBeHidden();
    await page.goto('/#/site-connections');
    await expect(row(page, 'VPN Munich – Hamburg')).toContainText('Ended');

    // a site with an active host stays open
    await page.goto('/#/sites');
    await page.getByRole('link', { name: 'Hamburg warehouse', exact: true }).click();
    await page.getByRole('button', { name: 'Actions' }).click();
    await page.getByRole('menuitem', { name: 'Close site' }).click();
    const close = page.getByRole('dialog', { name: 'Close site' });
    await close.getByRole('button', { name: 'Close site' }).click();
    await expect(close).toContainText(
        'Active hosts are still at the site; move them to another site or decommission them first.',
    );
});

test('segments: trust, VLAN and ranges, the hosts in each, and the links from lower trust', async ({ page }) => {
    await page.goto('/#/segments');
    // eight wired (two for the devices, D-62), three wireless (D-41)
    await expect(rows(page)).toHaveCount(11);
    const db = row(page, 'FRA Database');
    await expect(db).toContainText('Restricted');
    await expect(db).toContainText('130');
    await expect(db).toContainText('10.10.130.0/24');
    await expect(db).toContainText('FRA Application');
    // the application tier reaches the databases: links into higher trust, shown as a count, not a finding (D-22)
    await expect(row(page, 'FRA Application')).toContainText('FRA DMZ');

    await queryBar(page).fill('trust:restricted');
    expect(await column(page, 1)).toEqual(['FRA Database', 'FRA Management', 'HAM OT line 3']);
});

test('links: the segments each crosses, and those into higher trust', async ({ page }) => {
    await page.goto('/#/components/links');
    await choose(page, 'Crosses', 'Into higher trust');
    const crosses = rows(page).filter({ hasText: 'shop-web' });
    await expect(crosses.first()).toContainText('FRA DMZ → FRA Application (into higher trust)');
    for (const text of await rows(page).allTextContents()) expect(text).toContain('(into higher trust)');
});

test('the network view: segments as areas, hosts in them, arrows into higher trust marked', async ({ page }) => {
    await page.goto('/#/map');
    await page.getByRole('button', { name: 'Network', exact: true }).click();
    await expect(page).toHaveURL(/\?view=network#\/map$/);
    await expect(page.getByRole('heading', { name: 'Network view', level: 1 })).toBeVisible();
    // the segments as containers, a host a box inside its segment
    const segment = page.locator('g.system', { hasText: 'FRA Database' });
    await expect(segment).toContainText('Restricted · VLAN 130 · 10.10.130.0/24');
    const outer = await segment.locator('rect.frame').boundingBox();
    const inner = await page.locator('g.component', { hasText: 'db-fra1-01' }).locator('rect.box').boundingBox();
    expect(outer && inner && inner.x > outer.x && inner.y > outer.y).toBe(true);
    // the arrows into higher trust are marked, and the list names them
    await expect(page.locator('path.arrow.up').first()).toBeVisible();
    await expect(
        page.locator('.arrows li[data-crossing=up]', {
            hasText: 'web-fra1-01 (FRA DMZ) → app-fra1-01 (FRA Application)',
        }),
    ).toHaveCount(1);
    await expect(page.locator('p.status')).toContainText(
        '11 segments, 16 hosts, 3 client networks, 3 wireless networks',
    );

    // a reload keeps the view; Systems goes back to the landscape map
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Network view', level: 1 })).toBeVisible();
    await page.getByRole('button', { name: 'Systems', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Landscape map', level: 1 })).toBeVisible();
    await expect(page).toHaveURL(/\/#\/map$/);
});

test("a host's segment is chosen among the active segments (D-25)", async ({ page }) => {
    await page.goto('/#/hosts');
    await page.getByRole('link', { name: 'nas-fra1-01', exact: true }).click();
    await page.getByRole('button', { name: 'Actions' }).click();
    await page.getByRole('menuitem', { name: 'Assign host segment' }).click();
    const form = page.getByRole('dialog', { name: 'Assign host segment' });
    const segment = form.getByRole('combobox', { name: 'Segment (required)' });
    await expect(segment.getByRole('option', { name: 'FRA Management · Restricted · VLAN 199' })).toHaveCount(1);
    await segment.selectOption({ label: 'FRA Management · Restricted · VLAN 199' });
    await form.getByRole('button', { name: 'Assign host segment' }).click();
    await expect(form).toBeHidden();
    await page.goto('/#/segments');
    await expect(row(page, 'FRA Management').locator('td').nth(5)).toHaveText('1');
    // back where it was
    await page.goto('/#/hosts');
    await page.getByRole('link', { name: 'nas-fra1-01', exact: true }).click();
    await page.getByRole('button', { name: 'Actions' }).click();
    await page.getByRole('menuitem', { name: 'Assign host segment' }).click();
    await form
        .getByRole('combobox', { name: 'Segment (required)' })
        .selectOption({ label: 'FRA Database · Restricted · VLAN 130' });
    await form.getByRole('button', { name: 'Assign host segment' }).click();
    await expect(form).toBeHidden();
});

test('remote access: who reaches what from outside, with or without MFA, and the highest need reached (D-26)', async ({
    page,
}) => {
    await page.goto('/#/client-networks');
    await expect(rows(page)).toHaveCount(3);
    const admins = row(page, 'Admins');
    await expect(admins).toContainText('Frankfurt DC · FRA Management');
    await expect(admins).toContainText('10.40.0.0/24');
    await expect(admins).toContainText('Very high');
    // the partner reaches the ERP without a second factor
    await choose(page, 'MFA', 'No');
    expect(await column(page, 1)).toEqual(['Partner Nordwerk']);
    await expect(row(page, 'Partner Nordwerk')).toContainText('ERP');
    await expect(row(page, 'Partner Nordwerk')).toContainText('Untrusted');
});

test('databases and shares: the client networks that may reach each ("the very-high database from home")', async ({
    page,
}) => {
    await page.goto('/#/stores');
    const erp = rows(page).filter({ hasText: 'erp-db' });
    await expect(erp).toContainText('Admins, Partner Nordwerk');
    // the partner, without MFA, reaches the ERP's database only
    await choose(page, 'Remote access', 'Partner Nordwerk');
    expect(await column(page, 2)).toEqual(['erp-db']);
});

test('the network view draws the client networks and what they may reach', async ({ page }) => {
    await page.goto('/?view=network#/map');
    const partner = page.locator('g.system', { hasText: 'Partner Nordwerk' });
    await expect(partner).toContainText('Point-to-site VPN · Untrusted');
    await expect(page.locator('g.component', { hasText: 'Clients, no MFA' })).toHaveCount(1);
    await expect(
        page.locator('.arrows li[data-crossing=up]', { hasText: 'Admins (Point-to-site VPN) → FRA Database' }),
    ).toHaveCount(1);
});

test('exposed: what the internet and partners can reach, where it sits and what it holds (D-27)', async ({ page }) => {
    await page.goto('/#/exposed');
    await expect(rows(page)).toHaveCount(3);
    // widest first: the internet, then partners
    expect(await column(page, 1)).toEqual(['Webshop/payflow:https', 'Webshop/shop-api:https', 'ERP/erp-core:https']);
    const api = rows(page).filter({ hasText: 'Webshop/shop-api:https' });
    await expect(api).toContainText('HTTPS 443/TCP');
    await expect(api).toContainText('app-fra1-01');
    await expect(api).toContainText('FRA Application');
    await choose(page, 'Reachable from', 'Partners');
    expect(await column(page, 1)).toEqual(['ERP/erp-core:https']);
});

test("an interface's exposure is set from its page, and the model's tab lists what the internet reaches", async ({
    page,
}) => {
    await page.goto('/#/components/interfaces');
    await page.getByRole('tab', { name: 'From the internet' }).click();
    await expect(rows(page)).toHaveCount(2);
    await page.getByRole('tab', { name: 'All' }).click();
    await rows(page).filter({ hasText: 'crm-api' }).getByRole('link', { name: 'https' }).click();
    await page.getByRole('button', { name: 'Actions' }).click();
    await page.getByRole('menuitem', { name: 'Set interface exposure' }).click();
    const form = page.getByRole('dialog', { name: 'Set interface exposure' });
    await form.getByLabel('Exposure').selectOption({ label: 'Partners' });
    await form.getByRole('button', { name: 'Set interface exposure' }).click();
    await expect(form).toBeHidden();
    await page.goto('/#/exposed');
    await expect(rows(page)).toHaveCount(4);
    // back to internal only
    await page.goto('/#/components/interfaces');
    await rows(page).filter({ hasText: 'crm-api' }).getByRole('link', { name: 'https' }).click();
    await page.getByRole('button', { name: 'Actions' }).click();
    await page.getByRole('menuitem', { name: 'Set interface exposure' }).click();
    await form.getByLabel('Exposure').selectOption({ label: 'Internal only' });
    await form.getByRole('button', { name: 'Set interface exposure' }).click();
    await expect(form).toBeHidden();
});

test('the network view names the hosts that expose an interface', async ({ page }) => {
    await page.goto('/?view=network#/map');
    await expect(page.locator('g.component', { hasText: 'app-fra1-01' })).toContainText('↗ Internet');
    await expect(page.locator('g.component', { hasText: 'erp-fra1-01' })).toContainText('↗ Partners');
});

test('required openings: from, to, port and protocol, derived from the links and remote access (D-28)', async ({
    page,
}) => {
    await page.goto('/#/openings');
    await expect(rows(page).first()).toBeVisible();
    // the web front end calls into the application segment: one opening for both of its systems' links
    const web = rows(page)
        .filter({ hasText: 'web-fra1-01 (FRA DMZ)' })
        .filter({ hasText: 'app-fra1-01 (FRA Application)' });
    await expect(web).toHaveCount(1);
    await expect(web).toContainText('10.10.110.0/24');
    await expect(web).toContainText('10.10.120.0/24');
    await expect(web).toContainText('HTTPS');
    await expect(web).toContainText('443/TCP');
    await expect(web).toContainText('Into higher trust');
    await expect(web).toContainText('Webshop/shop-web → Webshop/shop-api');
    // the admins' pool to the databases
    await choose(page, 'Remote access', 'Admins');
    const admins = rows(page).filter({ hasText: 'db-fra1-01 (FRA Database)' }).filter({ hasText: 'PostgreSQL' });
    await expect(admins).toHaveCount(1);
    await expect(admins).toContainText('10.40.0.0/24');
    await expect(admins).toContainText('remote access: Admins');
    // inside one segment no firewall is passed
    await choose(page, 'Remote access', 'All');
    await choose(page, 'Through a firewall', 'No (one segment)');
    for (const text of await rows(page).allTextContents()) expect(text).toContain('No (one segment)');

    await choose(page, 'Through a firewall', 'All');
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download CSV' }).click();
    const file = await download;
    expect(file.suggestedFilename()).toBe('required-openings.csv');
    const lines = (await readFile(await file.path(), 'utf8'))
        .replace(/^\uFEFF/, '')
        .trimEnd()
        .split('\r\n');
    expect(lines[0]).toBe(
        'From,Source addresses,To,Destination addresses,Protocol,Port,Through a firewall,Crosses,Needed by,Systems',
    );
});
