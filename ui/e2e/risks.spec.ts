import { expect, test } from '@playwright/test';

// D-84 on the seeded fictional company: GDP judges stricter (action from RPN 80 or severity 8) than ISO/IEC 27001 (the defaults,
// RPN 100 or severity 9). Four risks: a temperature excursion on the characteristic GxP-relevant (reduced), a cold room door
// on the kind of space Cold room under GDP and ISO (reduced), snapshots on the host type VMware VM (accepted by the head of IT),
// and the telematics vendor's outage on the telematics portal with no decision yet (to do). The tests run in order on one server.
test('the register judges a risk per regime, with its treatment and who accepted it', async ({ page }) => {
    await page.goto('/#/risks');
    const register = page.getByRole('tabpanel', { name: /^Risk register \(/ });
    const door = register.getByRole('row').filter({ hasText: 'Cold room door left open' });
    await expect(door).toContainText('160');
    await expect(door).toContainText('EU GDP guidelines 2013/C 343/01: action required');
    await expect(door).toContainText('ISO/IEC 27001:2022: action required');
    const snapshots = register.getByRole('row').filter({ hasText: 'Snapshots fill the datastore' });
    await expect(snapshots).toContainText('72');
    await expect(snapshots).toContainText('no action required');
    await expect(snapshots).toContainText('Accepted by Head of IT on 2026-12-01');
    await expect(register.getByRole('row').filter({ hasText: 'Vendor outage stops tour tracking' })).toContainText(
        'not decided',
    );
});

test('an asset carries the risks of its type and of its characteristics', async ({ page }) => {
    await page.goto('/#/risks?part=assets');
    const carried = page.getByRole('tabpanel', { name: /^What each asset carries \(/ });
    await expect(
        carried.getByRole('row').filter({ hasText: 'tms-app-01' }).filter({ hasText: 'Snapshots' }),
    ).toContainText('its type VMware VM');
    await expect(
        carried.getByRole('row').filter({ hasText: 'WMS core' }).filter({ hasText: 'Temperature excursion' }),
    ).toContainText('its characteristic GxP-relevant');
    await expect(
        carried.getByRole('row').filter({ hasText: 'Telematics portal' }).filter({ hasText: 'Temperature' }),
    ).toHaveCount(0);
});

test('a risk nobody has decided about is to do on the overview', async ({ page }) => {
    await page.goto('/#/overview');
    const todo = page.getByRole('region', { name: 'To do' });
    await expect(todo).toContainText('Decide what to do about Vendor outage stops tour tracking');
    await expect(todo).not.toContainText('Decide what to do about Snapshots fill the datastore');
});

// D-85: reduced by requirements from risk treatment; the residual judged per regime (GDP acceptable up to 40, ISO up to 60)
test('a reduced risk shows its requirements and whether each regime accepts its residual', async ({ page }) => {
    await page.goto('/#/risks');
    const register = page.getByRole('tabpanel', { name: /^Risk register \(/ });
    const door = register.getByRole('row').filter({ hasText: 'Cold room door left open' });
    await expect(door).toContainText('7 · 3 · 2 = 42');
    await expect(door).toContainText('Cold room doors alarm after 60 seconds');
    await expect(door).toContainText('EU GDP guidelines 2013/C 343/01: action required; residual not acceptable');
    await expect(door).toContainText('ISO/IEC 27001:2022: action required; residual acceptable');
    await page.getByRole('link', { name: 'Probe alarms reach the on-call phone' }).first().click();
    await expect(page.getByRole('region', { name: 'Reduces the risks' })).toContainText(
        'Temperature excursion goes unnoticed',
    );
});
