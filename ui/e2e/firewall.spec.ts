import { expect, test } from '@playwright/test';

// D-100 on the seeded fictional company: six rules on ham-fw-01, five reviewed. The network plan names the rule that lets
// each zone crossing through; the monitoring gateway's flow into the management network (the monitoring server is also in
// it) has none; the old vendor access lets no flow through, serves no interface and was never reviewed.
test('the network plan names the firewall rule for each crossing, and the crossing without one', async ({ page }) => {
    await page.goto('/#/network-plan?part=flows');
    const flows = page.getByRole('table', { name: 'Required flows' });
    await expect(flows.getByRole('row').filter({ hasText: 'Driver app to TMS' }).first()).toContainText(
        'Driver app to TMS',
    );
    const driver = flows.getByRole('row').filter({ has: page.getByRole('link', { name: 'Driver app backend' }) });
    await expect(driver.getByRole('link', { name: 'Driver app to TMS', exact: true })).toHaveCount(2);
    const gateway = flows.getByRole('row').filter({ hasText: 'Gateway to monitoring server' });
    await expect(gateway).toContainText('OT to monitoring (MQTT)');
    await expect(gateway).toContainText('no rule');
    await page.getByRole('tab', { name: /^Rules no flow needs \(/ }).click();
    await expect(page.getByRole('tabpanel', { name: /^Rules no flow needs \(/ })).toContainText(
        'Old vendor access (ham-fw-01)',
    );
});

test('the overview lists the firewall to-dos, the server’s and the app’s', async ({ page }) => {
    await page.goto('/#/overview');
    const todo = page.getByRole('region', { name: 'To do' });
    await expect(todo).toContainText(
        'Record a firewall rule for Gateway to monitoring server: it crosses OT → Management, and no rule lets it through',
    );
    await expect(todo).toContainText('Check Old vendor access on ham-fw-01: no flow of the network plan needs it');
    await expect(todo).toContainText('Name the interfaces Old vendor access on ham-fw-01 serves, or remove it');
    await expect(todo).toContainText('Review Old vendor access on ham-fw-01: it was never reviewed');
    await expect(todo).not.toContainText('Driver app to TMS: it crosses');
});

test('a firewall lists its rules', async ({ page }) => {
    await page.goto('/#/firewall-rules');
    await expect(page.getByRole('row').filter({ hasText: 'Scale to WMS' })).toContainText('ham-fw-01');
    await page.goto('/#/equipment');
    await page.getByRole('link', { name: 'ham-fw-01', exact: true }).first().click();
    await expect(page.getByRole('region', { name: 'Firewall rules' })).toContainText('Admins to servers');
});
