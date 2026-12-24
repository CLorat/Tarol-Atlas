import { expect, test, type Page } from '@playwright/test';
import { expectFigure, expectFigureValue } from './figures';

// Step 2, D-19 and D-25 on the seeded fictional company: 2 business domains (Warehousing and Transport) divided into 4
// subdomains (Line haul and Distribution; Contract logistics and Cold chain), 8 business areas,
// 15 processes (6 value-creating, 3 management, 6 supporting); issues are taken out (D-24). The tests run in order on one
// server.
const rows = (page: Page) => page.locator('table[role=grid] tbody tr:not([aria-hidden])');
const row = (page: Page, name: string) => rows(page).filter({ has: page.getByRole('link', { name, exact: true }) });

test('the overview shows the business domain in figures and what is to do in it', async ({ page }) => {
    await page.goto('/');
    await expectFigure(page, 'Business areas', 8);
    // D-40: one figure per kind, each named by the enum's text, not its member (upstream suggestion 56)
    await expectFigure(page, 'Active processes by kind', 15);
    await expectFigureValue(page, 'Active processes by kind', 'Value-creating', 6);
    await expectFigureValue(page, 'Active processes by kind', 'Management', 3);
    await expectFigureValue(page, 'Active processes by kind', 'Supporting', 6);
    await expect(page.getByRole('list', { name: 'Active processes by kind', exact: true })).not.toContainText(
        'ValueCreating',
    );
    // D-24: issues are taken out until the assets are settled
    await expect(page.getByRole('region', { name: 'The organisation in figures' })).not.toContainText('issues');
    const todo = page.getByRole('region', { name: 'To do' });
    await expect(todo).toBeVisible();
    await expect(todo).not.toContainText('Describe the value-creating processes of');
});

