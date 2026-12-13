import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { chip, choose, queryBar } from './filters';

// Hosts (D-23) on the seeded example landscape: 14 hosts, one decommissioned (intranet-01), 36 of 37 components on a host.
// The tests run in order on one server; what one changes it changes back.
const rows = (page: Page) => page.locator('table[role=grid] tbody tr:not([aria-hidden])');
const column = async (page: Page, index: number): Promise<string[]> =>
    (await rows(page).locator(`td:nth-child(${index})`).allTextContents()).map((s) => s.trim());
const row = (page: Page, name: string) => rows(page).filter({ has: page.getByRole('gridcell', { name, exact: true }) });

test('hosts: the operating system and its support, the components on each, filters, query bar and CSV', async ({
    page,
}) => {
    await page.goto('/#/hosts');
    await expect(rows(page)).toHaveCount(17);
    await expect(row(page, 'app-fra1-01')).toContainText('Ubuntu 24.04');
    await expect(row(page, 'app-fra1-01')).toContainText('Warehouse/wms-api');
    // the archive's Ubuntu 20.04 is out of support: the major's end of support, as on the Frameworks list
    await choose(page, 'OS support', 'Ended');
    expect(await column(page, 1)).toEqual(['arch-fra1-01', 'intranet-01']);
    await expect(queryBar(page)).toHaveValue('support:ended');

    // the model's tab: the hosts in use leave the decommissioned one out
    await page.getByRole('tab', { name: 'In use' }).click();
    expect(await column(page, 1)).toEqual(['arch-fra1-01']);
    await expect(chip(page, 'State')).toHaveCount(0);
    await page.getByRole('tab', { name: 'All' }).click();

    // the query bar: an appliance with no operating system, found by its kind
    await queryBar(page).fill('kind:appliance');
    expect(await column(page, 1)).toEqual(['nas-fra1-01']);
    await expect(row(page, 'nas-fra1-01')).toContainText('Document Archive, Warehouse, Webshop');

    // CSV holds the rows shown
    await queryBar(page).fill('kind:physical-server');
    expect(await column(page, 1)).toEqual(['db-fra1-01', 'ora-fra1-01', 'scada-ham-01']);
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download CSV' }).click();
    const file = await download;
    expect(file.suggestedFilename()).toBe('hosts.csv');
    const lines = (await readFile(await file.path(), 'utf8'))
        .replace(/^\uFEFF/, '')
        .trimEnd()
        .split('\r\n');
    expect(lines[0]).toBe(
        'Name,Kind,Operating system,OS support,End of support,Components,Runs,Systems,Environment,Patch window,Next window,Strictest RTO,Site,Segment,Switch,Owner team,State,Note',
    );
    expect(lines.slice(1).map((l) => l.split(',')[0])).toEqual(['db-fra1-01', 'ora-fra1-01', 'scada-ham-01']);
});

test("a host's page lists the components that run on it", async ({ page }) => {
    await page.goto('/#/hosts');
    await page.getByRole('link', { name: 'db-fra1-01', exact: true }).click();
    await expect(page).toHaveURL(/#\/hosts\/[0-9a-f-]{36}$/);
    await expect(page.getByRole('heading', { name: 'db-fra1-01', level: 1 })).toBeVisible();
    await expect(page.getByText('Operating system', { exact: true })).toBeVisible();
    const components = page.locator('table[role=grid]').last();
    for (const name of ['dwh', 'shop-db', 'wms-db'])
        await expect(components.getByRole('link', { name, exact: true })).toBeVisible();
});

test('components: the host each runs on, as a column and a filter', async ({ page }) => {
    await page.goto('/#/components');
    await choose(page, 'Host', 'db-fra1-01');
    expect(new Set(await column(page, 2))).toEqual(new Set(['dwh', 'shop-db', 'wms-db']));
    // the component on no host: the external payment service
    await choose(page, 'Host', '(none)');
    expect(await column(page, 2)).toEqual(['payflow']);
    await choose(page, 'Host', 'All');
    await row(page, 'erp-db').getByRole('link', { name: 'ora-fra1-01' }).click();
    await expect(page.getByRole('heading', { name: 'ora-fra1-01', level: 1 })).toBeVisible();
});

test("a component's host is chosen among the active hosts, and cleared", async ({ page }) => {
    await page.goto('/#/components');
    await page.getByRole('link', { name: 'payflow', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'payflow', level: 1 })).toBeVisible();
    await page.getByRole('button', { name: 'Actions' }).click();
    await page.getByRole('menuitem', { name: 'Assign component host' }).click();
    const form = page.getByRole('dialog', { name: 'Assign component host' });
    const host = form.getByLabel('Host');
    // each host with its kind and operating system; the decommissioned intranet-01 is not offered
    await expect(host.getByRole('option', { name: 'app-fra1-01 · Virtual machine · Ubuntu 24.04' })).toHaveCount(1);
    await expect(host.getByRole('option', { name: /^intranet-01/ })).toHaveCount(0);
    await host.selectOption({ label: 'nas-fra1-01 · Appliance' });
    await form.getByRole('button', { name: 'Assign component host' }).click();
    await expect(form).toBeHidden();
    await expect(page.getByRole('link', { name: 'nas-fra1-01', exact: true })).toBeVisible();

    await page.goto('/#/components');
    await choose(page, 'Host', 'nas-fra1-01');
    await expect(row(page, 'payflow')).toHaveCount(1);

    // cleared: the component runs on no host again
    await row(page, 'payflow').getByRole('link', { name: 'payflow', exact: true }).click();
    await page.getByRole('button', { name: 'Actions' }).click();
    await page.getByRole('menuitem', { name: 'Clear component host' }).click();
    const clear = page.getByRole('dialog', { name: 'Clear component host' });
    await clear.getByRole('button', { name: 'Clear component host' }).click();
    await expect(clear).toBeHidden();
    await page.goto('/#/components');
    await choose(page, 'Host', '(none)');
    expect(await column(page, 2)).toEqual(['payflow']);
});

test('a host is not decommissioned while an active component runs on it (D-23)', async ({ page }) => {
    await page.goto('/#/hosts');
    await page.getByRole('link', { name: 'app-fra1-01', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'app-fra1-01', level: 1 })).toBeVisible();
    await page.getByRole('button', { name: 'Actions' }).click();
    await page.getByRole('menuitem', { name: 'Decommission host' }).click();
    const form = page.getByRole('dialog', { name: 'Decommission host' });
    await form.getByRole('button', { name: 'Decommission host' }).click();
    await expect(form).toContainText(
        'Active components still run on the host; move them to another host or clear their host first.',
    );
    await page.goto('/#/hosts');
    await expect(row(page, 'app-fra1-01')).toContainText('Active');
});
