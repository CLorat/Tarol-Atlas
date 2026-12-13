import { expect, test, type Page } from '@playwright/test';
import { choose } from './filters';

// Devices (D-62, D-63) on the seeded example landscape: line 3 in the Hamburg hall (PLCs ×6, HMIs ×4, temperature loggers
// ×120 on out-of-support firmware, cameras ×12, all in HAM OT line 3, around the SCADA server), six printers on floors in
// Munich and Hamburg, and badge readers ×30 on MUC IoT. The scanner gateway in the warehouse LAN reads the SCADA server.
// The tests change nothing. The network devices (firewalls, switches) are devices.spec.ts.
const rows = (page: Page) => page.locator('table[role=grid] tbody tr:not([aria-hidden])');
const column = async (page: Page, index: number): Promise<string[]> =>
    (await rows(page).locator(`td:nth-child(${index})`).allTextContents()).map((s) => s.trim());
const row = (page: Page, name: string) => rows(page).filter({ has: page.getByRole('gridcell', { name, exact: true }) });

test('devices: single devices and groups, with tabs for OT, printers and IoT', async ({ page }) => {
    await page.goto('/#/devices');
    await expect(rows(page)).toHaveCount(11);
    // a group shows its count
    await expect(row(page, 'Temperature loggers, hall 3')).toContainText('×120');
    await expect(row(page, 'Temperature loggers, hall 3')).toContainText('Hall 3');
    // its subsystem (D-68): the PLCs control the line, the loggers monitor it
    await expect(row(page, 'PLCs line 3')).toContainText('Control');
    await expect(row(page, 'Temperature loggers, hall 3')).toContainText('Monitoring');
    await page.getByRole('tab', { name: 'OT', exact: true }).click();
    expect(await column(page, 1)).toEqual([
        'Cameras line 3',
        'HMIs line 3',
        'PLCs line 3',
        'Temperature loggers, hall 3',
    ]);
    await page.getByRole('tab', { name: 'IoT', exact: true }).click();
    expect(await column(page, 1)).toEqual(['Badge readers']);
    await page.getByRole('tab', { name: 'Printers' }).click();
    await expect(rows(page)).toHaveCount(6);
});

test('which printers are on floor 2 in Munich?', async ({ page }) => {
    await page.goto('/#/devices');
    await page.getByRole('tab', { name: 'Printers' }).click();
    await choose(page, 'Site', 'Munich office');
    await choose(page, 'Floor or room', 'Floor 2');
    expect(await column(page, 1)).toEqual(['Printer MUC 2.07', 'Printer MUC 2.14']);
});

test('which device groups run firmware past end of support?', async ({ page }) => {
    await page.goto('/#/devices');
    await choose(page, 'Firmware support', 'Ended');
    await choose(page, 'Single or group', 'Group');
    expect(await column(page, 1)).toEqual(['Temperature loggers, hall 3']);
    await expect(row(page, 'Temperature loggers, hall 3')).toContainText('Messwerk LX 1');
    await expect(row(page, 'Temperature loggers, hall 3')).toContainText('2024-06-30');
});

test('what can reach the OT segment? Its links from lower trust, and what reaches each device', async ({ page }) => {
    await page.goto('/#/segments');
    const ot = row(page, 'HAM OT line 3');
    await expect(ot).toContainText('HAM Warehouse LAN');
    await expect(ot).toContainText('Temperature loggers, hall 3 ×120');
    await page.goto('/#/devices');
    // the PLCs are polled by the SCADA server and the HMIs, all inside the OT segment
    await expect(row(page, 'PLCs line 3')).toContainText(
        'Production line 3 (SCADA)/scada-server (reads and writes, from HAM OT line 3)',
    );
    // they inherit the line's very high availability along the links (D-11)
    await expect(row(page, 'PLCs line 3')).toContainText('Very high');
});

test('what stops if the SCADA server fails? The line, and the warehouse that reads it', async ({ page }) => {
    await page.goto('/#/components');
    await page.getByRole('link', { name: 'scada-server', exact: true }).click();
    await page.getByRole('link', { name: 'What is affected?' }).click();
    await expect(page.getByTestId('impact-summary')).toHaveText(/affects 2 systems/);
    await expect(page.locator('table.affected tbody tr th')).toHaveText([
        'Production line 3 (SCADA) / Control',
        'Warehouse',
    ]);
});

test('the network view draws devices in their segment, a group as one box with its count', async ({ page }) => {
    await page.goto('/?view=network#/map');
    await expect(page.locator('g.system', { hasText: 'HAM OT line 3' })).toBeVisible();
    await expect(page.locator('g.component', { hasText: 'PLCs line 3' })).toContainText('×6');
    await expect(page.locator('g.component', { hasText: 'Temperature loggers' })).toContainText('×120');
    await expect(page.locator('p.status')).toContainText('11 devices');
});
