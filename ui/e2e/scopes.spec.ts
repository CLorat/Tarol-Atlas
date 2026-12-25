import { expect, test, type Page } from '@playwright/test';
import { expectFigure } from './figures';

// Step 4 on the seeded fictional company: one integrated scope (D-14), "Nordwind Logistik", covers 6 business areas and 4
// sites, leaves out the fleet garage and its workshop, and hasn't decided on Facility; ISO/IEC 27001, ISO 9001 and GDP are
// requirements it takes in. The tests run in order on one server; a site an earlier test opened is undecided too.
const rows = (page: Page) => page.locator('table[role=grid] tbody tr:not([aria-hidden])');
const row = (page: Page, name: string) => rows(page).filter({ has: page.getByRole('link', { name, exact: true }) });

async function openStatement(page: Page, name: string): Promise<void> {
    // the statements are a tab of the scopes (D-136)
    await page.goto('/#/scopes');
    await page.getByRole('link', { name: 'Scope statements' }).click();
    await page.getByRole('link', { name, exact: true }).click();
    await expect(page.getByRole('heading', { name: `Scope statement: ${name}`, level: 1 })).toBeVisible();
}

test('the overview counts the scopes and lists what a scope has not decided on', async ({ page }) => {
    await page.goto('/');
    await expectFigure(page, 'Scopes', 1);
    const todo = page.getByRole('region', { name: 'To do' });
    await expect(todo).toContainText('Decide whether business area Facility is in Nordwind Logistik');
});

test('the scope statement shows what is in, what is out and why, and what crosses the boundary', async ({ page }) => {
    await openStatement(page, 'Nordwind Logistik');
    const inScope = page.getByRole('region', { name: 'In scope' });
    await expect(inScope).toContainText('Transport: Dangerous goods transport, Dispatch, Line haul');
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
    // not addressed by the management system, and one that names no business area or site
    await expect(requirements).not.toContainText('Dangerous goods only with trained drivers');
    await expect(requirements).not.toContainText('Report significant incidents within 24 hours');
});

test('a scope is set for no standard: its regimes come from its processes, the standards are requirements it takes in', async ({
    page,
}) => {
    await openStatement(page, 'Nordwind Logistik');
    // D-17: every regime an active process in scope falls under, named at the top and listed with those processes
    const regimes = page.getByRole('region', { name: 'Regimes and the processes under them' });
    await expect(regimes.getByRole('listitem')).toHaveCount(10);
    await expect(regimes.getByRole('listitem').filter({ hasText: 'TAPA FSR 2023' })).toContainText(
        'Inbound goods, Management system, Picking and outbound, Storage and cold chain',
    );
    await expect(regimes.getByRole('listitem').filter({ hasText: 'TAPA TSR 2023' })).toContainText(
        'Line haul, Management system',
    );
    // laws are regimes too: ADR covers the dangerous goods transport and the drivers' qualification
    await expect(regimes.getByRole('listitem').filter({ hasText: 'ADR 2025' })).toContainText(
        'Dangerous goods transport, Hiring and qualification',
    );
    const requirements = page.getByRole('region', { name: 'Requirements taken in' });
    await expect(requirements.getByRole('heading', { level: 3 })).toHaveText([
        'Standard or guideline',
        'Law or regulation',
        'Contract',
    ]);
    await expect(requirements).toContainText('Run a certified quality management system');
    // D-22: the F-gas leak checks name no area or site; the scope takes them in through the refrigeration its cold chain needs
    await expect(requirements).toContainText('Leak checks on refrigeration systems by certified staff');
});

test('printed, the statement stands alone', async ({ page }) => {
    await openStatement(page, 'Nordwind Logistik');
    await page.emulateMedia({ media: 'print' });
    await expect(page.getByRole('navigation')).toBeHidden();
    await expect(page.getByRole('button', { name: 'Print' })).toBeHidden();
    await expect(page.getByRole('region', { name: 'Left out' })).toBeVisible();
});

test('a business area in scope is not left out', async ({ page }) => {
    await page.goto('/#/scopes');
    await row(page, 'Nordwind Logistik').getByRole('link', { name: 'Nordwind Logistik', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Nordwind Logistik', level: 1 })).toBeVisible();
    await page.getByRole('button', { name: 'Actions' }).click();
    await page.getByRole('menuitem', { name: 'Leave out a business area' }).click();
    const dialog = page.getByRole('dialog', { name: 'Leave out a business area' });
    await dialog.getByRole('combobox', { name: /^Business area/ }).fill('Transp');
    await page.getByRole('option', { name: 'Transport' }).click();
    await dialog.getByRole('textbox', { name: /^Reason/ }).fill('Try');
    await dialog.getByRole('button', { name: 'Leave out a business area' }).click();
    await expect(dialog).toContainText('It is in the scope; take it out of the scope first.');
});
