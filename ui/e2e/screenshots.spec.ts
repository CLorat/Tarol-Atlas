// Screenshots for the documentation (docs/screenshots/). Runs only when asked: `SCREENSHOTS=1 pnpm e2e screenshots`.
import { join } from 'node:path';
import { expect, test } from '@playwright/test';

const out = join(import.meta.dirname, '..', '..', 'docs', 'screenshots');

test.skip(!process.env['SCREENSHOTS'], 'set SCREENSHOTS=1 to write the documentation screenshots');
test.use({ deviceScaleFactor: 2 });

test('overview', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('region', { name: 'To do' })).toBeVisible();
    await page.screenshot({ path: join(out, 'overview.png') });
});

// D-31: the whole to-do list, the server's to-dos among the app's own
test('overview to-dos', async ({ page }) => {
    await page.goto('/');
    const todo = page.getByRole('region', { name: 'To do' });
    await expect(todo).toContainText('Record the requirements of');
    await todo.screenshot({ path: join(out, 'overview-todo.png') });
});

test('landscape', async ({ page }) => {
    await page.goto('/#/landscape');
    await expect(page.getByRole('region', { name: 'Value creation, by business domain' })).toBeVisible();
    await page.screenshot({ path: join(out, 'landscape.png'), fullPage: true });
});

test('protection needs', async ({ page }) => {
    await page.goto('/#/protection-needs');
    await expect(page.getByRole('heading', { name: 'Technical systems', level: 2 })).toBeVisible();
    await page.screenshot({ path: join(out, 'protection-needs.png'), fullPage: true });
});

// D-70: a virtualization cluster with its virtual machines and its members, and a member naming its cluster
test('virtualization cluster', async ({ page }) => {
    await page.goto('/#/hosts');
    await page.getByRole('link', { name: 'ham-vsan-01', exact: true }).first().click();
    await expect(page.getByRole('region', { name: /^Members/ })).toContainText('ham-esx-02');
    await page.screenshot({ path: join(out, 'cluster.png'), fullPage: true });
    await page.goto('/#/hosts');
    await page.getByRole('link', { name: 'ham-esx-01', exact: true }).first().click();
    await expect(page.getByRole('heading', { name: 'ham-esx-01', level: 1 })).toBeVisible();
    await page.screenshot({ path: join(out, 'cluster-member.png'), fullPage: true });
});

test('system type with its requirements', async ({ page }) => {
    await page.goto('/#/system-types');
    await page.getByRole('link', { name: 'Refrigeration', exact: true }).click();
    await expect(page.getByRole('region', { name: 'Requirements for every system of this type' })).toContainText(
        'Leak checks',
    );
    await page.screenshot({ path: join(out, 'system-type.png'), fullPage: true });
});

test('a mobile space: the trailer fleet with the systems in it (D-42)', async ({ page }) => {
    await page.goto('/#/spaces');
    await page.locator('td').first().getByRole('link').first().waitFor();
    await page.getByRole('link', { name: 'S.KO reefer trailers', exact: true }).first().click();
    await expect(page.getByRole('region', { name: 'Contains systems' })).toContainText('Trailer telematics unit');
    await page.screenshot({ path: join(out, 'mobile-space.png'), fullPage: true });
});

// D-43: a vendor with its contracts and what it supplies, and a contract with what it covers
test('vendor', async ({ page }) => {
    await page.goto('/#/vendors');
    await page.getByRole('link', { name: 'Schmitz Cargobull', exact: true }).first().click();
    await expect(page.getByRole('region', { name: 'Contracts' })).toContainText('Reefer trailer full-service lease');
    await page.screenshot({ path: join(out, 'vendor.png'), fullPage: true });
});

test('contracts', async ({ page }) => {
    await page.goto('/#/contracts');
    await expect(page.getByRole('link', { name: 'Fleet telematics service', exact: true })).toBeVisible();
    await page.screenshot({ path: join(out, 'contracts.png') });
});

test('due', async ({ page }) => {
    await page.goto('/#/due');
    await expect(page.getByRole('list', { name: 'Due' })).toBeVisible();
    await page.screenshot({ path: join(out, 'due.png') });
});

test('scope statement', async ({ page }) => {
    await page.goto('/#/scope-statements');
    await page.getByRole('link', { name: 'Nordwind Logistik', exact: true }).click();
    await expect(page.getByRole('region', { name: 'Left out' })).toBeVisible();
    await page.screenshot({ path: join(out, 'scope-statement.png'), fullPage: true });
});

test('regime', async ({ page }) => {
    await page.goto('/#/regimes');
    await page.getByRole('link', { name: 'ISO/IEC 27001:2022', exact: true }).click();
    await expect(page.getByRole('region', { name: 'Clauses and controls' })).toBeVisible();
    await page.screenshot({ path: join(out, 'regime.png'), fullPage: true });
});

for (const [path, name] of [
    ['#/business-areas', 'business-areas'],
    ['#/business-domains', 'business-domains'],
    ['#/processes', 'processes'],
    ['#/interested-parties', 'interested-parties'],
    ['#/requirements', 'requirements'],
    ['#/spaces', 'spaces'],
    ['#/needs', 'needs'],
    ['#/space-type-needs', 'space-type-needs'],
    ['#/technical-systems', 'technical-systems'],
    ['#/system-needs', 'system-needs'],
    ['#/devices', 'devices'],
    ['#/applications', 'applications'],
    ['#/data-stores', 'data-stores'],
    ['#/hosts', 'hosts'],
    ['#/equipment', 'equipment'],
    ['#/interfaces', 'interfaces'],
    ['#/data-categories', 'data-categories'],
    ['#/operating-systems', 'operating-systems'],
    ['#/system-types', 'system-types'],
    ['#/site-categories', 'site-categories'],
    ['#/space-types', 'space-types'],
    ['#/regimes', 'regimes'],
    ['#/clauses', 'clauses'],
    ['#/scopes', 'scopes'],
    ['#/policies', 'policies'],
    ['#/roles', 'roles'],
    ['#/objectives', 'objectives'],
    ['#/management-reviews', 'management-reviews'],
    ['#/communication', 'communication'],
    ['#/sites', 'sites'],
    ['#/teams', 'teams'],
] as const) {
    test(`list ${name}`, async ({ page }) => {
        await page.goto(`/${path}`);
        await expect(page.locator('tbody tr').first()).toBeVisible();
        await page.screenshot({ path: join(out, `${name}.png`) });
    });
}

