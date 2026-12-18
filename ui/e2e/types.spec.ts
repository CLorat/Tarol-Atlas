import { expect, test, type Page } from '@playwright/test';

// D-83 on the seeded fictional company: every host, piece of equipment, data store and service account has a type that
// behaves as its kind (the virtual machines on the vSAN cluster are "VMware VM"), and the applications carry
// characteristics (On-premises, SaaS, Custom-built …). The tests run in order on one server.
const rows = (page: Page) => page.locator('table[role=grid] tbody tr:not([aria-hidden])');
const row = (page: Page, name: string) =>
    rows(page).filter({ has: page.locator('td').first().getByRole('link', { name, exact: true }) });

test('a host shows its type, and a type lists its hosts', async ({ page }) => {
    await page.goto('/#/hosts');
    await expect(row(page, 'tms-app-01')).toContainText('VMware VM');
    await expect(row(page, 'ham-esx-01')).toContainText('Physical server');
    await page.goto('/#/host-types');
    await row(page, 'VMware VM').getByRole('link', { name: 'VMware VM', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'VMware VM', level: 1 })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Of this type' })).toContainText('tms-db-01');
});

test('an application carries characteristics, and a characteristic lists what carries it', async ({ page }) => {
    await page.goto('/#/applications');
    await expect(row(page, 'Telematics portal')).toContainText('SaaS');
    await page.goto('/#/characteristics');
    await row(page, 'GxP-relevant').getByRole('link', { name: 'GxP-relevant', exact: true }).click();
    await expect(page.getByRole('region', { name: 'Applications' })).toContainText('WMS core');
    await expect(page.getByRole('region', { name: 'Applications' })).not.toContainText('Telematics portal');
});

test('a typed seed leaves no asset without a type to do', async ({ page }) => {
    await page.goto('/#/overview');
    const todo = page.getByRole('region', { name: 'To do' });
    await expect(todo).toBeVisible();
    await expect(todo).not.toContainText('Choose the type of');
});
