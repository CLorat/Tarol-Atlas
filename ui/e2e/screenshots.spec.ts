// Pictures of the pages, in test-results/screenshots; never committed (D-142). CI takes them on every run and keeps them as
// its artifact `screenshots`; here they are taken when asked: `SCREENSHOTS=1 pnpm e2e screenshots`.
import { join } from 'node:path';
import { expect, test } from '@playwright/test';

const out = join(import.meta.dirname, '..', 'test-results', 'screenshots');

test.skip(!process.env['SCREENSHOTS'], 'set SCREENSHOTS=1 to take the screenshots');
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
    await expect(page.getByRole('tab', { name: /^Technical systems \(/ })).toBeVisible();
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

// D-121: the interfaces as a table; a refused cell, a stale row and pasted rows (the edits are discarded or harmless)
test('interface table', async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 1000 });
    await page.goto('/#/interfaces');
    await expect(page.getByRole('link', { name: 'Edit as table' })).toBeVisible();
    await page.screenshot({
        path: join(out, 'table-interfaces-link.png'),
        clip: { x: 224, y: 46, width: 900, height: 200 },
    });
    await page.goto('/#/interfaces/table');
    const row = 'Driver app to TMS';
    await page.getByRole('button', { name: `How, ${row}: Automatic` }).focus();
    await page.keyboard.press('Enter');
    await page.getByRole('combobox', { name: `How, ${row}` }).selectOption('Email');
    await page.keyboard.press('Enter');
    await expect(page.getByText('A manual interface names who carries it out')).toBeVisible();
    await page.screenshot({ path: join(out, 'table-interfaces-refused.png') });
    // someone else renames the next row while its protocol is open
    const other = 'GDP reports to the share';
    await page.getByRole('button', { name: `Protocol, ${other}: SMB 3` }).focus();
    await page.keyboard.press('Enter');
    const list = (await (await page.request.get('/api/interfaces?limit=200')).json()) as {
        items: { id: string; name: string }[];
    };
    const id = list.items.find((i) => i.name === other)?.id ?? '';
    await page.request.post(`/api/interfaces/${id}/rename-interface`, {
        data: { name: 'GDP reports to the file share' },
    });
    await page.getByRole('textbox', { name: `Protocol, ${other}` }).fill('SMB 3.1.1');
    await page.keyboard.press('Enter');
    await expect(page.getByText('Someone else changed it while you edited'))
        .toBeVisible()
        .catch(() => undefined);
    await page.screenshot({ path: join(out, 'table-interfaces-stale.png') });
    // two rows pasted from a spreadsheet into a new row
    await page.getByRole('button', { name: 'Add a row' }).click();
    await page.evaluate((text) => {
        const dt = new DataTransfer();
        dt.setData('text/plain', text);
        document.activeElement?.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true }));
    }, 'Scale weights to TMS\tAutomatic\tPallet scale dock 1\tTMS core\tHTTPS\t443/tcp\tWeights for the tour\tWeights\t\t\t\tTransport\nOrders to carrier\tE-mail\tTMS core\tExternal: Carrier portal\t\t\tTour orders to the carrier\tOrders and tours\tTransport\t\t\tTransport\n');
    await expect(page.getByText('A manual interface says how often it is carried out.')).toBeVisible();
    await expect(page.getByText('14 rows')).toBeVisible();
    await page.getByRole('button', { name: 'Add a row' }).scrollIntoViewIfNeeded();
    await page.screenshot({ path: join(out, 'table-interfaces-paste.png') });
});

// D-122: retiring from the row's menu asks first (cancelled here, so nothing changes)
test('interface table retire', async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 1000 });
    await page.goto('/#/interfaces/table');
    const row = 'WMS to label printer';
    await page.getByRole('button', { name: new RegExp(`^(Actions|Saved · open) ?: ${row}$`) }).click();
    await page.getByRole('menuitem', { name: 'Retire…' }).click();
    await expect(page.getByRole('dialog', { name: `Retire ${row}?` })).toBeVisible();
    await page.screenshot({ path: join(out, 'table-interfaces-retire.png') });
    await page.getByRole('button', { name: 'Cancel' }).click();
});

// D-123: the applications as a table, the hosts cell open
test('application table', async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 1000 });
    await page.goto('/#/applications/table');
    await page.getByRole('button', { name: /^Runs on, TMS core:/ }).click();
    await expect(page.getByRole('checkbox', { name: 'tms-app-01' })).toBeVisible();
    await page.screenshot({ path: join(out, 'table-applications.png') });
    await page.keyboard.press('Escape');
});

// D-124: the data categories as a table; a special category without personal data refused at its cell (then discarded)
test('data category table', async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 1000 });
    const list = (await (await page.request.get('/api/data-categories?limit=200')).json()) as {
        items: { name: string; personal: boolean }[];
    };
    const plain = list.items.find((c) => !c.personal)?.name ?? '';
    await page.goto('/#/data-categories/table');
    await page.getByRole('button', { name: `Special category (Art. 9), ${plain}: No` }).click();
    await page.getByRole('checkbox', { name: `Special category (Art. 9), ${plain}` }).check();
    await page.keyboard.press('Enter');
    await expect(page.getByText('A special category (Art. 9) is personal data.')).toBeVisible();
    await page.screenshot({ path: join(out, 'table-data-categories.png') });
    await page.getByRole('button', { name: `Not saved : ${plain}` }).click();
    await page.getByRole('menuitem', { name: 'Discard my changes' }).click();
});

// D-125: the firewall rules as a table; a pasted row naming no zone or segment keeps its reason (then discarded)
test('firewall rule table', async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 1000 });
    await page.goto('/#/firewall-rules/table');
    await page.getByRole('button', { name: 'Add a row' }).click();
    await page.evaluate((text) => {
        const dt = new DataTransfer();
        dt.setData('text/plain', text);
        document.activeElement?.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true }));
    }, 'Lab access\tham-fw-01\tDeny\tAny\tThe lab\t\t\t');
    await expect(page.getByText('Write Any, Outside, or the name of a zone or a segment.')).toBeVisible();
    await page.screenshot({ path: join(out, 'table-firewall-rules.png') });
    await page.getByRole('button', { name: 'Not saved : Lab access' }).click();
    await page.getByRole('menuitem', { name: 'Discard my changes' }).click();
});

// D-126: the devices as a table
test('device table', async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 1000 });
    await page.goto('/#/devices/table');
    await expect(page.getByRole('heading', { name: 'Devices as a table' })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Name, Pallet scale dock 1:/ })).toBeVisible();
    await page.screenshot({ path: join(out, 'table-devices.png') });
});

// D-127: the hosts as a table
test('host table', async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 1000 });
    await page.goto('/#/hosts/table');
    await expect(page.getByRole('button', { name: /^Host name, tms-app-01:/ })).toBeVisible();
    await page.screenshot({ path: join(out, 'table-hosts.png') });
});

// D-132: a detail page with its item's change history beside the fields
test('a host with its change history', async ({ page }) => {
    await page.goto('/#/hosts');
    await page.getByRole('link', { name: 'ham-esx-01', exact: true }).first().click();
    const history = page.getByRole('list', { name: 'Change history' });
    await expect(history.locator('> li', { hasText: 'Type set' })).toContainText('Physical server');
    await expect(history.locator('> li', { hasText: 'Dependencies assigned' })).toContainText('ham-san-01');
    await page.screenshot({ path: join(out, 'history.png'), fullPage: true });
});
