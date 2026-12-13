// Accessibility: axe-core (WCAG 2.1 A and AA) on the main pages of the catalogue with Atlas's theme (ADR-005 §2), on the
// seeded example landscape. The theme's colours were chosen for 4.5:1 text and 3:1 borders; this keeps them so.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

async function audit(page: Page, name: string): Promise<void> {
    const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    const summary = result.violations.map(
        (v) =>
            `${v.id} (${v.impact ?? '?'}): ${v.help} — ${v.nodes.length}× e.g. ${v.nodes[0]?.target.join(' ') ?? ''}`,
    );
    expect(summary, `${name}: axe violations`).toEqual([]);
}

test('the landscape map, a box selected', async ({ page }) => {
    await page.goto('/#/map');
    await page
        .getByRole('button', { name: /^Webshop Live/ })
        .locator('text.title')
        .click();
    await expect(page.getByRole('group', { name: 'Selected box' })).toBeVisible();
    await audit(page, 'map');
});

test('a list with its filters', async ({ page }) => {
    await page.goto('/#/components');
    await expect(page.locator('tbody tr').first()).toBeVisible();
    await audit(page, 'components');
});

test("a system's page", async ({ page }) => {
    await page.goto('/#/systems');
    await page.getByRole('link', { name: 'Webshop', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Webshop', level: 1 })).toBeVisible();
    await expect(page.getByRole('list', { name: 'History' })).toBeVisible();
    await audit(page, 'system');
});

test('a generated detail and a command form', async ({ page }) => {
    await page.goto('/#/components');
    await page.getByRole('link', { name: 'shop-db', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'shop-db', level: 1 })).toBeVisible();
    await audit(page, 'component');
    await page.getByRole('button', { name: 'Actions' }).click();
    await page.getByRole('menuitem', { name: 'Assess component' }).click();
    await expect(page.getByRole('dialog', { name: 'Assess component' })).toBeVisible();
    await audit(page, 'form');
});

test('the hosts list and the choice of a host', async ({ page }) => {
    await page.goto('/#/hosts');
    await expect(page.locator('tbody tr').first()).toBeVisible();
    await audit(page, 'hosts');
    await page.goto('/#/components');
    await page.getByRole('link', { name: 'payflow', exact: true }).click();
    await page.getByRole('button', { name: 'Actions' }).click();
    await page.getByRole('menuitem', { name: 'Assign component host' }).click();
    await expect(page.getByRole('dialog', { name: 'Assign component host' })).toBeVisible();
    await audit(page, 'assign host');
});

test('the network lists and the choice of two sites', async ({ page }) => {
    await page.goto('/#/sites');
    await expect(page.locator('tbody tr').first()).toBeVisible();
    await audit(page, 'sites');
    await page.goto('/#/site-connections');
    await expect(page.locator('tbody tr').first()).toBeVisible();
    await audit(page, 'site connections');
    await page.getByRole('button', { name: 'Add site connection' }).click();
    await expect(page.getByRole('dialog', { name: 'Add site connection' })).toBeVisible();
    await audit(page, 'add site connection');
});

test('the segments list and the network view', async ({ page }) => {
    await page.goto('/#/segments');
    await expect(page.locator('tbody tr').first()).toBeVisible();
    await audit(page, 'segments');
    await page.goto('/?view=network#/map');
    await expect(page.locator('g.component').first()).toBeVisible();
    await audit(page, 'network view');
});

test('the remote access list', async ({ page }) => {
    await page.goto('/#/client-networks');
    await expect(page.locator('tbody tr').first()).toBeVisible();
    await audit(page, 'remote access');
});

test('the wireless list (D-41)', async ({ page }) => {
    await page.goto('/#/wireless');
    await expect(page.locator('tbody tr').first()).toBeVisible();
    await audit(page, 'wireless');
});

test('the exposed interfaces', async ({ page }) => {
    await page.goto('/#/exposed');
    await expect(page.locator('tbody tr').first()).toBeVisible();
    await audit(page, 'exposed');
});

test('the required openings', async ({ page }) => {
    await page.goto('/#/openings');
    await expect(page.locator('tbody tr').first()).toBeVisible();
    await audit(page, 'openings');
});

test('the patch windows, what goes down and the upcoming windows', async ({ page }) => {
    for (const [path, name] of [
        ['/#/patch-windows', 'patch windows'],
        ['/#/patch-impact', 'what goes down'],
        ['/#/patch-calendar', 'upcoming windows'],
    ] as const) {
        await page.goto(path);
        await expect(page.locator('tbody tr').first()).toBeVisible();
        await audit(page, name);
    }
});

test("the identity providers list and a provider's page", async ({ page }) => {
    await page.goto('/#/identity-providers');
    await expect(page.locator('tbody tr').first()).toBeVisible();
    await audit(page, 'identity providers');
    await page.getByRole('link', { name: 'AD corp', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'AD corp', level: 1 })).toBeVisible();
    await audit(page, 'identity provider');
});

test('the sign-ins list', async ({ page }) => {
    await page.goto('/#/sign-ins');
    await expect(page.locator('tbody tr').first()).toBeVisible();
    await audit(page, 'sign-ins');
});

test("the regimes list, a regime's page and a system's data (D-35, D-36)", async ({ page }) => {
    await page.goto('/#/regimes');
    await expect(page.locator('tbody tr').first()).toBeVisible();
    await audit(page, 'regimes');
    await page.getByRole('link', { name: 'GDPR', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'GDPR', level: 1 })).toBeVisible();
    await audit(page, 'regime');
    await page.goto('/#/systems');
    await page.getByRole('link', { name: 'HR', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'HR', level: 1 })).toBeVisible();
    await audit(page, 'system with its data');
});

