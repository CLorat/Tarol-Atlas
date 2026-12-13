// Screenshots for the documentation (catalogue/docs/screenshots/). Runs only when asked:
// `SCREENSHOTS=1 pnpm e2e screenshots`.
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';

const out = join(import.meta.dirname, '..', '..', 'docs', 'screenshots');

test.skip(!process.env['SCREENSHOTS'], 'set SCREENSHOTS=1 to write the documentation screenshots');
test.use({ deviceScaleFactor: 2 });

async function list(page: Page, path: string, name: string): Promise<void> {
    await page.goto(path);
    await expect(page.locator('tbody tr').first()).toBeVisible();
    await page.screenshot({ path: join(out, `${name}.png`) });
}

for (const [path, name] of [
    ['#/systems', 'systems'],
    ['#/subsystems', 'subsystems'],
    ['#/components', 'components'],
    ['#/frameworks', 'majors'],
    ['#/stores', 'stores'],
    ['#/components/links', 'links'],
    ['#/accounts', 'accounts'],
    ['#/certificates', 'certificates'],
    ['#/vendors', 'vendors'],
    ['#/hosts', 'hosts'],
    ['#/devices', 'devices'],
    ['#/sites', 'sites'],
    ['#/site-connections', 'site-connections'],
    ['#/segments', 'segments'],
    ['#/client-networks', 'remote-access'],
    ['#/wireless', 'wireless'],
    ['#/identity-providers', 'identity-providers'],
    ['#/teams', 'teams'],
    ['#/people', 'people'],
    ['#/sign-ins', 'sign-ins'],
    ['#/exposed', 'exposed'],
    ['#/network-devices', 'network-devices'],
    ['#/network-devices/ha-groups', 'ha-groups'],
    ['#/openings', 'required-openings'],
    ['#/patch-windows', 'patch-windows'],
    ['#/backups', 'backups'],
    ['#/patch-impact', 'what-goes-down'],
    ['#/patch-calendar', 'upcoming-windows'],
    ['#/regimes', 'regimes'],
    ['#/retention', 'retention'],
    ['#/due', 'due'],
    ['#/questions/list', 'open-questions-list'],
] as const) {
    test(`list ${name}`, async ({ page }) => {
        await list(page, `/${path}`, name);
    });
}

test('open questions', async ({ page }) => {
    await page.goto('/#/questions');
    await expect(page.getByRole('heading', { name: 'Open questions', level: 1 })).toBeVisible();
    await page.screenshot({ path: join(out, 'open-questions.png') });
});

test('bulk edit', async ({ page }) => {
    await page.goto('/#/components');
    await expect(page.locator('tbody tr').first()).toBeVisible();
    await page.getByRole('button', { name: 'Select rows' }).click();
    for (const i of [0, 1, 2]) await page.locator('tbody tr').getByRole('checkbox').nth(i).check();
    const bulk = page.getByRole('region', { name: 'Change the selected rows' });
    await bulk.getByLabel('Change').selectOption({ label: 'Assign component host' });
    await bulk.getByLabel('Host').selectOption({ label: 'dev-fra1-01' });
    // not applied: the screenshot leaves the landscape as it was
    await page.screenshot({ path: join(out, 'bulk-edit.png') });
});

test('network view', async ({ page }) => {
    await page.goto('/?view=network#/map');
    await expect(page.locator('g.component').first()).toBeVisible();
    await page.screenshot({ path: join(out, 'network-view.png') });
});

test('map', async ({ page }) => {
    await page.goto('/#/map');
    await expect(page.locator('g.component').first()).toBeVisible();
    await page.screenshot({ path: join(out, 'map.png') });
});

for (const [system, name] of [
    ['ERP', 'system-erp'],
    ['Document Archive', 'system-document-archive'],
    ['Webshop', 'system-webshop'],
] as const) {
    test(`detail ${system}`, async ({ page }) => {
        await page.goto('/#/map');
        await page.locator('g.system', { hasText: system }).first().locator('text.title').click();
        await page.getByRole('link', { name: 'Open its page' }).click();
        await expect(page.getByRole('heading', { name: system, level: 1 })).toBeVisible();
        // the system context is laid out in the worker
        await expect(
            page
                .getByRole('figure', { name: /^The connections of/ })
                .locator('g.component')
                .first(),
        ).toBeVisible();
        await page.screenshot({ path: join(out, `${name}.png`), fullPage: true });
    });
}

