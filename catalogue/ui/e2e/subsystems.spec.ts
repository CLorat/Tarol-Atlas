import { expect, test, type Page } from '@playwright/test';
import { choose } from './filters';

// Subsystems (D-66 … D-68) on the seeded example landscape: the ERP is split into Finance (erp-core, erp-batch, erp-ui),
// Logistics (erp-stock) and HR (erp-payroll), its database in the core; the Webshop into Catalogue, Checkout and Accounts;
// the CRM into Sales and Service; the Integration Platform into Broker and Adapters. The other systems are all core. What
// a test changes it changes back.
const rows = (page: Page) => page.locator('table[role=grid] tbody tr:not([aria-hidden])');
const column = async (page: Page, index: number): Promise<string[]> =>
    (await rows(page).locator(`td:nth-child(${index})`).allTextContents()).map((s) => s.trim());
const row = (page: Page, name: string) => rows(page).filter({ has: page.getByRole('gridcell', { name, exact: true }) });

test("a system's page groups its components by subsystem, the core last", async ({ page }) => {
    await page.goto('/#/systems');
    await page.getByRole('link', { name: 'ERP', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'ERP', level: 1 })).toBeVisible();
    const groups = page.locator('table.components tr.part th');
    await expect(groups).toHaveCount(4);
    await expect(groups.nth(0)).toContainText('Finance');
    await expect(groups.nth(0)).toContainText('Payments');
    await expect(groups.nth(0)).toContainText('3 active');
    await expect(groups.nth(3)).toContainText('(core)');
    // each group is its components' rowgroup, named by its heading
    const core = page.getByRole('rowgroup', { name: /^\(core\)/ });
    await expect(core.getByRole('rowheader', { name: 'erp-db' })).toBeVisible();
    // the database serves Finance, Logistics, HR and Reporting: the core rolls up the ERP's very high integrity
    await expect(groups.nth(3)).toContainText('I Very high');
    // a subsystem's heading opens its page
    await groups.nth(1).getByRole('link', { name: 'HR' }).click();
    await expect(page.getByRole('heading', { name: 'HR', level: 1 })).toBeVisible();

    // a system that isn't split has one group, its core
    await page.goto('/#/systems');
    await page.getByRole('link', { name: 'Reporting', exact: true }).click();
    await expect(page.locator('table.components tr.part th')).toHaveText([/^\(core\)/]);
});

test('subsystems: a list with their system, team, components and strictest needs', async ({ page }) => {
    await page.goto('/#/subsystems');
    await expect(rows(page)).toHaveCount(12);
    expect(await column(page, 1)).toEqual([
        'CRM',
        'CRM',
        'ERP',
        'ERP',
        'ERP',
        'Integration Platform',
        'Integration Platform',
        'Production line 3 (SCADA)',
        'Production line 3 (SCADA)',
        'Webshop',
        'Webshop',
        'Webshop',
    ]);
    const checkout = row(page, 'Checkout');
    await expect(checkout).toContainText('Payments');
    // shop-api and payflow; the Webshop's very high availability and 1 h
    await expect(checkout.locator('td').nth(3)).toHaveText('2');
    await expect(checkout).toContainText('Very high');
    await expect(checkout).toContainText('1 h');
    await choose(page, 'System', 'ERP');
    expect(await column(page, 2)).toEqual(['Finance', 'HR', 'Logistics']);
});

test('components and links: the subsystem as a column and a facet', async ({ page }) => {
    await page.goto('/#/components');
    await expect(row(page, 'erp-stock')).toContainText('Logistics');
    await expect(row(page, 'erp-db')).toContainText('(core)');
    await choose(page, 'Subsystem', 'ERP / Finance');
    expect(await column(page, 2)).toEqual(['erp-batch', 'erp-core', 'erp-ui']);
    await choose(page, 'Subsystem', 'ERP / (core)');
    expect(await column(page, 2)).toEqual(['erp-db']);

    // a link with either end in the subsystem: what Logistics needs, and what needs it
    await page.goto('/#/components/links');
    await choose(page, 'Subsystem', 'ERP / Logistics');
    expect(await column(page, 1)).toEqual(['ERP/erp-stock']);
    expect(await column(page, 3)).toEqual(['ERP/erp-db']);
});

test('what is affected names the subsystems hit: "ERP / Finance, HR, Logistics, (core)"', async ({ page }) => {
    await page.goto('/#/components');
    await page.getByRole('link', { name: 'erp-db', exact: true }).click();
    await page.getByRole('link', { name: 'What is affected?' }).click();
    const erp = page.locator('table.affected tbody tr th').filter({ hasText: /^ERP/ });
    await expect(erp).toHaveText('ERP / Finance, HR, Logistics, (core)');
    // a system that isn't split is named alone
    await expect(page.locator('table.affected tbody tr th').filter({ hasText: /^Reporting/ })).toHaveText('Reporting');
});

test('what goes down in a patch window names the subsystems', async ({ page }) => {
    await page.goto('/#/patch-impact');
    await choose(page, 'Patch window', 'Quarterly Saturday');
    await choose(page, 'System', 'ERP');
    // erp-fra1-01 runs everything of the ERP but its database
    await expect(rows(page).first()).toContainText('Finance, HR, Logistics');
});

