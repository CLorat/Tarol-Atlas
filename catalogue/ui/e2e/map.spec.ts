import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { choose } from './filters';

const highlight = (page: Page) => page.getByRole('status').filter({ hasText: 'Highlighted' });
const column = async (page: Page, index: number): Promise<string[]> =>
    (await page.locator(`table[role=grid] tbody tr:not([aria-hidden]) td:nth-child(${index})`).allTextContents()).map(
        (s) => s.trim(),
    );

// The system map and a system's detail on the seeded example landscape (catalogue/seed/example-landscape.json).

const box = (page: Page, name: string | RegExp) =>
    page.getByRole('application', { name: 'Landscape map' }).getByRole('button', { name });
const system = (page: Page, name: string) => box(page, new RegExp(`^${name} (Planned|Live|Sunset|Retired)`));
// a system's box holds its components' boxes: a click on its title selects the system
const pick = (page: Page, name: string) => system(page, name).locator('text.title').click();

test('map: every system a container with its active components, laid out by ELK, no findings (D-22)', async ({
    page,
}) => {
    await page.goto('/#/map');
    const map = page.getByRole('figure', { name: 'Landscape map' });
    await expect(map.getByRole('application')).toBeVisible();
    await expect(map.locator('g.system')).toHaveCount(15);
    // Legacy Intranet's components are decommissioned before it is retired (D-21): its box is empty
    await expect(system(page, 'Legacy Intranet')).toHaveAccessibleName('Legacy Intranet Retired · 0 components');
    await expect(system(page, 'Document Archive')).toHaveAccessibleName(/Sunset/);
    await expect(page.getByText(/^15 systems, \d+ components, \d+ arrows$/)).toBeVisible();
    const counts = (await page.getByText(/^15 systems,/).textContent()) ?? '';
    const [, components, arrows] = /(\d+) components, (\d+) arrows/.exec(counts) ?? [];
    await expect(map.locator('g.component')).toHaveCount(Number(components));
    await expect(map.locator('path.arrow')).toHaveCount(Number(arrows));
    // a component sits inside its system's box
    const inner = await box(page, /^archive-share /).boundingBox();
    const outer = await system(page, 'Document Archive').locator('rect.frame').boundingBox();
    expect(
        inner && outer && inner.x > outer.x && inner.y > outer.y && inner.x + inner.width < outer.x + outer.width,
    ).toBe(true);
    // the catalogue reports no findings (D-22): neither on the map nor as a page of its own
    await expect(page.getByRole('main')).not.toContainText(/finding/i);
    await expect(page.getByRole('navigation').getByRole('link', { name: 'Findings' })).toHaveCount(0);

    await page.getByText('The arrows as a list').click();
    await expect(page.getByText(/^erp-batch → archive-share: erp-batch → archive-share \(mounts\)$/)).toBeVisible();
});

