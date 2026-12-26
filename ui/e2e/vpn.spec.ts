import { expect, test } from '@playwright/test';

// D-101 on the seeded fictional company: a tunnel from ham-fw-01 to the driver app's VPC at AWS, the staff's remote access
// with a second factor for dispatchers and the service desk, and the vendor support access without either, never reviewed.
test('a VPN is an asset with its gateway, other end, roles and a risk', async ({ page }) => {
    await page.goto('/#/vpns');
    await expect(page.getByRole('row').filter({ hasText: 'AWS tunnel' })).toContainText('Amazon Web Services');
    await page.getByRole('link', { name: 'Staff remote access', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Staff remote access', level: 1 })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Risks' })).toContainText(
        'A stolen laptop connects through the remote access',
    );
    await page.goto('/#/roles');
    await page.getByRole('link', { name: 'Dispatcher', exact: true }).first().click();
    await expect(page.getByRole('region', { name: 'Remote access' })).toContainText('Staff remote access');
    await page.goto('/#/vendors');
    await page.getByRole('link', { name: 'Amazon Web Services', exact: true }).first().click();
    await expect(page.getByRole('region', { name: 'VPN tunnels' })).toContainText('AWS tunnel');
});

test('remote access without a second factor or roles, and an unreviewed VPN, are to do', async ({ page }) => {
    await page.goto('/#/overview');
    const todo = page.getByRole('region', { name: 'To do' });
    await expect(todo).toContainText('Require a second factor for Vendor support access, or say that it is required');
    await expect(todo).toContainText('Name the roles that may connect through Vendor support access');
    await expect(todo).toContainText('Review Vendor support access: it was never reviewed');
    await expect(todo).not.toContainText('Require a second factor for Staff remote access');
});

test('the risks page shows the VPN carrying its risk', async ({ page }) => {
    await page.goto('/#/risks?part=assets');
    await expect(page.getByText('Staff remote access').first()).toBeVisible();
});
