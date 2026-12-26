// Accessibility: axe-core (WCAG 2.1 A and AA) on the main pages with Atlas's theme, on the seeded organisation. The theme's
// colours were chosen for 4.5:1 text and 3:1 borders; this keeps them so (taken over from legacy/v1).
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

test('the overview', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Nordwind Logistik', level: 1 })).toBeVisible();
    await expect(page.getByRole('region', { name: 'To do' })).toBeVisible();
    await audit(page, 'overview');
});

test('a list, a detail and a command form', async ({ page }) => {
    await page.goto('/#/sites');
    await expect(page.locator('tbody tr').first()).toBeVisible();
    await audit(page, 'sites');
    await page.getByRole('link', { name: 'HAM', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'HAM', level: 1 })).toBeVisible();
    await audit(page, 'site');
    await page.getByRole('button', { name: 'Actions' }).click();
    await page.getByRole('menuitem', { name: 'Change owner' }).click();
    await expect(page.getByRole('dialog', { name: 'Change owner' })).toBeVisible();
    await audit(page, 'form');
});

test('the organisation page', async ({ page }) => {
    await page.goto('/#/organisation');
    await expect(page.getByRole('heading', { name: 'Nordwind Logistik', level: 1 })).toBeVisible();
    await audit(page, 'organisation');
});

test('the process landscape', async ({ page }) => {
    await page.goto('/#/landscape');
    await expect(page.getByRole('region', { name: 'Value creation, by business domain' })).toBeVisible();
    await audit(page, 'landscape');
});

test('a requirement', async ({ page }) => {
    await page.goto('/#/requirements');
    await expect(page.locator('tbody tr').first()).toBeVisible();
    await audit(page, 'requirements');
    await page.getByRole('link', { name: 'Keep driving and rest time records for one year', exact: true }).click();
    await expect(
        page.getByRole('heading', { name: 'Keep driving and rest time records for one year', level: 1 }),
    ).toBeVisible();
    await audit(page, 'requirement');
});

test('a scope statement', async ({ page }) => {
    await page.goto('/#/scope-statements');
    await page.getByRole('link', { name: 'Nordwind Logistik', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Scope statement: Nordwind Logistik', level: 1 })).toBeVisible();
    await audit(page, 'scope statement');
});

test('the due list and a policy', async ({ page }) => {
    await page.goto('/#/due');
    await expect(page.getByRole('list', { name: 'Due' })).toBeVisible();
    await audit(page, 'due');
    await page.goto('/#/policies');
    await expect(page.locator('tbody tr').first()).toBeVisible();
    await audit(page, 'policies');
});

test('the statement of applicability', async ({ page }) => {
    await page.goto('/#/soa');
    await expect(page.getByRole('heading', { name: 'Statement of applicability', level: 1 })).toBeVisible();
    await expect(page.getByRole('table', { name: 'Statement of applicability' })).toBeVisible();
    await audit(page, 'statement of applicability');
});

test('the record of processing', async ({ page }) => {
    await page.goto('/#/processing-record');
    await expect(page.getByRole('heading', { name: 'Record of processing', level: 1 })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Dispatch' })).toBeVisible();
    await audit(page, 'record of processing');
});

// D-103: the process landscape as a graph, with a process picked (its details open), and one process in focus
test('the process diagram', async ({ page }) => {
    await page.goto('/#/diagrams/processes');
    await expect(page.getByRole('application', { name: 'Process landscape diagram' })).toBeVisible();
    await audit(page, 'process diagram');
    await page.locator('[data-node]').filter({ hasText: 'Dispatch' }).first().click();
    await expect(page.getByRole('region', { name: 'Details' })).toBeVisible();
    await audit(page, 'process diagram, picked');
    await page.getByRole('region', { name: 'Details' }).getByRole('link', { name: 'Show it in focus' }).click();
    await expect(page.getByRole('heading', { name: 'Process Dispatch', level: 1 })).toBeVisible();
    await audit(page, 'process in focus');
    await page.getByRole('button', { name: 'As list' }).click();
    await audit(page, 'process in focus as a list');
});

// D-103, V2: the network topology, plain and with a server picked
test('the network diagram', async ({ page }) => {
    await page.goto('/#/diagrams/network');
    await expect(page.getByRole('application', { name: 'Network topology diagram' })).toBeVisible();
    await audit(page, 'network diagram');
    await page.locator('[data-node]').filter({ hasText: 'ham-esx-01' }).first().click();
    await expect(page.getByRole('region', { name: 'Details' })).toBeVisible();
    await audit(page, 'network diagram, picked');
});

// D-103, GV3: application and data flow, both tabs
test('the data flow diagrams', async ({ page }) => {
    await page.goto('/#/diagrams/data');
    await expect(page.getByRole('application', { name: 'Application and data flow diagram' })).toBeVisible();
    await audit(page, 'data flow diagram');
    await page.goto('/#/diagrams/data/categories');
    await expect(page.getByRole('application', { name: 'Data flow by category diagram' })).toBeVisible();
    await audit(page, 'data flow by category');
});

// D-103, GV4: infrastructure dependency, with TMS picked
test('the infrastructure diagram', async ({ page }) => {
    await page.goto('/#/diagrams/infrastructure');
    await expect(page.getByRole('application', { name: 'Infrastructure dependency diagram' })).toBeVisible();
    await audit(page, 'infrastructure diagram');
    await page
        .locator('[data-node]')
        .filter({ has: page.locator('.title', { hasText: /^TMS$/ }) })
        .click();
    await audit(page, 'infrastructure diagram, picked');
    // D-115: the line settings open, coloured by what the lines belong to
    await page.getByText('Lines', { exact: true }).click();
    await page.getByRole('radio', { name: 'What they belong to' }).check();
    await audit(page, 'infrastructure diagram, line settings');
});

// D-112: the zone matrix, and a cell opened with the flow without a rule picked
test('the network plan diagram', async ({ page }) => {
    await page.goto('/#/diagrams/network-plan');
    await expect(page.getByRole('table', { name: 'Zone to zone' })).toBeVisible();
    await audit(page, 'zone matrix');
    await page.locator('[data-cell="OT>Management"]').click();
    await expect(page.getByRole('application', { name: 'Flows from OT to Management' })).toBeVisible();
    await page.locator('button.label', { hasText: 'no rule' }).first().dispatchEvent('click');
    await expect(page.getByRole('region', { name: 'Details' })).toBeVisible();
    await audit(page, 'zone matrix, a cell opened and picked');
});

test('a page with tabs, here and in its own window', async ({ page }) => {
    await page.goto('/#/protection-needs?part=hosts');
    await expect(page.getByRole('tabpanel', { name: /^Hosts/ })).toContainText('ham-esx-01');
    await audit(page, 'protection needs');
    const opens = page.waitForEvent('popup');
    await page.getByRole('button', { name: 'Open this page in its own window' }).click();
    const own = await opens;
    await expect(own.getByRole('tabpanel', { name: /^Hosts/ })).toContainText('ham-esx-01');
    await audit(own, 'protection needs in a window');
    await audit(page, 'the place of a page in a window');
});