test('map: isolate, only its system, hide, collapse, search, colour by and SVG (ADR-005 M4)', async ({ page }) => {
    await page.goto('/#/map');
    await box(page, /^archive-share /).click();
    const selection = page.getByRole('group', { name: 'Selected box' });
    await expect(selection).toContainText('archive-share');
    await expect(selection.getByRole('link', { name: 'Open its page' })).toHaveAttribute('href', /#\/components\//);

    // isolated: archive-share and what is within one link of it, either way
    await selection.getByRole('button', { name: 'Isolate' }).click();
    await expect(page.getByText(/isolated: archive-share and what is within 1 links/)).toBeVisible();
    const isolated = await page.locator('g.component').count();
    expect(isolated).toBeGreaterThan(1);
    expect(isolated).toBeLessThan(10);
    await page.getByRole('button', { name: 'Show everything' }).click();
    await expect(page.locator('g.system')).toHaveCount(15);

    // only its system, then hidden, then collapsed into one box
    await box(page, /^archive-share /).click();
    await selection.getByRole('button', { name: 'Only its system' }).click();
    await expect(page.locator('g.system')).toHaveCount(1);
    await page.getByRole('button', { name: 'Show everything' }).click();
    await pick(page, 'ERP');
    await selection.getByRole('button', { name: 'Hide its system' }).click();
    await expect(page.locator('g.system')).toHaveCount(14);
    await page.getByText('Systems shown').click();
    await page.getByRole('checkbox', { name: 'ERP' }).check();
    await expect(page.locator('g.system')).toHaveCount(15);
    await pick(page, 'Webshop');
    await selection.getByRole('button', { name: 'Collapse its system' }).click();
    await expect(system(page, 'Webshop').locator('text.more')).toHaveText(/^\+\d+$/);
    await expect(box(page, /^shop-api /)).toHaveCount(0);

    // a search fades what doesn't match; colour by changes the legend
    await page.getByRole('searchbox', { name: 'Search on the map' }).fill('archive');
    await expect(page.getByText(/· \d+ components match/)).toBeVisible();
    await expect(box(page, /^archive-share /)).not.toHaveClass(/dim/);
    await expect(system(page, 'ERP')).toHaveClass(/dim/);
    await page.getByLabel('Colour by').selectOption({ label: 'Confidentiality' });
    await expect(page.getByRole('list', { name: 'Legend' }).getByRole('listitem')).toHaveText([
        'Normal',
        'High',
        'Very high',
    ]);

    // the download is a standalone SVG: no custom properties left, every box in it
    const [download] = await Promise.all([
        page.waitForEvent('download'),
        page.getByRole('button', { name: 'Download SVG' }).click(),
    ]);
    expect(download.suggestedFilename()).toBe('landscape-map.svg');
    const svg = await readFile(await download.path(), 'utf8');
    expect(svg).toMatch(/^<svg[^>]+xmlns="http:\/\/www.w3.org\/2000\/svg"/);
    expect(svg).not.toContain('var(--');
    expect(svg).toContain('archive-share');
});

test("the navigation: the overview first, then the model's screens in their groups", async ({ page }) => {
    await page.goto('/#/map');
    // the groups in the model's navigation order (D-53)
    await expect(page.locator('.t-nav-heading')).toHaveText([
        'Plan and review',
        'Landscape',
        'Operations',
        'Identity',
        'Network',
        'Teams',
        'Parties',
        'Compliance',
    ]);
    // the model's reviews, then the app's roadmap, review due and reports (E-7, E-11, E-13)
    await expect(page.getByRole('list', { name: 'Plan and review' }).getByRole('link')).toHaveText([
        'Reviews',
        'Roadmap',
        'Review due',
        'Reports',
    ]);
    // the app's own databases and shares page joins the Landscape group after the model's screens (navGroups)
    await expect(page.getByRole('list', { name: 'Landscape' }).getByRole('link')).toHaveText([
        'Systems',
        'Subsystems',
        'Components',
        'Frameworks',
        'Databases and shares',
        // importing a spreadsheet (D-70)
        'Import',
    ]);
    await expect(page.getByRole('list', { name: 'Operations' }).getByRole('link')).toHaveText([
        'Hosts',
        'Devices',
        'Patch windows',
        'Backups',
        'Accounts',
        'Certificates',
        // the app's own patch window pages (D-32) after the model's screens
        'What goes down',
        'Upcoming windows',
    ]);
    await expect(page.getByRole('list', { name: 'Identity' }).getByRole('link')).toHaveText([
        'Identity providers',
        'Sign-ins',
    ]);
    await expect(page.getByRole('list', { name: 'Network' }).getByRole('link')).toHaveText([
        'Sites',
        'Site connections',
        'Segments',
        'Remote access',
        'Wireless',
        'Network devices',
        'Exposed',
        'Required openings',
    ]);
    await expect(page.getByRole('list', { name: 'Teams' }).getByRole('link')).toHaveText(['Teams', 'People']);
    await expect(page.getByRole('list', { name: 'Parties' }).getByRole('link')).toHaveText(['Vendors']);
});

test('detail: protection needs, connections and history of a system, no findings (D-22)', async ({ page }) => {
    await page.goto('/#/map');
    await pick(page, 'Document Archive');
    await page.getByRole('group', { name: 'Selected box' }).getByRole('link', { name: 'Open its page' }).click();
    await expect(page.getByRole('heading', { name: 'Document Archive', level: 1 })).toBeVisible();

    // archive-share serves ERP too: confidentiality inherited, availability lowered by its own assessment
    const share = page.locator('table.components tr', { hasText: 'archive-share' });
    await expect(share.locator('td').nth(2)).toHaveText('High');
    await expect(share.locator('td').nth(4)).toHaveText('Normal (own, from High)');
    await expect(share.locator('td').nth(5)).toHaveText('Document Archive, ERP');

    // its context (V2, on the map's engine): each link an arrow to the port of the interface it reaches, and the same per
    // component as a list
    const diagram = page.getByRole('figure', { name: /^The connections of Document Archive/ });
    await expect(diagram.locator('path.arrow')).toHaveCount(3);
    await expect(diagram.locator('g.port')).toHaveCount(2);
    const smb = await diagram.locator('g.port', { hasText: 'smb' }).locator('circle').boundingBox();
    const shareBox = await diagram
        .locator('g.component', { hasText: 'archive-share' })
        .locator('rect.box')
        .boundingBox();
    // the port sits on the box's left edge
    expect(smb && shareBox && Math.abs(smb.x + smb.width / 2 - shareBox.x) < 2).toBe(true);
    // a selected box offers its page: another system's component opens its system
    await diagram.locator('g.component', { hasText: 'erp-batch' }).locator('text.name').click();
    await expect(diagram.getByRole('status')).toContainText('erp-batch');
    await expect(diagram.getByRole('link', { name: 'Open its page' })).toHaveAttribute('href', /^#\/systems\//);
    const share2 = page.locator('.connections section', { has: page.getByRole('heading', { name: 'archive-share' }) });
    await expect(share2).toContainText('Offers: smb SMB 445/TCP');
    await expect(share2.getByRole('listitem')).toHaveText([
        '← Document Archive/archive-web reads smb',
        '← ERP/erp-batch mounts smb',
    ]);
    await expect(page.getByRole('heading', { name: 'Findings' })).toHaveCount(0);

    // its vendor, its accounts and the certificates on its components
    await expect(page.getByRole('heading', { name: 'Vendors' })).toBeVisible();
    await expect(page.locator('dl', { hasText: 'Makes or provides it' })).toContainText('Archivium');
    const section = (name: string) =>
        page.locator('section', { has: page.getByRole('heading', { name, exact: true }) });
    await expect(section('Accounts').getByText('svc-archive-web', { exact: true })).toBeVisible();
    await expect(section('Certificates').getByText('archive.corp.example', { exact: true })).toBeVisible();

    // the history (tarol-components' ChangeHistory): the assessment, its fields and enum values named by the messages
    const history = page.getByRole('list', { name: 'History' });
    const change = (what: string | RegExp) =>
        history.getByRole('listitem').filter({ has: page.locator('strong', { hasText: what }) });
    await expect(change('archive-share: Assessed')).toContainText(/Availability:\s*—.*Normal/);
    // the link's account is named, not shown as its id
    await expect(change('archive-web → Document Archive/archive-share:smb (reads): Link added')).toContainText(
        /Account:\s*—.*svc-archive-web/,
    );
    await expect(page.getByRole('region', { name: 'History' })).not.toContainText('Something went wrong');

    // the other end of a connection links to its system's page
    await page.locator('.connections').getByRole('link', { name: 'ERP/erp-batch' }).click();
    await expect(page.getByRole('heading', { name: 'ERP', level: 1 })).toBeVisible();
    // a link of another system's component that uses ERP is in ERP's history, its account named
    await expect(
        page
            .getByRole('list', { name: 'History' })
            .getByRole('listitem')
            .filter({ has: page.locator('strong', { hasText: 'reporting-etl → ERP/erp-db:sql (reads): Link added' }) }),
    ).toContainText(/Account:\s*—.*svc-reporting-etl/);
});

test('what needs a component, and what it needs: from its system to the map, the URL kept (V3, ADR-005 M5)', async ({
    page,
}) => {
    await page.goto('/#/map');
    await pick(page, 'Document Archive');
    await page.getByRole('group', { name: 'Selected box' }).getByRole('link', { name: 'Open its page' }).click();
    await page.getByRole('link', { name: 'What needs archive-share, on the map' }).click();
    await expect(page).toHaveURL(/\?isolate=[^&]+&follow=neededBy&hops=all#\/map$/);
    const status = page.getByText(/^\d+ systems, \d+ components, \d+ arrows/);
    await expect(status).toContainText('isolated: archive-share and what needs it within any number of links');
    const map = page.getByRole('application', { name: 'Landscape map' });
    const names = async (): Promise<string[]> =>
        (await map.locator('g.component text.name').allTextContents()).map((s) => s.trim()).sort();
    // what reads or mounts the share, and transitively what needs those
    const neededBy = await names();
    expect(neededBy).toContain('archive-share');
    expect(neededBy).toContain('archive-web');
    expect(neededBy).toContain('erp-batch');
    // the URL keeps it: a reload shows the same
    await page.reload();
    await expect(status).toContainText('what needs it within any number of links');
    expect(await names()).toEqual(neededBy);

    const selection = page.getByRole('group', { name: 'Selected box' });
    await selection.getByLabel('Follow').selectOption('needs');
    await selection.getByRole('button', { name: 'Isolate' }).click();
    await expect(status).toContainText('isolated: archive-share and what it needs within any number of links');
    // a share needs nothing
    expect(await names()).toEqual(['archive-share']);

    await page.getByRole('button', { name: 'Show everything' }).click();
    await expect(page).toHaveURL(/\/#\/map$/);
    await expect(map.locator('g.system')).toHaveCount(15);
});

test('lists link to the detail', async ({ page }) => {
    await page.goto('/#/systems');
    await page.getByRole('link', { name: 'Legacy Intranet' }).click();
    await expect(page.getByRole('heading', { name: 'Legacy Intranet', level: 1 })).toBeVisible();
    // a lifecycle step has no fields, and is in the history all the same (Tarol-Net 0.1.0-preview.13)
    await expect(
        page.getByRole('list', { name: 'History' }).locator('strong', { hasText: /^Legacy Intranet: Retired$/ }),
    ).toHaveCount(1);
});

test('a system in sunset is not retired while a component of it is active (D-21)', async ({ page }) => {
    await page.goto('/#/systems');
    await page.getByRole('link', { name: 'Document Archive' }).click();
    await expect(page.getByRole('heading', { name: 'Document Archive', level: 1 })).toBeVisible();
    await page.getByRole('button', { name: 'Actions' }).click();
    await page.getByRole('menuitem', { name: 'Retire system' }).click();
    const form = page.getByRole('dialog', { name: 'Retire system' });
    await form.getByRole('button', { name: 'Retire system' }).click();
    await expect(form).toContainText('Components of the system are still active; decommission them first.');
    await expect(page.getByText('Sunset', { exact: true }).first()).toBeVisible();
});

test("a system's page changes it through the model's form; a component's page is the generated detail", async ({
    page,
}) => {
    await page.goto('/#/systems');
    await page.getByRole('link', { name: 'Reporting', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Reporting', level: 1 })).toBeVisible();
    await page.getByRole('button', { name: 'Actions' }).click();
    await page.getByRole('menuitem', { name: 'Describe system' }).click();
    const form = page.getByRole('dialog', { name: 'Describe system' });
    await form.getByLabel('Description').fill('Monthly figures for the board');
    await form.getByRole('button', { name: 'Describe system' }).click();
    await expect(form).toBeHidden();
    await expect(page.getByRole('paragraph').filter({ hasText: 'Monthly figures for the board' })).toBeVisible();
    // the history shows the change (read-after-write: the form waits for the reads)
    await expect(page.getByRole('list', { name: 'History' })).toContainText('Monthly figures for the board');

    await page.goto('/#/components');
    await page.getByRole('link', { name: 'shop-db', exact: true }).click();
    await expect(page).toHaveURL(/#\/components\/[0-9a-f-]{36}$/);
    await expect(page.getByRole('heading', { name: 'shop-db', level: 1 })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Actions' })).toBeVisible();
    // its frameworks as a table, each framework by name and linked, not by id (tarol-components' RecordTable)
    const frameworks = page.getByRole('definition').getByRole('table');
    await expect(frameworks.getByRole('row').nth(1)).toHaveText(/PostgreSQL\s*16/);
    await expect(frameworks.getByRole('link', { name: 'PostgreSQL', exact: true })).toHaveAttribute(
        'href',
        /#\/frameworks\/[0-9a-f-]{36}$/,
    );
});

test('a link is added at an interface of its target, chosen by its component and what it offers', async ({ page }) => {
    await page.goto('/#/components/links');
    await page.getByRole('button', { name: 'Add link' }).click();
    const form = page.getByRole('dialog', { name: 'Add link' });
    await form.getByRole('combobox', { name: 'Source component' }).fill('shop-search');
    await form.getByRole('option', { name: 'shop-search', exact: true }).click();
    await form
        .getByRole('combobox', { name: 'Interface' })
        .selectOption({ label: 'Webshop/shop-db:sql · PostgreSQL 5432/TCP' });
    // the target is the interface's component (the model takes it from the interface): no field for it
    await expect(form.getByLabel('Target')).toHaveCount(0);
    await form.getByRole('combobox', { name: 'Kind' }).selectOption({ label: 'reads' });
    await form.getByRole('button', { name: 'Add link' }).click();
    await expect(form).toBeHidden();

    await page.goto('/#/systems');
    await page.getByRole('link', { name: 'Webshop', exact: true }).click();
    const db = page.locator('.connections section', { has: page.getByRole('heading', { name: 'shop-db' }) });
    await expect(db.getByRole('listitem').filter({ hasText: 'Webshop/shop-search' })).toHaveText(
        '← Webshop/shop-search reads sql',
    );
});

test("a detail lists the rows that refer to it: a component's links both ways and interfaces, a framework's users", async ({
    page,
}) => {
    // the model's related lists (D-45): the server lists filtered by the column that holds this record
    const related = (name: string) =>
        page.locator('.t-related', { has: page.getByRole('heading', { name, exact: true, level: 2 }) });
    const rowsOf = (name: string) => related(name).locator('tbody tr');

    await page.goto('/#/components');
    await page.getByRole('link', { name: 'shop-db', exact: true }).click();
    await expect(rowsOf('Interfaces')).toHaveCount(1);
    await expect(rowsOf('Interfaces')).toContainText('PostgreSQL');
    await expect(rowsOf('Needs')).toHaveCount(0);
    // what needs it: the Links list by its second reference column (D-49), each heading its own
    // (by the source's name: shop-accounts' row names the account svc-shop-api)
    await expect(rowsOf('Needed by').filter({ has: page.getByText('shop-api', { exact: true }) })).toHaveCount(1);
    // and per interface
    await related('Interfaces').getByRole('link', { name: 'sql', exact: true }).click();
    await expect(rowsOf('Links to it').filter({ has: page.getByText('shop-api', { exact: true }) })).toHaveCount(1);

    // a framework's users, whatever the major (the Components list's derived usesFrameworks)
    await page.goBack();
    await page.getByRole('definition').getByRole('link', { name: 'PostgreSQL', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'PostgreSQL', level: 1 })).toBeVisible();
    await expect(rowsOf('Used by')).toHaveCount(5);

    // an account's links, a vendor's systems and components
    await page.goto('/#/accounts');
    await page.getByRole('link', { name: 'svc-shop-api', exact: true }).click();
    // shop-api's two links and shop-accounts' one
    await expect(rowsOf('Used by links')).toHaveCount(3);
    await page.goto('/#/vendors');
    await page.getByRole('link', { name: 'Nordwerk Software', exact: true }).click();
    await expect(rowsOf('Makes or provides').filter({ hasText: 'ERP' })).toHaveCount(1);
    await expect(rowsOf('Supports')).toHaveCount(0);
    await page.goto('/#/vendors');
    await page.getByRole('link', { name: 'Rhein IT Services', exact: true }).click();
    // the Systems list by supportBy, a list of references
    await expect(rowsOf('Supports')).toHaveCount(3);
    await expect(rowsOf('Makes or provides')).toHaveCount(0);
    await page.goto('/#/vendors');
    await page.getByRole('link', { name: 'Payflow', exact: true }).click();
    await expect(rowsOf('Components').filter({ hasText: 'payflow' })).toHaveCount(1);
});

test("a component's framework is dropped from its row (the model's row command)", async ({ page }) => {
    await page.goto('/#/components');
    await page.getByRole('link', { name: 'shop-search', exact: true }).click();
    const frameworks = page.getByRole('definition').getByRole('table');
    await expect(frameworks.getByRole('row')).toHaveCount(2);
    // the command is on the row, not in the menu
    await page.getByRole('button', { name: 'Actions' }).click();
    await expect(page.getByRole('menuitem', { name: 'Drop framework' })).toHaveCount(0);
    await page.keyboard.press('Escape');

    await frameworks.getByRole('button', { name: 'Drop framework' }).click();
    const form = page.getByRole('dialog', { name: 'Drop framework' });
    // the row fills the framework and the major: nothing to choose
    await expect(form.getByRole('combobox')).toHaveCount(0);
    await expect(form.getByRole('textbox')).toHaveCount(0);
    await form.getByRole('button', { name: 'Drop framework' }).click();
    await expect(form).toBeHidden();
    await expect(frameworks).toHaveCount(0);
});

test("a major's support end is set from its row", async ({ page }) => {
    await page.goto('/#/frameworks');
    await page.getByRole('link', { name: 'Angular', exact: true }).first().click();
    await expect(page.getByRole('heading', { name: 'Angular', level: 1 })).toBeVisible();
    const majors = page.getByRole('definition').getByRole('table');
    const row = majors.getByRole('row').filter({ has: page.getByRole('cell', { name: '20', exact: true }) });
    await row.getByRole('button', { name: 'Set end of support' }).click();
    const form = page.getByRole('dialog', { name: 'Set end of support' });
    // the row fills the version: only the date is asked
    await expect(form.getByLabel('Major')).toHaveCount(0);
    await form.getByLabel('End of support').fill('2027-05-31');
    await form.getByRole('button', { name: 'Set end of support' }).click();
    await expect(form).toBeHidden();
    await expect(row).toContainText('2027');
    await expect(row.getByRole('button', { name: 'Remove major' })).toBeVisible();
});

test("a change form's pickers name the values it starts from; a list's entries follow its label", async ({ page }) => {
    await page.goto('/#/systems');
    await page.getByRole('link', { name: 'ERP', exact: true }).click();
    await page.getByRole('button', { name: 'Actions' }).click();
    await page.getByRole('menuitem', { name: 'Set system vendors' }).click();
    const form = page.getByRole('dialog', { name: 'Set system vendors' });
    // the system's vendor, set before the picker's list arrived, is named in the box (Tarol-Svelte 11)
    await expect(form.getByRole('combobox', { name: 'Vendor' })).toHaveValue('Nordwerk Software');
    // a list of references may be empty: not required; its chosen entries come after the label and the box
    const support = form.getByRole('combobox', { name: /^Support by/ });
    await expect(support).toHaveAccessibleName('Support by');
    await expect(support).toHaveValue('');
    const entries = form.getByRole('list', { name: 'Support by' });
    await expect(entries.getByRole('listitem')).toHaveCount(1);
    await expect(entries.getByRole('listitem')).toContainText('Rhein IT Services');
    const [box, chip] = await Promise.all([support.boundingBox(), entries.boundingBox()]);
    expect(chip?.y ?? 0).toBeGreaterThan(box?.y ?? Infinity);
});

test("a generated detail is headed by its view's title (D-52): a certificate by its subject, an account by its name", async ({
    page,
}) => {
    await page.goto('/#/certificates');
    await page.getByRole('link', { name: 'shop.example.com', exact: true }).click();
    await expect(page).toHaveURL(/#\/certificates\/[0-9a-f-]{36}$/);
    await expect(page.getByRole('heading', { name: 'shop.example.com', level: 1 })).toBeVisible();

    await page.goto('/#/accounts');
    await page.getByRole('link', { name: 'svc-shop-api', exact: true }).click();
    await expect(page).toHaveURL(/#\/accounts\/[0-9a-f-]{36}$/);
    await expect(page.getByRole('heading', { name: 'svc-shop-api', level: 1 })).toBeVisible();
});

test('global search finds an item by its name and opens its page (D-54)', async ({ page }) => {
    await page.goto('/#/map');
    const find = page.getByRole('combobox', { name: 'Find' });
    await find.fill('shop-db');
    await page.getByRole('option', { name: /^shop-db · Component/ }).click();
    await expect(page).toHaveURL(/#\/components\/[0-9a-f-]{36}$/);
    await expect(page.getByRole('heading', { name: 'shop-db', level: 1 })).toBeVisible();

    // a system opens the catalogue's own page
    await find.fill('webshop');
    const hits = page.locator(`#${await find.getAttribute('aria-controls')}`).getByRole('option');
    await expect(hits).toHaveText([/^Webshop · System/, /^Webshop Test · System/, /^svc-webshop · Account/]);
    await page.getByRole('option', { name: /^Webshop · System/ }).click();
    await expect(page).toHaveURL(/#\/systems\/[0-9a-f-]{36}$/);
    await expect(page.getByRole('heading', { name: 'Webshop', level: 1 })).toBeVisible();
});

test('a generated page writes dates as the lists do (S-13): yyyy-mm-dd', async ({ page }) => {
    await page.goto('/#/certificates');
    await expect(page.getByRole('row', { name: /shop\.example\.com/ })).toContainText('2027-01-20');
    await page.getByRole('link', { name: 'shop.example.com', exact: true }).click();
    await expect(page.getByRole('definition').filter({ hasText: /^2027-01-20$/ })).toBeVisible();
});

test('the menu closes to its icons and opens again (S-8)', async ({ page }) => {
    await page.goto('/#/map');
    const toggle = page.getByRole('button', { name: 'Menu' });
    const map = page.getByRole('link', { name: 'Landscape map' });
    await expect(map.locator('.t-nav-label')).not.toHaveCSS('width', '1px');
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    // closed, the app's own entries keep their icon and their name (visually hidden), as the model's screens do
    await expect(map.locator('.t-nav-label')).toHaveCSS('width', '1px');
    await expect(page.getByRole('link', { name: 'Systems', exact: true }).locator('.t-nav-label')).toHaveCSS(
        'width',
        '1px',
    );
    await map.click();
    await expect(page).toHaveURL(/#\/map$/);
    await toggle.click();
    await expect(map.locator('.t-nav-label')).not.toHaveCSS('width', '1px');
});

test('show on map: the map dims the systems no row of the list stands on (ADR-005 M2)', async ({ page }) => {
    await page.goto('/#/systems');
    await choose(page, 'Availability', 'Very high');
    await expect(page.getByText('3 of 15')).toBeVisible();
    await page.getByRole('link', { name: 'Show on map' }).click();

    const map = page.getByRole('figure', { name: 'Landscape map' });
    await expect(highlight(page)).toContainText('Systems shows (3 of 15)');
    const lit = map.locator('g.system:not(.dim)');
    await expect(lit).toHaveCount(3);
    // a long name is cut to the box's width ("Production line 3 (SCAD…")
    const titles = (await lit.locator('.title').allTextContents()).sort();
    expect(titles[0]).toBe('Integration Platform');
    expect(titles[1]).toMatch(/^Production line 3/);
    expect(titles[2]).toBe('Webshop');

    // the list: as many systems lit as its rows stand on (keptRows repeats ListScreen's rule)
    await page.goto('/?list=components&kind=Database&show=map#/map');
    await expect(highlight(page)).toContainText('Components shows');
    const status = (await highlight(page).textContent()) ?? '';
    await page.goto('/?list=components&kind=Database#/components');
    await page.locator('table[role=grid] tbody tr').first().waitFor(); // the rows, not the table before they load
    const systems = new Set(await column(page, 1));
    expect(status).toContain(`(${systems.size} of 15)`);

    await page.goto('/?list=components&kind=Database&show=map#/map');
    await page.getByRole('button', { name: 'Show all' }).click();
    await expect(highlight(page)).toHaveCount(0);
    await expect(map.locator('g.dim')).toHaveCount(0);
    await expect(page).toHaveURL(/\?list=components&kind=Database#\/map$/);
});