test('organisation', async ({ page }) => {
    await page.goto('/#/organisation');
    await expect(page.getByRole('heading', { name: 'Nordwind Logistik', level: 1 })).toBeVisible();
    await page.screenshot({ path: join(out, 'organisation.png') });
});

// D-103: the process landscape as a graph, Dispatch picked, and Dispatch in focus
test('process diagram', async ({ page }) => {
    await page.goto('/#/diagrams/processes');
    await expect(page.locator('[data-node]').first()).toBeVisible();
    await page.screenshot({ path: join(out, 'diagram-processes.png') });
    await page.locator('[data-node]').filter({ hasText: 'Dispatch' }).first().click();
    await expect(page.getByRole('region', { name: 'Details' })).toBeVisible();
    await page.screenshot({ path: join(out, 'diagram-processes-picked.png') });
    await page.getByRole('region', { name: 'Details' }).getByRole('link', { name: 'Show it in focus' }).click();
    await expect(page.getByRole('heading', { name: 'Process Dispatch', level: 1 })).toBeVisible();
    await page.screenshot({ path: join(out, 'diagram-process-focus.png') });
});

// D-103, V2: the network topology of HAM, and with ham-esx-01 picked
test('network diagram', async ({ page }) => {
    await page.goto('/#/diagrams/network');
    await expect(page.locator('[data-node]').first()).toBeVisible();
    await page.screenshot({ path: join(out, 'diagram-network.png') });
    await page.locator('[data-node]').filter({ hasText: 'ham-esx-01' }).first().click();
    await expect(page.getByRole('region', { name: 'Details' })).toBeVisible();
    await page.screenshot({ path: join(out, 'diagram-network-picked.png') });
});

// D-103, GV3: the applications view with Driver app backend picked, and the lanes by data category
test('data flow diagrams', async ({ page }) => {
    await page.goto('/#/diagrams/data');
    await expect(page.locator('[data-node]').first()).toBeVisible();
    await page.locator('[data-node]').filter({ hasText: 'Driver app backend' }).first().click();
    await expect(page.getByRole('region', { name: 'Details' })).toBeVisible();
    await page.screenshot({ path: join(out, 'diagram-data.png') });
    await page.goto('/#/diagrams/data/categories');
    await expect(page.locator('[data-node]').first()).toBeVisible();
    await page.screenshot({ path: join(out, 'diagram-data-categories.png') });
});

// D-103, GV4: infrastructure dependency with TMS picked (the owner's example)
test('infrastructure diagram', async ({ page }) => {
    await page.goto('/#/diagrams/infrastructure');
    await expect(page.locator('[data-node]').first()).toBeVisible();
    await page.getByRole('button', { name: 'Fit' }).click();
    await page
        .locator('[data-node]')
        .filter({ has: page.locator('.title', { hasText: /^TMS$/ }) })
        .click();
    await expect(page.getByRole('region', { name: 'Details' })).toBeVisible();
    await page.screenshot({ path: join(out, 'diagram-infrastructure.png') });
});

// D-112: the zone matrix, and the cell OT → Management opened with its flow without a rule picked
test('network plan diagram', async ({ page }) => {
    await page.goto('/#/diagrams/network-plan');
    await expect(page.getByRole('table', { name: 'Zone to zone' })).toBeVisible();
    await page.screenshot({ path: join(out, 'diagram-network-plan.png') });
    await page.locator('[data-cell="OT>Management"]').click();
    await expect(page.locator('[data-node]').first()).toBeVisible();
    await page.locator('button.label', { hasText: 'no rule' }).first().dispatchEvent('click');
    await expect(page.getByRole('region', { name: 'Details' })).toBeVisible();
    await page.getByRole('heading', { name: 'OT → Management' }).evaluate((h) => {
        h.scrollIntoView({ block: 'start' });
    });
    await page.screenshot({ path: join(out, 'diagram-network-plan-cell.png') });
});

// D-115: the infrastructure's lines coloured by what they belong to, power dotted, the settings open
test('line settings', async ({ page }) => {
    await page.goto('/#/diagrams/infrastructure');
    await expect(page.locator('[data-node]').first()).toBeVisible();
    await page.getByText('Lines', { exact: true }).click();
    await page.getByRole('radio', { name: 'What they belong to' }).check();
    await page.getByRole('combobox', { name: /^Power/ }).selectOption('dotted');
    await page.screenshot({ path: join(out, 'diagram-lines.png') });
});

// D-117: the infrastructure drawn with rounded bends and as curves, beside the metro style
for (const [shape, file] of [
    ['Rounded bends', 'diagram-shape-round.png'],
    ['Curves', 'diagram-shape-curves.png'],
] as const)
    test(`line shape: ${shape}`, async ({ page }) => {
        await page.goto('/#/diagrams/infrastructure');
        await expect(page.locator('[data-node]').first()).toBeVisible();
        await page.getByText('Lines', { exact: true }).click();
        await page.getByRole('radio', { name: shape }).check();
        await page.getByText('Lines', { exact: true }).click();
        await page.screenshot({ path: join(out, file) });
    });
