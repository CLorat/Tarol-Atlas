import { expect, test, type Page } from '@playwright/test';
import { expectFigure } from './figures';

// Step 5 on the seeded fictional company: 6 policies (5 in force; the information security policy, approved 2025-11-20 for a
// year, is due; the supplier security policy is a draft, all approved by top management) and 12 roles (D-24: roles lead
// the teams, approve the policies and chair the reviews; who holds a role comes later). The other policies
// become due later, so the tests name the policy instead of counting what is due. The tests run in order on one server; the
// last one records the review.
const rows = (page: Page) => page.locator('table[role=grid] tbody tr:not([aria-hidden])');
const row = (page: Page, name: string) => rows(page).filter({ has: page.getByRole('link', { name, exact: true }) });
const day = (offset: number): string => new Date(Date.now() + offset * 86_400_000).toLocaleDateString('en-CA');

async function openPolicy(page: Page, title: string): Promise<void> {
    await page.goto('/#/policies');
    await row(page, title).getByRole('link', { name: title, exact: true }).click();
    await expect(page.getByRole('heading', { name: title, level: 1 })).toBeVisible();
}

test('the overview counts policies and roles and lists what is due and to do', async ({ page }) => {
    await page.goto('/');
    await expectFigure(page, 'Policies in force', 5);
    await expectFigure(page, 'Roles', 17); // 12 management roles and 5 operational ones (D-58)
    const todo = page.getByRole('region', { name: 'To do' });
    await expect(todo).toContainText('Review Information security policy: approved on 2025-11-20, the review is due');
    await expect(todo).toContainText('Have Supplier security policy approved (Top management)');
});

test('the due list names the policy to review and opens it', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('link', { name: 'Due', exact: true }).click();
    const list = page.getByRole('list', { name: 'Due' });
    await list.getByRole('link', { name: /Review Information security policy/ }).click();
    await expect(page.getByRole('heading', { name: 'Information security policy', level: 1 })).toBeVisible();
});

test('a role leads teams, approves policies and chairs management reviews (D-24)', async ({ page }) => {
    await page.goto('/#/roles');
    await expect(rows(page)).toHaveCount(17);
    await row(page, 'Top management').getByRole('link', { name: 'Top management', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Top management', level: 1 })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Leads the teams' })).toContainText('Management');
    await expect(page.getByRole('region', { name: 'Approves the policies' })).toContainText(
        'Information security policy',
    );
    await expect(page.getByRole('region', { name: 'Chairs the management reviews' })).toContainText(
        'Management review 2026',
    );
});

test('a requirement shows the policies and roles that answer it', async ({ page }) => {
    // D-14: policies and roles link to requirements (a standard, a law, a contract), not to a scope
    const title = 'Run a certified information security management system';
    await page.goto('/#/requirements');
    await page.getByRole('link', { name: title, exact: true }).click();
    await expect(page.getByRole('heading', { name: title, level: 1 })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Policies' })).toContainText('Information security policy');
    await expect(page.getByRole('region', { name: 'Roles' })).toContainText('Information security officer');
});

test('a policy names the business areas and sites it touches, and an area lists its policies', async ({ page }) => {
    // D-19: the site security policy touches Warehousing, Transport and Facility at every site
    await page.goto('/#/policies');
    await expect(row(page, 'Site security policy')).toContainText('Warehousing, Transport, Facility');
    await expect(row(page, 'Site security policy')).toContainText('BRE');
    await page.goto('/#/business-areas');
    await page.locator('a[href^="#/business-areas/"]', { hasText: /^Facility$/ }).click();
    await expect(page.getByRole('heading', { name: 'Facility', level: 1 })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Policies' })).toContainText('Site security policy');
});

test('a policy is not approved ahead', async ({ page }) => {
    await openPolicy(page, 'Supplier security policy');
    await page.getByRole('button', { name: 'Actions' }).click();
    await page.getByRole('menuitem', { name: 'Record the approval' }).click();
    const dialog = page.getByRole('dialog', { name: 'Record the approval' });
    await dialog.getByRole('textbox', { name: /^Version/ }).fill('1.0');
    await dialog.getByLabel(/^Approved on/).fill(day(2));
    await dialog.getByRole('button', { name: 'Record the approval' }).click();
    await expect(dialog).toContainText('A policy is approved today or earlier, not ahead.');
});

test('a recorded review ends what is due', async ({ page }) => {
    await openPolicy(page, 'Information security policy');
    await page.getByRole('button', { name: 'Actions' }).click();
    await page.getByRole('menuitem', { name: 'Record a review' }).click();
    const dialog = page.getByRole('dialog', { name: 'Record a review' });
    await dialog.getByRole('textbox', { name: /^Version/ }).fill('2.1');
    await dialog.getByLabel(/^Approved on/).fill(day(0));
    await dialog.getByRole('button', { name: 'Record a review' }).click();
    await expect(dialog).toBeHidden();
    await page.goto('/#/due');
    await expect(page.getByRole('heading', { name: 'Due', level: 1 })).toBeVisible();
    await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
    await expect(page.getByText(/Review Information security policy/)).toHaveCount(0);
});

test('an operational role grants applications and entry to spaces (D-58)', async ({ page }) => {
    await page.goto('/#/roles');
    await row(page, 'Warehouse operative').getByRole('link', { name: 'Warehouse operative', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Warehouse operative', level: 1 })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Grants the applications' })).toContainText('WMS core');
    const spaces = page.getByRole('region', { name: 'Grants entry to the spaces' });
    await expect(spaces).toContainText('Hall A');
    await expect(spaces).toContainText('Escorted');
});

test('a role is due for its access review until one is recorded (D-58 R-7)', async ({ page }) => {
    await page.goto('/#/due');
    await expect(page.getByRole('heading', { name: 'Due', level: 1 })).toBeVisible();
    await expect(page.getByText('Review the access of Mechanic: it was never reviewed')).toBeVisible();
    await page.goto('/#/roles');
    await row(page, 'Mechanic').getByRole('link', { name: 'Mechanic', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Mechanic', level: 1 })).toBeVisible();
    await page.getByRole('button', { name: 'Actions' }).click();
    await page.getByRole('menuitem', { name: 'Record an access review' }).click();
    const dialog = page.getByRole('dialog', { name: 'Record an access review' });
    await dialog.getByLabel(/^Reviewed on/).fill(day(0));
    await dialog.getByLabel(/^Next review in/).fill('182');
    await dialog.getByRole('button', { name: 'Record an access review' }).click();
    await expect(dialog).toBeHidden();
    await page.goto('/#/due');
    await expect(page.getByRole('heading', { name: 'Due', level: 1 })).toBeVisible();
    await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
    await expect(page.getByText(/Review the access of Mechanic/)).toHaveCount(0);
});
