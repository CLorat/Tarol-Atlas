import { expect, test, type Page } from '@playwright/test';

// Typed links and notes (D-47) on the seeded example landscape: the Webshop has five links (runbook, dashboard, tickets,
// repository, wiki), the ERP two; erp-db has a runbook. Notes are pinned to the ERP, CRM/crm-db and arch-fra1-01. The tests
// run in order on one server; what one changes it changes back.
const rows = (page: Page) => page.locator('table[role=grid] tbody tr:not([aria-hidden])');
const row = (page: Page, name: string) => rows(page).filter({ has: page.getByRole('gridcell', { name, exact: true }) });

test("a system's links are buttons at the top of its page, the runbook first", async ({ page }) => {
    await page.goto('/#/systems');
    await page.getByRole('link', { name: 'Webshop', exact: true }).click();
    const links = page.getByRole('list', { name: 'Links' }).first().getByRole('link');
    await expect(links).toHaveText([
        'Runbook Runbook',
        'Monitoring dashboard Grafana: shop',
        'Ticket queue Jira SHOP',
        'Repository git: webshop',
        'Documentation Wiki',
    ]);
    await expect(links.first()).toHaveAttribute('href', 'https://wiki.example.org/webshop/runbook');
    await expect(links.first()).toHaveAttribute('target', '_blank');
});

test("a component's links beside its page; the impact page offers each system's", async ({ page }) => {
    await page.goto('/#/components');
    await page.getByRole('link', { name: 'erp-db', exact: true }).click();
    await expect(page.getByRole('list', { name: 'Links' }).getByRole('link')).toHaveText(['Runbook Restore erp-db']);
    await page.getByRole('link', { name: 'What is affected?' }).click();
    await expect(
        page
            .locator('table.affected tbody tr')
            .filter({ hasText: 'ERP' })
            .getByRole('link', { name: /Runbook/ }),
    ).toHaveAttribute('href', 'https://wiki.example.org/erp/runbook');
});

test('a note is pinned to an item, shown in its list and on the map, and unpinned', async ({ page }) => {
    // the seed's notes: a pin in the lists
    await page.goto('/#/systems');
    await expect(row(page, 'ERP').getByRole('img', { name: /^Note: Migration to the new ERP release/ })).toBeVisible();
    await expect(row(page, 'CRM').getByRole('img')).toHaveCount(0);
    await page.goto('/#/hosts');
    await expect(row(page, 'arch-fra1-01').getByRole('img', { name: /^Note: Ubuntu 20.04/ })).toBeVisible();

    // pin one to a host, see it on its page and in the list, and unpin it
    await page.getByRole('link', { name: 'web-fra1-01', exact: true }).click();
    await page.getByLabel('A new note').fill('Load balancer change on Friday');
    await page.getByRole('button', { name: 'Pin note' }).click();
    const notes = page.getByRole('region', { name: 'Notes' });
    await expect(notes).toContainText('Load balancer change on Friday');
    await expect(notes).toContainText(/dev|editor|\d{4}-\d{2}-\d{2}/);
    await page.goto('/#/hosts');
    await expect(
        row(page, 'web-fra1-01').getByRole('img', { name: 'Note: Load balancer change on Friday' }),
    ).toBeVisible();
    await page.getByRole('link', { name: 'web-fra1-01', exact: true }).click();
    await page.getByRole('button', { name: 'Unpin the note "Load balancer change on Friday"' }).click();
    await expect(page.getByRole('region', { name: 'Notes' })).toContainText('No note pinned.');

    // on the map: the ERP's container says so
    await page.goto('/#/map');
    await expect(page.locator('g.system', { hasText: 'ERP' }).first()).toContainText('📌 note');
});
