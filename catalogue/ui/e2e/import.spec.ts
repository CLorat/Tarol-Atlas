import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import { choose } from './filters';

// Importing a spreadsheet (D-70, D-72) on the seeded example landscape: a German Excel export of systems (semicolons,
// German headers and choices), mapped by its headers, previewed line by line. Nothing is written.
const csv = [
    'Anwendung;Verantwortlich;Vertraulichkeit;Integrität;Verfügbarkeit;Umgebung',
    'ERP;Payments;;;;', // as it is
    'CRM;Platform;;;;', // another owner team
    'Ticketing;Security;Hoch;Normal;Normal;Produktion', // new
    'Billing;Nobody;Normal;Normal;Normal;prod', // no such team
].join('\r\n');

const rows = (page: Page) => page.locator('table[role=grid] tbody tr:not([aria-hidden])');
const row = (page: Page, item: string) =>
    rows(page).filter({ has: page.getByRole('gridcell', { name: item, exact: true }) });

async function upload(page: Page): Promise<void> {
    await page.goto('/#/import');
    await page.getByLabel('The file holds').selectOption({ label: 'Systems' });
    await page
        .getByLabel('CSV or Excel file')
        .setInputFiles({ name: 'systeme.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
}

test('a file is mapped by its headers and previewed line by line: new, changed, unchanged, errors', async ({
    page,
}) => {
    await upload(page);
    await expect(page.getByText('4 lines and 6 columns read from systeme.csv.')).toBeVisible();
    // the German headers found their fields
    await expect(page.getByLabel('Name (required)')).toHaveValue('0');
    await expect(page.getByLabel('Owner team', { exact: true })).toHaveValue('1');
    await expect(page.getByLabel('Environment (required for new items)')).toHaveValue('5');

    const summary = page.locator('#import-summary');
    await expect(summary).toContainText('1 new');
    await expect(summary).toContainText('1 changed');
    await expect(summary).toContainText('1 unchanged');
    await expect(summary).toContainText('1 with errors');
    await expect(row(page, 'ERP')).toContainText('Unchanged');
    await expect(row(page, 'CRM')).toContainText('Changed');
    await expect(row(page, 'CRM')).toContainText('Owner team: CRM → Platform');
    await expect(row(page, 'Ticketing')).toContainText('New');
    await expect(row(page, 'Billing')).toContainText('Error');
    await expect(row(page, 'Billing')).toContainText('Owner team: no "Nobody" in the landscape');
    // only the new and changed lines are applied
    await expect(page.getByRole('button', { name: 'Apply 2 lines' })).toBeEnabled();
    // the menu has it in the Landscape group
    await expect(page.getByRole('navigation', { name: 'Lists' }).getByRole('link', { name: 'Import' })).toBeVisible();
});

test('a column mapped otherwise plans again; the status filter keeps the lines with errors', async ({ page }) => {
    await upload(page);
    await expect(row(page, 'Ticketing')).toContainText('New');
    // without the environment column a new system lacks a required field
    await page.getByLabel('Environment (required for new items)').selectOption({ label: '(not in the file)' });
    await expect(row(page, 'Ticketing')).toContainText('Environment is empty');
    await expect(page.locator('#import-summary')).toContainText('2 with errors');
    await choose(page, 'Status', 'Error');
    await expect(rows(page)).toHaveCount(2);
});

// Applying (D-71) changes the seeded store for the tests after it: only phones of two people no other test looks at.
test('an editor applies the changed lines; each says so, and the file then reads as unchanged', async ({ page }) => {
    await page.goto('/#/import');
    await page.getByLabel('The file holds').selectOption({ label: 'People' });
    await page
        .getByLabel('Or paste the file here')
        .fill('name,phone\nNoah Becker,+49 69 1234-571\nDavid Schulz,+49 89 5550-142\nNobody,12\n');
    // the person "Nobody" is new but has a phone too short for the rules: an error, left out
    await expect(row(page, 'Nobody')).toContainText('Error');
    await page.getByRole('button', { name: 'Apply 2 lines' }).click();
    await expect(page.getByRole('status')).toHaveText('2 lines applied.');
    await expect(row(page, 'Noah Becker')).toContainText('Applied');
    // the landscape is read again: the same file changes nothing now
    await expect(row(page, 'Noah Becker')).toContainText('Unchanged');
    await expect(page.getByRole('button', { name: 'Apply 0 lines' })).toBeDisabled();
    await page.goto('/#/people');
    await expect(page.locator('tbody tr').filter({ hasText: 'Noah Becker' })).toContainText('+49 69 1234-571');
});

test('a viewer sees the preview but cannot apply it', async ({ page }) => {
    await page.setExtraHTTPHeaders({ 'X-Dev-Roles': 'viewer' });
    await upload(page);
    await expect(page.locator('#import-summary')).toContainText('1 new');
    await expect(page.getByRole('button', { name: /^Apply/ })).toHaveCount(0);
    await expect(page.getByText('Applying an import needs the editor role.')).toBeVisible();
});

// Someone else changes an item while the preview sits open (D-71): its line is not overwritten, the preview refreshes.
test('a line whose item changed since the preview is not applied; the preview then shows what is there', async ({
    page,
}) => {
    await page.goto('/#/import');
    await page.getByLabel('The file holds').selectOption({ label: 'People' });
    await page.getByLabel('Or paste the file here').fill('name,phone\nPaul Richter,+49 69 1234-541\n');
    await expect(row(page, 'Paul Richter')).toContainText('Phone: — → +49 69 1234-541');
    // in another tab, someone gives Paul a phone number of their own
    await page.evaluate(async () => {
        const people = (await (await fetch('/api/people?limit=100')).json()) as {
            items: { id: string; name: string; mail: string | null }[];
        };
        const paul = people.items.find((p) => p.name === 'Paul Richter');
        if (!paul) throw new Error('no Paul Richter in the seed');
        const r = await fetch(`/api/persons/${paul.id}/change-person`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Idempotency-Key': crypto.randomUUID() },
            body: JSON.stringify({
                name: 'Paul Richter',
                mail: paul.mail,
                phone: '+49 69 1234-549',
                login: null,
                identityProvider: null,
            }),
        });
        if (!r.ok) throw new Error(`change-person: ${String(r.status)}`);
    });
    await page.getByRole('button', { name: 'Apply 1 lines' }).click();
    await expect(page.getByRole('status')).toContainText('Changed since the preview: Phone');
    await expect(page.getByRole('status')).toContainText('The preview now shows what is there');
    // refreshed: the change the file would make now starts from the other number
    await expect(row(page, 'Paul Richter')).toContainText('Phone: +49 69 1234-549 → +49 69 1234-541');
});

// An Excel workbook (D-73), as openpyxl writes it: a notes sheet first, the hosts on the second.
test('an Excel workbook: its sheet with lines is taken, another can be chosen; an old .xls is refused', async ({
    page,
}) => {
    await page.goto('/#/import');
    await page.getByLabel('The file holds').selectOption({ label: 'Hosts' });
    await page
        .getByLabel('CSV or Excel file')
        .setInputFiles(join(import.meta.dirname, '../src/lib/import/fixtures/openpyxl-hosts.xlsx'));
    await expect(page.getByRole('combobox', { name: 'Sheet', exact: true })).toHaveValue('1');
    await expect(page.getByText('3 lines and 4 columns read from openpyxl-hosts.xlsx.')).toBeVisible();
    await expect(row(page, 'web-01')).toContainText('New');
    // Excel's own row numbers: the empty row 3 is skipped
    await expect(row(page, 'db-01').getByRole('gridcell').first()).toHaveText('4');
    await expect(row(page, 'app-02')).toContainText('Kind "TRUE" is not one of the choices');
    await page.getByRole('combobox', { name: 'Sheet', exact: true }).selectOption({ label: 'Notes' });
    await expect(page.getByText('0 lines and 1 columns read from openpyxl-hosts.xlsx.')).toBeVisible();

    await page.getByLabel('CSV or Excel file').setInputFiles({
        name: 'old.xls',
        mimeType: 'application/vnd.ms-excel',
        buffer: Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]),
    });
    await expect(page.getByRole('alert')).toContainText("old.xls can't be read");
});