test('a component is placed in a subsystem of its system, and back in the core (D-68)', async ({ page }) => {
    await page.goto('/#/components');
    await page.getByRole('link', { name: 'erp-db', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'erp-db', level: 1 })).toBeVisible();
    await page.getByRole('button', { name: 'Actions' }).click();
    await page.getByRole('menuitem', { name: 'Place in subsystem' }).click();
    const form = page.getByRole('dialog', { name: 'Place in subsystem' });
    const subsystem = form.getByLabel('Subsystem');
    // each named with its system; a subsystem of another system is offered and refused
    await subsystem.selectOption({ label: 'CRM / Sales' });
    await form.getByRole('button', { name: 'Place in subsystem' }).click();
    await expect(form).toContainText('The subsystem belongs to another system');
    await subsystem.selectOption({ label: 'ERP / Finance' });
    await form.getByRole('button', { name: 'Place in subsystem' }).click();
    await expect(form).toBeHidden();

    await page.goto('/#/components');
    await choose(page, 'Subsystem', 'ERP / Finance');
    expect(await column(page, 2)).toEqual(['erp-batch', 'erp-core', 'erp-db', 'erp-ui']);

    // back in the core
    await row(page, 'erp-db').getByRole('link', { name: 'erp-db', exact: true }).click();
    await page.getByRole('button', { name: 'Actions' }).click();
    await page.getByRole('menuitem', { name: 'Move to the core' }).click();
    const clear = page.getByRole('dialog', { name: 'Move to the core' });
    await clear.getByRole('button', { name: 'Move to the core' }).click();
    await expect(clear).toBeHidden();
    await page.goto('/#/components');
    await choose(page, 'Subsystem', 'ERP / (core)');
    expect(await column(page, 2)).toEqual(['erp-db']);
});

test('a subsystem is not retired while an active component belongs to it (D-66)', async ({ page }) => {
    await page.goto('/#/subsystems');
    await page.getByRole('link', { name: 'Logistics', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Logistics', level: 1 })).toBeVisible();
    await page.getByRole('button', { name: 'Actions' }).click();
    await page.getByRole('menuitem', { name: 'Retire subsystem' }).click();
    const form = page.getByRole('dialog', { name: 'Retire subsystem' });
    await form.getByRole('button', { name: 'Retire subsystem' }).click();
    await expect(form).toContainText('Active components still belong to the subsystem');
});

test('the map: a split system holds its subsystems, each collapses on its own (D-69)', async ({ page }) => {
    await page.goto('/#/map');
    const map = page.getByRole('application', { name: 'Landscape map' });
    const part = (name: string) => map.getByRole('button', { name, exact: true });
    // the ERP's three subsystems and its core, the Webshop's three and its core, the CRM's two and its core, the
    // Integration Platform's two (no core), Production line 3's Control (its Monitoring holds devices only, which the map
    // doesn't draw); the other systems are not split
    await expect(map.locator('g.group')).toHaveCount(14);
    await expect(part('ERP / Finance')).toBeVisible();
    await expect(part('ERP / (core)')).toBeVisible();
    await expect(part('Reporting / (core)')).toHaveCount(0);
    // a link between two subsystems of one system: erp-stock (Logistics) reads and writes erp-db (the core)
    const arrows = map.locator('path.arrow');
    const before = await arrows.count();

    // Finance collapses into one box with its count; its own link (erp-ui calls erp-core) is no longer drawn
    await part('ERP / Finance').locator('text.title').click();
    const selection = page.getByRole('group', { name: 'Selected box' });
    await expect(selection).toContainText('ERP / Finance');
    await selection.getByRole('button', { name: 'Collapse the subsystem' }).click();
    await expect(part('ERP / Finance').locator('text.more')).toHaveText('+3');
    await expect(map.getByRole('button', { name: /^erp-core / })).toHaveCount(0);
    await expect(map.getByRole('button', { name: /^erp-stock / })).toBeVisible();
    expect(await arrows.count()).toBeLessThan(before);
    // and opens again
    await selection.getByRole('button', { name: 'Expand the subsystem' }).click();
    await expect(map.getByRole('button', { name: /^erp-core / })).toBeVisible();
    // the subsystem's page from the map
    await selection.getByRole('link', { name: 'Open its page' }).click();
    await expect(page.getByRole('heading', { name: 'Finance', level: 1 })).toBeVisible();
});

test("devices belong to subsystems too: a subsystem's page lists its devices (D-68)", async ({ page }) => {
    await page.goto('/#/subsystems');
    await page.getByRole('link', { name: 'Monitoring', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Monitoring', level: 1 })).toBeVisible();
    const devices = page.locator('.t-related', {
        has: page.getByRole('heading', { name: 'Devices', exact: true, level: 2 }),
    });
    await expect(devices.locator('tbody tr')).toHaveCount(2);
    await expect(devices).toContainText('Cameras line 3');
    await expect(devices).toContainText('Temperature loggers, hall 3');
});
