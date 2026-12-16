import { expect, test, type Page } from '@playwright/test';

// D-43 on the seeded fictional company: 5 vendor kinds, 11 vendors and 8 contracts. Webfleet's contract ran out at the end of
// November 2026 and is still in force, HR Cloud GmbH processes personal data without a DPA, and Building management has no
// vendor. A contract's notice deadline moves into the Due list with the day, so the tests name the contract that ran out
// instead. The tests run in order on one server.
const rows = (page: Page) => page.locator('table[role=grid] tbody tr:not([aria-hidden])');
const row = (page: Page, name: string) =>
    rows(page).filter({ has: page.locator('td').first().getByRole('link', { name, exact: true }) });

test('vendors list their kind and contracts, and a vendor’s page what it supplies', async ({ page }) => {
    await page.goto('/#/vendors');
    await expect(row(page, 'Schmitz Cargobull')).toContainText('Vehicle and equipment manufacturer');
    await row(page, 'Schmitz Cargobull').getByRole('link', { name: 'Schmitz Cargobull', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Schmitz Cargobull', level: 1 })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Contracts' })).toContainText('Reefer trailer full-service lease');
    const systems = page.getByRole('region', { name: 'Technical systems it supplies' });
    await expect(systems).toContainText('S.KO reefer technology');
    await expect(systems).toContainText('Trailer telematics unit');
});

test('a contract covers systems, hosts and spaces and answers requirements', async ({ page }) => {
    await page.goto('/#/contracts');
    await row(page, 'Reefer trailer full-service lease')
        .getByRole('link', { name: 'Reefer trailer full-service lease', exact: true })
        .click();
    await expect(page.getByRole('heading', { name: 'Reefer trailer full-service lease', level: 1 })).toBeVisible();
    await expect(page.getByRole('main')).toContainText('S.KO reefer trailers');
    await expect(page.getByRole('main')).toContainText('Qualified temperature-controlled vehicles');
    // the fleet's page names the contract that covers it
    await page.getByRole('link', { name: 'S.KO reefer trailers' }).first().click();
    await expect(page.getByRole('region', { name: 'Contracts' })).toContainText('Reefer trailer full-service lease');
});

test('a cloud host names its provider among the vendors', async ({ page }) => {
    await page.goto('/#/hosts');
    await expect(row(page, 'driver-app-k8s')).toContainText('Amazon Web Services');
    await expect(row(page, 'webfleet-eu')).toContainText('Webfleet');
});

test('a contract that ran out is due, and vendors and systems without what they need are to do', async ({ page }) => {
    await page.goto('/#/due');
    await expect(
        page.getByRole('link', {
            name: /^Fleet telematics service with Webfleet ended on 2026-11-30: record its renewal/,
        }),
    ).toBeVisible();
    await page.goto('/#/overview');
    const todo = page.getByRole('region', { name: 'To do' });
    await expect(todo).toContainText(
        'Agree a data processing agreement with HR Cloud GmbH: it processes personal data for us',
    );
    await expect(todo).toContainText('Choose the vendor of Building management');
    await expect(todo).not.toContainText('Choose the vendor of TMS');
    await todo.getByRole('link', { name: 'Choose the vendor of Building management' }).click();
    await expect(page.getByRole('heading', { name: 'Building management', level: 1 })).toBeVisible();
});

test('a vendor earns the highest of what its contracts in force cover, and says through what', async ({ page }) => {
    await page.goto('/#/protection-needs');
    const vendors = page.locator('section', { has: page.getByRole('heading', { name: 'Vendors', level: 2 }) });
    const line = (name: string) =>
        vendors.locator('tbody tr').filter({ has: page.getByRole('link', { name, exact: true }) });
    // the TMS earns High, Very high, Very high (assets.spec.ts); the contract covers it, the driver app and their applications
    await expect(line('Transporeon').locator('td')).toHaveText([
        'Transporeon',
        'Software vendor',
        'High',
        'Very high',
        'Very high',
        '—',
        /Driver app.*TMS/,
    ]);
    // the lease covers the trailer fleet, which line haul needs Restricted (D-42)
    await expect(line('Schmitz Cargobull').locator('td').nth(5)).toHaveText('Restricted');
    await expect(line('Schmitz Cargobull').locator('td').last()).toContainText('S.KO reefer trailers');
    // no contract with the in-house vendor
    await expect(line('Nordwind Logistik (in-house)').locator('td').last()).toHaveText('Nothing it covers is needed');
});

test('a contract ends after it starts', async ({ page }) => {
    await page.goto('/#/contracts');
    await page.getByRole('button', { name: 'Add a contract' }).click();
    const dialog = page.getByRole('dialog', { name: 'Add a contract' });
    await dialog.getByRole('combobox', { name: /^Vendor/ }).fill('Test');
    await page.getByRole('option', { name: 'Testo' }).click();
    await dialog.getByRole('textbox', { name: /^Subject/ }).fill('Logger calibration');
    await dialog.getByLabel(/^Starts/).fill('2027-01-01');
    await dialog.getByLabel(/^Ends/).fill('2026-12-31');
    await dialog.getByRole('combobox', { name: /^Owner/ }).fill('Wareh');
    await page.getByRole('option', { name: 'Warehousing' }).click();
    await dialog.getByRole('button', { name: 'Add a contract' }).click();
    await expect(dialog).toContainText('A contract ends after it starts.');
});
