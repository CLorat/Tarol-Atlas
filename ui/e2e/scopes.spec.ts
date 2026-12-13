import { expect, test, type Page } from '@playwright/test';

// Step 4 on the seeded fictional company: two scopes. "ISMS Nordwind" (ISO/IEC 27001) covers 6 business areas and 4 sites,
// leaves out the fleet garage and its workshop, and hasn't decided on Facility; "GDP warehousing and transport" decides on
// every seeded area and site. The tests run in order on one server; a site an earlier test opened is undecided in both.
const rows = (page: Page) => page.locator('table[role=grid] tbody tr:not([aria-hidden])');
const row = (page: Page, name: string) => rows(page).filter({ has: page.getByRole('link', { name, exact: true }) });

async function openStatement(page: Page, name: string): Promise<void> {
    await page.goto('/');
    await page.getByRole('link', { name: 'Scope statements' }).click();
    await page.getByRole('link', { name, exact: true }).click();
    await expect(page.getByRole('heading', { name: `Scope statement: ${name}`, level: 1 })).toBeVisible();
}

test('the overview counts the scopes and lists what a scope has not decided on', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('region', { name: 'The organisation in figures' })).toContainText('Scopes 2');
    const todo = page.getByRole('region', { name: 'To do' });
    await expect(todo).toContainText('Decide whether business area Facility is in ISMS Nordwind');
    await expect(todo).not.toContainText('business area Facility is in GDP warehousing and transport');
});

test('the scope statement shows what is in, what is out and why, and what crosses the boundary', async ({ page }) => {
    await openStatement(page, 'ISMS Nordwind');
    const inScope = page.getByRole('region', { name: 'In scope' });
    await expect(inScope).toContainText(
        'Transport (Core (value-creating)): Dangerous goods transport, Dispatch, Line haul',
    );
    await expect(inScope).toContainText('BRE, FRA, HAM, HAM-2');
    const out = page.getByRole('region', { name: 'Left out' });
    await expect(out.getByRole('row', { name: /Fleet garage/ })).toContainText(
        'the garage handles no customer or order data',
    );
    await expect(out.getByRole('row', { name: /HAM-W/ })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Not decided yet' })).toHaveText(/Facility/);
    const interfaces = page.getByRole('region', { name: 'Interfaces and dependencies' });
    await expect(interfaces.getByRole('row', { name: /Cloud TMS provider/ })).toContainText('Dependency');
    const requirements = page.getByRole('region', { name: 'Requirements taken in' });
    await expect(requirements).toContainText(
        'Protect personal data by appropriate technical and organisational measures',
    );
    // not addressed by the ISMS, and one that names no business area or site
    await expect(requirements).not.toContainText('Dangerous goods only with trained drivers');
    await expect(requirements).not.toContainText('Report significant incidents within 24 hours');
});

test('a GDP scope takes in every requirement in force where it applies', async ({ page }) => {
    await openStatement(page, 'GDP warehousing and transport');
    await expect(page.getByRole('region', { name: 'Requirements taken in' })).toContainText(
        'Dangerous goods only with trained drivers',
    );
    await expect(page.getByRole('region', { name: 'Left out' })).toContainText('Facility');
});

test('printed, the statement stands alone', async ({ page }) => {
    await openStatement(page, 'ISMS Nordwind');
    await page.emulateMedia({ media: 'print' });
    await expect(page.getByRole('navigation')).toBeHidden();
    await expect(page.getByRole('button', { name: 'Print' })).toBeHidden();
    await expect(page.getByRole('region', { name: 'Left out' })).toBeVisible();
});

test('a business area in scope is not left out', async ({ page }) => {
    await page.goto('/#/scopes');
    await row(page, 'ISMS Nordwind').getByRole('link', { name: 'ISMS Nordwind', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'ISMS Nordwind', level: 1 })).toBeVisible();
    await page.getByRole('button', { name: 'Actions' }).click();
    await page.getByRole('menuitem', { name: 'Leave out a business area' }).click();
    const dialog = page.getByRole('dialog', { name: 'Leave out a business area' });
    await dialog.getByRole('combobox', { name: /^Business area/ }).fill('Transp');
    await page.getByRole('option', { name: 'Transport' }).click();
    await dialog.getByRole('textbox', { name: /^Reason/ }).fill('Try');
    await dialog.getByRole('button', { name: 'Leave out a business area' }).click();
    await expect(dialog).toContainText('It is in the scope; take it out of the scope first.');
});
