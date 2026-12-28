// The import (D-146) on the seeded fictional company: an editor chooses a filled workbook, sees what is wrong, corrects it,
// takes it in, and what was imported is there; the same workbook again has nothing left to do.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { fill } from '../src/lib/import/testworkbook';

const workbook = (sheets: Parameters<typeof fill>[0]) => ({
    name: 'import.xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer: Buffer.from(fill(sheets)),
});
const choose = (page: Page, file: { name: string; mimeType: string; buffer: Buffer }) =>
    page.getByLabel('Workbook (.xlsx)').setInputFiles(file);
const system = 'Import test OS';
const newSystem = { Name: system, Familie: 'Linux' };
const host = { Hostname: 'import-test-01', Art: 'Physischer Server', 'Verantwortet von': 'IT', Betriebssystem: system };

test('an editor checks a workbook, corrects it and takes it in once', async ({ page }) => {
    await page.goto('/#/import');
    await choose(
        page,
        workbook({ 'ITK Betriebssysteme': [newSystem], 'IT Hosts': [{ ...host, 'Verantwortet von': 'Nobody' }] }),
    );
    await expect(page.getByRole('heading', { name: 'To correct in the workbook: 1' })).toBeVisible();
    await expect(page.getByRole('row', { name: /IT Hosts 7 Verantwortet von “Nobody” is neither/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Import/ })).toHaveCount(0);
    const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    expect(axe.violations.map((v) => `${v.id}: ${v.nodes[0]?.target.join(' ') ?? ''}`)).toEqual([]);
    await page.screenshot({ path: 'test-results/import-problems.png', fullPage: true });

    // the second host is refused by a guard no check of a single cell knows: a virtual machine needs its host
    const sheets = {
        'ITK Betriebssysteme': [newSystem],
        'IT Hosts': [
            { ...host, 'IP-Adresse': '10.9.9.1' },
            { ...host, Hostname: 'import-test-02', Art: 'Virtuelle Maschine' },
        ],
    };
    await choose(page, workbook(sheets));
    await expect(page.getByText('import.xlsx: 3 rows read, 3 new, 0 already in Atlas.')).toBeVisible();
    await page.getByRole('button', { name: 'Import 3 rows' }).click();
    await expect(page.getByText('Done: 3 of 4 changes made.')).toBeVisible();
    await expect(page.getByRole('row', { name: /IT Hosts 8/ })).toBeVisible();
    await page.screenshot({ path: 'test-results/import-done.png', fullPage: true });

    const imported = async () => {
        const read = (await (await page.request.get('/api/hosts?limit=200')).json()) as {
            items: { name: string; operatingSystemName: string }[];
        };
        return read.items.filter((h) => h.name.startsWith('import-test')).map((h) => [h.name, h.operatingSystemName]);
    };
    await expect.poll(imported).toEqual([['import-test-01', system]]);

    await choose(
        page,
        workbook({
            ...sheets,
            'ORG Organisation': [{ Name: 'Import test GmbH' }],
            'IT Hosts': sheets['IT Hosts'].slice(0, 1),
        }),
    );
    await expect(page.getByText('3 rows read, 0 new, 3 already in Atlas.')).toBeVisible();
    await expect(page.getByText('Nothing to import: Atlas already has every row.')).toBeVisible();

    // the test's own host and operating system end again, so the other tests find the seed's
    const id = async (path: string, name: string) =>
        (
            (await (await page.request.get(`${path}?limit=200`)).json()) as { items: { id: string; name: string }[] }
        ).items.find((x) => x.name === name)?.id ?? '';
    const end = async (path: string) => {
        expect(
            (await page.request.post(path, { data: {}, headers: { 'idempotency-key': crypto.randomUUID() } })).ok(),
        ).toBe(true);
    };
    await end(`/api/hosts/${await id('/api/hosts', 'import-test-01')}/retire-host`);
    await end(`/api/operating-systems/${await id('/api/operating-systems', system)}/retire-operating-system`);
});

test('the empty workbook can be downloaded, and a file that is none is refused', async ({ page }) => {
    await page.goto('/#/import');
    const download = page.waitForEvent('download');
    await page.getByRole('link', { name: 'Download the empty workbook' }).click();
    expect((await download).suggestedFilename()).toBe('atlas-import.xlsx');
    await choose(page, { name: 'hosts.xlsx', mimeType: 'text/csv', buffer: Buffer.from('Hostname;Art') });
    await expect(page.getByRole('alert')).toContainText('This is not an Excel workbook');
    await choose(page, workbook({}));
    await expect(page.getByRole('alert')).toContainText('The workbook is empty');
});

test('a viewer can’t import', async ({ browser }) => {
    const page = await browser.newPage({ extraHTTPHeaders: { 'X-Dev-Roles': 'viewer' } });
    await page.goto('/#/import');
    await expect(page.getByText('Only editors can import.')).toBeVisible();
    await expect(page.getByLabel('Workbook (.xlsx)')).toHaveCount(0);
    await page.close();
});