test('component and its change form', async ({ page }) => {
    await page.goto('/#/components');
    await page.getByRole('link', { name: 'shop-db', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'shop-db', level: 1 })).toBeVisible();
    // full page: the related lists (interfaces, needs, certificates) below the fields
    await expect(page.getByRole('heading', { name: 'Interfaces', level: 2 })).toBeVisible();
    await page.screenshot({ path: join(out, 'component-shop-db.png'), fullPage: true });
    await page.getByRole('button', { name: 'Actions' }).click();
    await page.getByRole('menuitem', { name: 'Assess component' }).click();
    await expect(page.getByRole('dialog', { name: 'Assess component' })).toBeVisible();
    await page.screenshot({ path: join(out, 'form-assess-component.png') });
});

test('a link added at an interface', async ({ page }) => {
    await page.goto('/#/components/links');
    await page.getByRole('button', { name: 'Add link' }).click();
    const form = page.getByRole('dialog', { name: 'Add link' });
    await form
        .getByRole('combobox', { name: 'Interface' })
        .selectOption({ label: 'ERP/erp-db:sql · Oracle Net 1521/TCP' });
    await form.screenshot({ path: join(out, 'link-add.png') });
});

test("a framework's majors with their row commands, and its users", async ({ page }) => {
    await page.goto('/#/frameworks');
    await page.getByRole('link', { name: 'PostgreSQL', exact: true }).first().click();
    await expect(page.getByRole('heading', { name: 'Used by', level: 2 })).toBeVisible();
    await expect(page.locator('.t-related tbody tr').first()).toBeVisible();
    await page.screenshot({ path: join(out, 'framework-postgresql.png'), fullPage: true });
});

test('the firewall rules: the tab of active links', async ({ page }) => {
    await page.goto('/#/components/links');
    await page.getByRole('tab', { name: 'Firewall rules' }).click();
    await expect(page.locator('tbody tr').first()).toBeVisible();
    await page.screenshot({ path: join(out, 'links-firewall.png') });
});

test('global search: the hits of one box over the landscape', async ({ page }) => {
    await page.goto('/#/map');
    const find = page.getByRole('combobox', { name: 'Find' });
    await find.fill('webshop');
    await expect(
        page
            .locator(`#${await find.getAttribute('aria-controls')}`)
            .getByRole('option')
            .first(),
    ).toBeVisible();
    await page.screenshot({ path: join(out, 'search.png') });
});

test("a list's rows on the map: the systems with very high availability", async ({ page }) => {
    await page.goto('/?list=systems&availability=VeryHigh&show=map#/map');
    await expect(page.getByRole('status').filter({ hasText: 'Highlighted' })).toBeVisible();
    await expect(page.locator('g.component').first()).toBeVisible();
    await page.screenshot({ path: join(out, 'map-from-list.png') });
});

test('what needs a component: the ERP database and everything that needs it, from its system page', async ({
    page,
}) => {
    await page.goto('/#/map');
    await page.locator('g.system', { hasText: 'ERP' }).first().locator('text.title').click();
    await page.getByRole('link', { name: 'Open its page' }).click();
    await page.getByRole('link', { name: 'What needs erp-db, on the map' }).click();
    await expect(page.getByText(/what needs it within any number of links/)).toBeVisible();
    await expect(page.locator('g.component').first()).toBeVisible();
    await page.screenshot({ path: join(out, 'map-needed-by.png') });
});

test('the menu closed to its icons', async ({ page }) => {
    await page.goto('/#/map');
    await page.getByRole('button', { name: 'Menu' }).click();
    await expect(page.getByRole('button', { name: 'Menu' })).toHaveAttribute('aria-expanded', 'false');
    await page.screenshot({ path: join(out, 'menu-closed.png') });
});

test("a host and the choice of a component's host", async ({ page }) => {
    await page.goto('/#/hosts');
    await page.getByRole('link', { name: 'app-fra1-01', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'app-fra1-01', level: 1 })).toBeVisible();
    await expect(page.getByRole('link', { name: 'wms-api', exact: true })).toBeVisible();
    await page.screenshot({ path: join(out, 'host-app-fra1-01.png'), fullPage: true });
    await page.goto('/#/components');
    await page.getByRole('link', { name: 'payflow', exact: true }).click();
    await page.getByRole('button', { name: 'Actions' }).click();
    await page.getByRole('menuitem', { name: 'Assign component host' }).click();
    const form = page.getByRole('dialog', { name: 'Assign component host' });
    await form.getByLabel('Host').selectOption({ label: 'nas-fra1-01 · Appliance' });
    await form.screenshot({ path: join(out, 'form-assign-host.png') });
});