test('a figure opens its list on the tab with the same values (D-35)', async ({ page }) => {
    await page.goto('/');
    await page
        .getByRole('region', { name: 'The organisation in figures' })
        .getByRole('link', { name: 'Business areas' })
        .click();
    await expect(page).toHaveURL(/#\/business-areas\?tab=active$/);
    await expect(page.getByRole('tab', { name: 'Active', selected: true })).toBeVisible();
});

test('the process landscape puts one pillar per business domain between management and support', async ({ page }) => {
    await page.goto('/#/landscape');
    await expect(page.getByRole('heading', { name: 'Process landscape', level: 1 })).toBeVisible();
    const bands = page.locator('section h2');
    await expect(bands).toHaveText(['Management', 'Value creation, by business domain', 'Supporting']);
    const value = page.getByRole('region', { name: 'Value creation, by business domain' });
    await expect(value.getByRole('heading', { level: 3 })).toHaveText(['Transport', 'Warehousing']);
    // D-25: the subdomains are grouped inside their domain's pillar, each with its own processes
    await expect(
        value.getByRole('list', { name: 'Subdomains of Transport' }).getByRole('heading', { level: 4 }),
    ).toHaveText(['Distribution', 'Line haul']);
    await expect(
        value.getByRole('list', { name: 'Subdomains of Warehousing' }).getByRole('heading', { level: 4 }),
    ).toHaveText(['Cold chain', 'Contract logistics']);
    await expect(
        value.getByRole('list', { name: 'Value-creating processes of Distribution' }).getByRole('listitem'),
    ).toHaveText([/Dangerous goods transport/, /Regional distribution/]);
    const transport = value.getByRole('list', { name: 'Value-creating processes of Line haul' });
    await expect(transport.getByRole('listitem')).toHaveCount(1);
    // Dispatch is Transport's own management process, Inventory control Warehousing's own support (D-19)
    const management = page.getByRole('region', { name: 'Management', exact: true });
    await expect(management.getByRole('listitem').filter({ hasText: 'Dispatch' })).toContainText(
        'Transport · Transport',
    );
    const supporting = page.getByRole('region', { name: 'Supporting', exact: true });
    await expect(supporting.getByRole('listitem').filter({ hasText: 'Inventory control' })).toContainText(
        'Warehousing · Warehousing',
    );
    await expect(supporting.getByRole('listitem').filter({ hasText: 'IT operations' })).toContainText(
        'IT · Transport, Warehousing',
    );
    await transport.getByRole('link', { name: 'Line haul' }).click();
    await expect(page.getByRole('heading', { name: 'Line haul', level: 1 })).toBeVisible();
});

test('a process has its own kind: the value-creating ones are chosen, not derived from the area', async ({ page }) => {
    await page.goto('/#/processes');
    await page.getByRole('tab', { name: 'Value-creating' }).click();
    await expect(rows(page)).toHaveCount(6);
    await expect(row(page, 'Picking and outbound')).toContainText('Warehousing');
    await expect(row(page, 'Dispatch')).toHaveCount(0);
    await page.getByRole('tab', { name: 'Management' }).click();
    await expect(rows(page)).toHaveCount(3);
    await expect(row(page, 'Dispatch')).toContainText('Transport');
});

test('a business domain shows its subdomains, the areas that serve it and its processes', async ({ page }) => {
    await page.goto('/#/business-domains');
    await expect(rows(page)).toHaveCount(6);
    await expect(row(page, 'Cold chain')).toContainText('Warehousing');
    await rows(page)
        .locator('a[href^="#/business-domains/"]', { hasText: /^Warehousing$/ })
        .first()
        .click();
    await expect(page.getByRole('heading', { name: 'Warehousing', level: 1 })).toBeVisible();
    const subdomains = page.getByRole('region', { name: 'Subdomains' });
    await expect(subdomains).toContainText('Contract logistics');
    await expect(subdomains).toContainText('Cold chain');
    const processes = page.getByRole('region', { name: 'Processes' });
    await expect(processes).toContainText('Inventory control');
    await expect(processes).toContainText('IT operations');
    // by the first cell: Picking and outbound delivers to Line haul (D-89), so the name shows in its row
    await expect(processes.locator('tbody tr td:first-child', { hasText: /^Line haul$/ })).toHaveCount(0);
    const areas = page.getByRole('region', { name: 'Business areas' });
    await expect(areas).toContainText('Warehousing');
    await expect(areas).not.toContainText('Fleet garage');
});

test('a business domain with active subdomains is not retired (D-25)', async ({ page }) => {
    await page.goto('/#/business-domains');
    await rows(page)
        .locator('a[href^="#/business-domains/"]', { hasText: /^Transport$/ })
        .first()
        .click();
    await expect(page.getByRole('heading', { name: 'Transport', level: 1 })).toBeVisible();
    await page.getByRole('button', { name: 'Actions' }).click();
    await page.getByRole('menuitem', { name: 'Retire' }).click();
    const dialog = page.getByRole('dialog', { name: 'Retire' });
    await dialog.getByRole('button', { name: 'Retire' }).click();
    await expect(dialog).toContainText('has active subdomains');
});

test('a business area with active processes is not retired', async ({ page }) => {
    await page.goto('/#/business-areas');
    await page.locator('a[href^="#/business-areas/"]', { hasText: /^Transport$/ }).click();
    await expect(page.getByRole('heading', { name: 'Transport', level: 1 })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Processes' })).toContainText('Dispatch');
    await page.getByRole('button', { name: 'Actions' }).click();
    await page.getByRole('menuitem', { name: 'Retire' }).click();
    const dialog = page.getByRole('dialog', { name: 'Retire' });
    await dialog.getByRole('button', { name: 'Retire' }).click();
    await expect(dialog).toContainText('still has active processes');
});

// D-17: the regimes the management system follows, with their clauses as data, and the processes that fall under them
test('a regime shows its clauses and the processes that fall under it', async ({ page }) => {
    await page.goto('/#/regimes');
    const rows = page.locator('table[role=grid] tbody tr:not([aria-hidden])');
    await expect(rows).toHaveCount(10);
    await page.getByRole('tab', { name: 'Laws' }).click();
    await expect(rows).toHaveCount(5);
    await page.getByRole('link', { name: 'GDPR', exact: true }).click();
    await expect(page.getByRole('region', { name: 'Clauses and controls' })).toContainText('Security of processing');
    await expect(page.getByRole('region', { name: 'Asked for by' })).toContainText(
        'Protect personal data by appropriate technical and organisational measures',
    );
    await page.goto('/#/regimes');
    await page.getByRole('link', { name: 'ISO/IEC 27001:2022', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'ISO/IEC 27001:2022', level: 1 })).toBeVisible();
    const clauses = page.getByRole('region', { name: 'Clauses and controls' });
    await expect(clauses).toContainText('Scope of the ISMS');
    await expect(clauses).toContainText('K1');
    await expect(page.getByRole('region', { name: 'Processes under it' })).toContainText('Storage and cold chain');
    await expect(page.getByRole('region', { name: 'Asked for by' })).toContainText(
        'Run a certified information security management system',
    );
});

test('a process says which regimes it falls under', async ({ page }) => {
    await page.goto('/#/processes');
    await page.getByRole('link', { name: 'Vehicle maintenance', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Vehicle maintenance', level: 1 })).toBeVisible();
    // the fields, not the change history beside them (D-132), which holds the same values
    const fields = page.locator('.t-detail-main');
    await expect(fields.getByText('ISO 9001:2015')).toBeVisible();
    await expect(fields.getByText('TAPA FSR 2023')).toHaveCount(0);
});

// D-88: a page shows what refers to it, not only what it refers to
test('an area shows its vendors, a process and a regime their objectives and communication, a site its policies', async ({
    page,
}) => {
    await page.goto('/#/business-areas');
    await page.getByRole('link', { name: 'Fleet garage', exact: true }).first().click();
    const vendors = page.getByRole('region', { name: 'Vendors serving it' });
    await expect(vendors).toContainText('Carrier Transicold');
    await expect(vendors).not.toContainText('Transporeon');
    await page.goto('/#/processes');
    await page.getByRole('link', { name: 'Line haul', exact: true }).first().click();
    await expect(page.getByRole('region', { name: 'Objectives' })).toContainText('On-time delivery of at least 97 %');
    await expect(page.getByRole('region', { name: 'Communication' })).toContainText('Quality and GDP deviations');
    await page.goto('/#/regimes');
    await page.getByRole('link', { name: 'NIS2', exact: true }).first().click();
    await expect(page.getByRole('region', { name: 'Objectives' })).toContainText('Phishing reports instead of clicks');
    await expect(page.getByRole('region', { name: 'Communication' })).toContainText('Significant security incidents');
    await page.goto('/#/regimes');
    await page.getByRole('link', { name: 'ISO 9001:2015', exact: true }).first().click();
    await expect(page.getByRole('region', { name: 'Management reviews' })).toContainText('Management review 2027');
    await page.goto('/#/sites');
    await page.getByRole('link', { name: 'HAM-W', exact: true }).first().click();
    const policies = page.getByRole('region', { name: 'Policies' });
    await expect(policies).toContainText('Site security policy');
    await expect(policies).not.toContainText('GDP quality policy');
});

// D-89: a process names the processes it delivers to; the receiving process lists it under "Receives from"
test('a process delivers to other processes, and the receiving one lists where its inputs come from', async ({
    page,
}) => {
    await page.goto('/#/processes');
    await page.getByRole('link', { name: 'Dispatch', exact: true }).first().click();
    await expect(page.getByRole('heading', { name: 'Dispatch', level: 1 })).toBeVisible();
    const receives = page.getByRole('region', { name: 'Receives from' });
    for (const giver of ['Hiring and qualification', 'Vehicle maintenance', 'IT operations', 'Carrier procurement'])
        await expect(receives).toContainText(giver);
    await expect(receives).not.toContainText('Inbound goods');
    await page.goto('/#/processes');
    await page.getByRole('link', { name: 'Inbound goods', exact: true }).first().click();
    await expect(page.getByRole('region', { name: 'Receives from' })).toContainText('Regional distribution');
});
