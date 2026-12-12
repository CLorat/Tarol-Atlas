import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { choose, queryBar } from './filters';

// The network (D-24) on the seeded example landscape: three sites (Frankfurt DC, Hamburg warehouse, Munich office), a
// site-to-site VPN Hamburg – Frankfurt carrying the scanner gateway's call to the WMS, and a redundant MPLS line Munich –
// Frankfurt. The tests run in order on one server; what one changes it changes back.
const rows = (page: Page) => page.locator('table[role=grid] tbody tr:not([aria-hidden])');
const column = async (page: Page, index: number): Promise<string[]> =>
    (await rows(page).locator(`td:nth-child(${index})`).allTextContents()).map((s) => s.trim());
// a row by the name in its first column (a site's name is in other rows' "Connected to" too)
const row = (page: Page, name: string) => rows(page).filter({ has: page.getByRole('link', { name, exact: true }) });

test('sites: the hosts at each, what runs there and the sites it is joined to', async ({ page }) => {
    await page.goto('/#/sites');
    await expect(rows(page)).toHaveCount(3);
    expect(await column(page, 1)).toEqual(['Frankfurt DC', 'Hamburg warehouse', 'Munich office']);
    await expect(row(page, 'Frankfurt DC')).toContainText('Mainhaus Colocation');
    await expect(row(page, 'Frankfurt DC')).toContainText('Hamburg warehouse, Munich office');
    await expect(row(page, 'Hamburg warehouse')).toContainText('Warehouse');
    // the Munich office's one host is decommissioned: no host, no system there
    await expect(row(page, 'Munich office').locator('td').nth(4)).toHaveText('0');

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
        'Name,Kind,Sites,Provider,Mbit/s,Redundant,Links carried,Carries,Systems,Other paths,Contract ends,State',
    );
    expect(lines).toHaveLength(3);
});

test("hosts: each host's site, as a column and a filter", async ({ page }) => {
    await page.goto('/#/hosts');
    await choose(page, 'Site', 'Hamburg warehouse');
    expect(await column(page, 1)).toEqual(['wms-ham-01']);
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
