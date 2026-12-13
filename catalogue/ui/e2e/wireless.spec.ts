import { expect, test, type Page } from '@playwright/test';
import { choose, queryBar } from './filters';

// Wireless networks (D-41) on the seeded example landscape: Corp (WPA3-Enterprise through Entra ID, at every site, reaches
// CRM, ERP, Warehouse and Reporting), Guest (open with a captive portal, the internet only) and IoT (WPA2 with a shared
// password, the Hamburg scanners, reaches the Warehouse).
const rows = (page: Page) => page.locator('table[role=grid] tbody tr:not([aria-hidden])');
const column = async (page: Page, index: number): Promise<string[]> =>
    (await rows(page).locator(`td:nth-child(${index})`).allTextContents()).map((s) => s.trim());
const row = (page: Page, name: string) => rows(page).filter({ has: page.getByRole('link', { name, exact: true }) });

test('wireless: how each SSID signs in, where it drops in, what it may reach', async ({ page }) => {
    await page.goto('/#/wireless');
    await expect(rows(page)).toHaveCount(3);
    const corp = row(page, 'Corp');
    await expect(corp).toContainText('WPA3-Enterprise (802.1X)');
    await expect(corp).toContainText('Entra ID');
    await expect(corp).toContainText('Corporate WLAN');
    await expect(corp).toContainText('Frankfurt DC, Hamburg warehouse, Munich office');
    await expect(corp).toContainText('wlc-fra-1');
    // what can the guest Wi-Fi reach? Nothing inside
    const guest = row(page, 'Guest');
    await expect(guest).toContainText('Open');
    await expect(guest).toContainText('Guest WLAN');
    await expect(guest.locator('td:nth-child(11)')).toHaveText('');
    await expect(guest).toContainText('Cisco');

    // which SSIDs use a shared password? A column and a filter, not a finding (D-22)
    await choose(page, 'Sign-in', 'Shared password');
    expect(await column(page, 1)).toEqual(['IoT']);
    await expect(row(page, 'IoT')).toContainText('Warehouse');
    await queryBar(page).fill('');
    await choose(page, 'Sign-in', 'All');
    await page.getByRole('tab', { name: 'WPA2 shared password' }).click();
    expect(await column(page, 1)).toEqual(['IoT']);

    // which wireless networks reach very-high protection needs? Corp, through the ERP
    await page.getByRole('tab', { name: 'All', exact: true }).click();
    await choose(page, 'Highest need reached', 'Very high');
    expect(await column(page, 1)).toEqual(['Corp']);
});

test('an SSID needs openings like a client network: from its segment to what it may reach', async ({ page }) => {
    await page.goto('/#/openings');
    await choose(page, 'Remote access', 'Wi-Fi IoT');
    const iot = rows(page);
    await expect(iot.first()).toContainText('Wi-Fi IoT (IoT WLAN)');
    await expect(iot.first()).toContainText('10.70.0.0/22');
    for (const text of await iot.allTextContents()) expect(text).toContain('wireless: IoT');
    // the guest network needs none
    await queryBar(page).fill('Wi-Fi Guest');
    await expect(rows(page)).toHaveCount(0);
});

test('an enterprise SSID names its identity provider (D-29)', async ({ page }) => {
    await page.goto('/#/wireless');
    await page.getByRole('button', { name: 'Add wireless network' }).click();
    const form = page.getByRole('dialog', { name: 'Add wireless network' });
    await form.getByLabel('SSID').fill('Staff');
    await form.getByLabel('Purpose').selectOption({ label: 'Corporate' });
    await form.getByLabel('Security').selectOption({ label: 'WPA2-Enterprise (802.1X)' });
    await form.getByLabel('Trust').selectOption({ label: 'Internal' });
    await form.getByRole('combobox', { name: 'Segment (required)' }).selectOption({ index: 1 });
    await form.getByRole('button', { name: 'Add wireless network' }).click();
    await expect(form).toContainText('An enterprise SSID signs its clients in through an identity provider; name it.');
});

test('the network view draws each SSID in the segment its clients drop into', async ({ page }) => {
    await page.goto('/?view=network#/map');
    // the box inside its segment's area (boxes and areas are siblings in the SVG: compare where they are)
    const outer = await page.locator('g.system', { hasText: 'Guest WLAN' }).locator('rect.frame').boundingBox();
    const inner = await page.locator('g.component', { hasText: 'Wi-Fi Guest' }).locator('rect.box').boundingBox();
    expect(outer && inner && inner.x > outer.x && inner.y > outer.y).toBe(true);
    expect(outer && inner && inner.x + inner.width < outer.x + outer.width).toBe(true);
    await expect(page.locator('g.component', { hasText: 'Wi-Fi Corp' })).toContainText('WPA3-Enterprise');
    await expect(page.locator('p.status')).toContainText('3 wireless networks');
});