test('reports: protection need and compliance, and a review result printed (E-13)', async ({ page }) => {
    await page.goto('/#/reports/protection');
    await expect(page.locator('table').first()).toBeVisible();
    await page.screenshot({ path: join(out, 'report-protection.png'), fullPage: true });
    await page.goto('/#/reports');
    await page.getByRole('link', { name: 'Review result: Yearly review 2027' }).click();
    await expect(page.locator('table').first()).toBeVisible();
    await page.emulateMedia({ media: 'print' });
    await page.screenshot({ path: join(out, 'report-review-print.png'), fullPage: true });
    await page.goto('/#/reports/questions');
    await expect(page.locator('table').first()).toBeVisible();
    await page.screenshot({ path: join(out, 'report-questions.png'), fullPage: true });
    await page.goto('/#/systems');
    await page.getByRole('link', { name: 'Webshop', exact: true }).first().click();
    await page.getByRole('link', { name: 'System sheet' }).click();
    await expect(page.locator('table').first()).toBeVisible();
    await page.screenshot({ path: join(out, 'report-system-sheet-print.png'), fullPage: true });
    await page.emulateMedia({ media: 'screen' });
});

test('activity: who changed what, narrowed to a system (E-14)', async ({ page }) => {
    await page.goto('/#/activity');
    await page.getByRole('combobox', { name: 'System', exact: true }).selectOption({ label: 'Webshop' });
    await expect(page.getByRole('list', { name: 'Changes', exact: true }).locator(':scope > li').first()).toBeVisible();
    await page.screenshot({ path: join(out, 'activity.png') });
});

test('the roadmap: its timeline by quarter above the list (E-7)', async ({ page }) => {
    await page.goto('/#/roadmap');
    await expect(page.getByRole('region', { name: 'The roadmap by quarter' })).toBeVisible();
    await expect(page.locator('tbody tr').first()).toBeVisible();
    await page.screenshot({ path: join(out, 'roadmap.png') });
});

test("an owner team's contact card on the systems list", async ({ page }) => {
    await page.goto('/#/systems');
    await page.getByRole('button', { name: 'How to reach Payments' }).first().click();
    await expect(page.getByRole('dialog', { name: 'Payments' })).toBeVisible();
    await page.screenshot({ path: join(out, 'contact-card.png') });
});

test("my landscape: Anna Berg's teams, what they own and the changes by others", async ({ page }) => {
    await page.goto('/');
    await page.getByLabel('Show the landscape of').selectOption({ label: 'Anna Berg' });
    await expect(page.getByRole('heading', { name: 'My landscape: Anna Berg', level: 1 })).toBeVisible();
    await page.screenshot({ path: join(out, 'my-landscape.png') });
});

test('what is affected: patching host app-fra1-01', async ({ page }) => {
    await page.goto('/#/hosts');
    await page.getByRole('link', { name: 'app-fra1-01', exact: true }).click();
    await page.getByRole('link', { name: 'What is affected?' }).click();
    await expect(page.locator('figure.context svg g').first()).toBeVisible();
    // the chain's layout settles
    await page.waitForTimeout(1500);
    await page.screenshot({ path: join(out, 'impact-app-fra1-01.png'), fullPage: true });
});

test('a review campaign, review due and the start form (E-11)', async ({ page }) => {
    await page.goto('/#/reviews');
    await page.getByRole('link', { name: 'Yearly review 2027', exact: true }).click();
    await expect(page.getByRole('table', { name: 'Progress per team' })).toBeVisible();
    await page.screenshot({ path: join(out, 'review-campaign.png') });
    await page.goto('/#/review-due');
    await expect(page.locator('tbody tr').first()).toBeVisible();
    await page.screenshot({ path: join(out, 'review-due.png') });
    await page.goto('/#/reviews');
    await page.getByRole('button', { name: 'Start review campaign' }).click();
    const form = page.getByRole('dialog', { name: 'Start review campaign' });
    await form.getByLabel('Scope environment').selectOption({ label: 'Production' });
    await form.screenshot({ path: join(out, 'form-start-review.png') });
});

test('importing a spreadsheet: systems from a German Excel export, previewed', async ({ page }) => {
    await page.goto('/#/import');
    await page.getByLabel('CSV or Excel file').setInputFiles({
        name: 'systeme.csv',
        mimeType: 'text/csv',
        buffer: Buffer.from(
            [
                'Anwendung;Verantwortlich;Vertraulichkeit;Integrität;Verfügbarkeit;Umgebung;Beschreibung',
                'ERP;Payments;;;;;',
                'CRM;Platform;Hoch;;;;',
                'Ticketing;Security;Hoch;Normal;Normal;Produktion;Service desk',
                'Billing;Nobody;Normal;Normal;Sehr hoch;prod;',
                'Intranet;Platform;Normal;Normal;Normal;QS/Test;',
            ].join('\r\n'),
        ),
    });
    await expect(page.locator('tbody tr').first()).toBeVisible();
    await page.screenshot({ path: join(out, 'import.png'), fullPage: true });
});
