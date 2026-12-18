import { expect, test, type Page } from '@playwright/test';

// D-81 on the seeded fictional company: four service accounts. The WMS's account is rotated by hand and was never rotated (due),
// the vCenter backup account has no owner (to do); the gMSA and the managed identity rotate themselves. The tests run in order
// on one server.
const rows = (page: Page) => page.locator('table[role=grid] tbody tr:not([aria-hidden])');
const row = (page: Page, name: string) =>
    rows(page).filter({ has: page.locator('td').first().getByRole('link', { name, exact: true }) });

test('service accounts list where they live, who answers for them and how they are rotated', async ({ page }) => {
    await page.goto('/#/accounts');
    await expect(row(page, 'gmsa-tms$')).toContainText('Group managed service account (gMSA)');
    await expect(row(page, 'gmsa-tms$')).toContainText('Active Directory');
    await expect(row(page, 'svc-vcenter-backup')).toContainText('A system of its own');
    await expect(row(page, 'svc-vcenter-backup')).toContainText('2026-11-02');
    await row(page, 'gmsa-tms$').getByRole('link', { name: 'gmsa-tms$', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'gmsa-tms$', level: 1 })).toBeVisible();
    await expect(page.getByRole('main')).toContainText('TMS core');
});

test('an application shows the accounts it runs as', async ({ page }) => {
    await page.goto('/#/applications');
    await page.getByRole('link', { name: 'WMS core', exact: true }).first().click();
    await expect(page.getByRole('region', { name: 'Service accounts' })).toContainText('svc-wms');
});

test('a rotation never recorded is due, and an account without an owner is to do', async ({ page }) => {
    await page.goto('/#/due');
    await expect(page.getByRole('main')).toContainText('Rotate the secret of svc-wms: no rotation is recorded');
    await expect(page.getByRole('main')).not.toContainText('Rotate the secret of gmsa-tms$');
    await page.goto('/#/overview');
    const todo = page.getByRole('region', { name: 'To do' });
    await expect(todo).toContainText('Name the team that answers for svc-vcenter-backup');
    await expect(todo).not.toContainText('Name the team that answers for svc-wms');
});