test('the retention page and the retentions list (D-37)', async ({ page }) => {
    await page.goto('/#/retention');
    await expect(page.locator('tbody tr').first()).toBeVisible();
    await audit(page, 'retention');
    await page.goto('/#/regimes/retentions');
    await expect(page.locator('tbody tr').first()).toBeVisible();
    await audit(page, 'retentions');
});

test('a report and the reports page', async ({ page }) => {
    await page.goto('/#/reports/protection');
    await expect(page.locator('table').first()).toBeVisible();
    await audit(page, 'report-protection');
    await page.goto('/#/reports');
    await expect(page.getByRole('link', { name: 'Continuity' })).toBeVisible();
    await audit(page, 'reports');
});

test('the activity feed with its filters', async ({ page }) => {
    await page.goto('/#/activity');
    await expect(page.getByRole('list', { name: 'Changes', exact: true }).locator(':scope > li').first()).toBeVisible();
    await audit(page, 'activity');
});

test('the roadmap with its timeline', async ({ page }) => {
    await page.goto('/#/roadmap');
    await expect(page.getByRole('region', { name: 'The roadmap by quarter' })).toBeVisible();
    await expect(page.locator('tbody tr').first()).toBeVisible();
    await audit(page, 'roadmap');
});

test('what is affected', async ({ page }) => {
    await page.goto('/#/hosts');
    await page.getByRole('link', { name: 'app-fra1-01', exact: true }).click();
    await page.getByRole('link', { name: 'What is affected?' }).click();
    await expect(page.locator('table.affected tbody tr').first()).toBeVisible();
    await audit(page, 'impact');
});

test("the teams list and a team's page", async ({ page }) => {
    await page.goto('/#/teams');
    await expect(page.locator('tbody tr').first()).toBeVisible();
    await audit(page, 'teams');
    await page.getByRole('link', { name: 'Payments', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Payments', level: 1 })).toBeVisible();
    await audit(page, 'team');
});

test('the network devices and HA groups', async ({ page }) => {
    await page.goto('/#/network-devices');
    await expect(page.locator('tbody tr').first()).toBeVisible();
    await audit(page, 'network devices');
    await page.goto('/#/network-devices/ha-groups');
    await expect(page.locator('tbody tr').first()).toBeVisible();
    await audit(page, 'HA groups');
});

test('a review campaign, review due and the start form', async ({ page }) => {
    await page.goto('/#/reviews');
    await page.getByRole('link', { name: 'Yearly review 2027', exact: true }).click();
    await expect(page.getByRole('table', { name: 'Progress per team' })).toBeVisible();
    await audit(page, 'campaign');
    await page.goto('/#/review-due');
    await expect(page.locator('tbody tr').first()).toBeVisible();
    await audit(page, 'review due');
    await page.goto('/#/reviews');
    await page.getByRole('button', { name: 'Start review campaign' }).click();
    await expect(page.getByRole('dialog', { name: 'Start review campaign' })).toBeVisible();
    await audit(page, 'start a campaign');
});

test("an owner team's contact card", async ({ page }) => {
    await page.goto('/#/systems');
    await page.getByRole('button', { name: 'How to reach Payments' }).first().click();
    await expect(page.getByRole('dialog', { name: 'Payments' })).toBeVisible();
    await audit(page, 'contact card');
});

test('my landscape', async ({ page }) => {
    await page.goto('/');
    await page.getByLabel('Show the landscape of').selectOption({ label: 'Anna Berg' });
    await expect(page.getByRole('heading', { name: 'My landscape: Anna Berg', level: 1 })).toBeVisible();
    await audit(page, 'my landscape');
});

test('the Due inbox (D-51)', async ({ page }) => {
    await page.goto('/#/due');
    await expect(page.locator('tbody tr').first()).toBeVisible();
    await audit(page, 'due');
});

test('open questions: the overview, the list and a fix in the row (D-52)', async ({ page }) => {
    await page.goto('/#/questions');
    await expect(page.getByRole('heading', { name: 'Open questions', level: 1 })).toBeVisible();
    await audit(page, 'open questions');
    await page.goto('/#/questions/list');
    await expect(page.locator('tbody tr').first()).toBeVisible();
    await audit(page, 'open questions list');
    await page.getByRole('button', { name: 'Assign component host: Webshop/payflow' }).click();
    await expect(page.getByRole('dialog', { name: 'Assign component host' })).toBeVisible();
    await audit(page, 'fix in the row');
});

test('edit in place and bulk edit (D-53)', async ({ page }) => {
    await page.goto('/#/systems');
    await expect(page.locator('tbody tr').first()).toBeVisible();
    await page.getByRole('button', { name: 'Select rows' }).click();
    await page.locator('tbody tr').getByRole('checkbox', { name: 'Select CRM Test' }).check();
    await expect(page.getByRole('region', { name: 'Change the selected rows' })).toBeVisible();
    await audit(page, 'bulk edit');
    await page.getByRole('button', { name: 'Done selecting' }).click();
    await page.getByRole('button', { name: 'Change environment: CRM Test' }).click();
    await expect(page.getByRole('dialog', { name: 'Change environment' })).toBeVisible();
    await audit(page, 'edit in the row');
});

test('importing a spreadsheet, with its preview (D-70)', async ({ page }) => {
    await page.goto('/#/import');
    await page.getByLabel('CSV or Excel file').setInputFiles({
        name: 'systems.csv',
        mimeType: 'text/csv',
        buffer: Buffer.from('name,team,environment\nERP,Platform,\nBilling,Nobody,prod\n'),
    });
    await expect(page.locator('tbody tr').first()).toBeVisible();
    await audit(page, 'import');
});
