import { expect, test, type Page } from '@playwright/test';

// D-20 … D-22 and D-26 on the seeded fictional company: 5 site categories, 12 space types, 23 spaces (HAM-2 divided into halls with cold
// stores and a high-value cage inside), 19 + 3 space needs, 5 system types, 17 technical systems (5 of them parts of larger ones) and 26 system needs, 6 devices, 6 applications, 5 data stores and 13 interfaces carrying 7 data categories (D-27), two of them manual to an external system (D-79), 6 operating systems and 13 hosts, a virtualization cluster and its vCenter's appliance among them (D-28, D-70, D-72); requirements on spaces, systems and their types. The tests run in order on one server.
const rows = (page: Page) => page.locator('table[role=grid] tbody tr:not([aria-hidden])');
const row = (page: Page, name: string) => rows(page).filter({ has: page.getByRole('link', { name, exact: true }) });
// A space's row also links its site, parent and type, so open it by its own link.
// A system's row also links the system it is part of (D-26), so find it by its first cell; so is a space's with spaces inside.
const systemRow = (page: Page, name: string) =>
    rows(page).filter({ has: page.locator('td').first().getByRole('link', { name, exact: true }) });
const open = (page: Page, name: string) =>
    page
        .locator('a[href^="#/spaces/"]', { hasText: new RegExp(`^${name}$`) })
        .first()
        .click();

test('a site is divided into spaces, and a space into further spaces', async ({ page }) => {
    await page.goto('/#/sites');
    await expect(row(page, 'HAM-2')).toContainText('9');
    await row(page, 'HAM-2').getByRole('link', { name: 'HAM-2', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'HAM-2', level: 1 })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Spaces' })).toContainText('Cold store 1');
    await page.goto('/#/spaces');
    await open(page, 'Hall B');
    await expect(page.getByRole('heading', { name: 'Hall B', level: 1 })).toBeVisible();
    const inside = page.getByRole('region', { name: 'Divided into' });
    await expect(inside).toContainText('Cold store 1');
    await expect(inside).toContainText('High-value cage');
});

test('a space earns the level its needs require, of its kind at the process’s sites too, and of the spaces inside it', async ({
    page,
}) => {
    await page.goto('/#/protection-needs');
    const spaces = page.locator('section', { has: page.getByRole('heading', { name: 'Spaces', level: 2 }) });
    const line = (name: string) =>
        spaces.locator('tbody tr').filter({ has: page.getByRole('link', { name, exact: true }) });
    await expect(line('HR offices')).toContainText('Restricted');
    await expect(line('HR offices')).toContainText('Hiring and qualification');
    await expect(line('Server room')).toContainText('High security');
    // D-23: the cold chain needs a cold room, so every cold room at HAM-2 earns what it requires
    await expect(line('Cold store 1')).toContainText('Restricted');
    await expect(line('Cold store 1')).toContainText('Storage and cold chain (every Cold room)');
    await expect(line('Depot yard')).toContainText('Site operations (every Yard)');
    // the hall earns from the high-value cage inside it
    await expect(line('Hall B')).toContainText('High security');
    await expect(line('Hall B')).toContainText('through Cold store 1, Cold store 2, High-value cage');
});

test('a technical system earns the highest needs of the processes that need it', async ({ page }) => {
    await page.goto('/#/protection-needs');
    const systems = page.locator('section', {
        has: page.getByRole('heading', { name: 'Technical systems', level: 2 }),
    });
    const tms = systems.locator('tbody tr').filter({ has: page.getByRole('link', { name: 'TMS', exact: true }) });
    // D-23: each need sets C, I and A; Dispatch's brings confidentiality High, Line haul's and Dispatch's availability Very
    // high, Dangerous goods transport's integrity Very high
    await expect(tms.locator('td')).toHaveText(['TMS', 'IT system', 'High', 'Very high', 'Very high', /Line haul/]);
    await page.goto('/#/technical-systems');
    await expect(systemRow(page, 'TMS')).toContainText('4');
});

test('a technical system a process needs is not retired', async ({ page }) => {
    await page.goto('/#/technical-systems');
    await row(page, 'ERP').getByRole('link', { name: 'ERP', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'ERP', level: 1 })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Needed by' })).toContainText('Carrier procurement');
    await page.getByRole('button', { name: 'Actions' }).click();
    await page.getByRole('menuitem', { name: 'Retire' }).click();
    const dialog = page.getByRole('dialog', { name: 'Retire' });
    await dialog.getByRole('button', { name: 'Retire' }).click();
    await expect(dialog).toContainText('still needs the technical system');
});

test('a process shows the spaces it needs, and a space the processes that need it', async ({ page }) => {
    await page.goto('/#/processes');
    await page.getByRole('link', { name: 'Storage and cold chain', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Storage and cold chain', level: 1 })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Spaces it needs' })).toContainText('High-value cage');
    await expect(page.getByRole('region', { name: 'Kinds of space it needs' })).toContainText('Cold room');
    await page.goto('/#/spaces');
    await open(page, 'Cross-dock hall');
    const neededBy = page.getByRole('region', { name: 'Needed by' });
    await expect(neededBy).toContainText('Line haul');
    await expect(neededBy).toContainText('Regional distribution');
});

test('the site categories and space types are configured as data', async ({ page }) => {
    await page.goto('/#/site-categories');
    await expect(rows(page)).toHaveCount(5);
    await expect(row(page, 'Office')).toContainText('4');
    await page.goto('/#/space-types');
    await page.getByRole('button', { name: 'Add a space type' }).click();
    const dialog = page.getByRole('dialog', { name: 'Add a space type' });
    await dialog.getByRole('textbox', { name: /^Name/ }).fill('Battery charging room');
    await dialog.getByRole('combobox', { name: /^Fixed or mobile/ }).selectOption({ label: 'Fixed' });
    await dialog.getByRole('button', { name: 'Add a space type' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole('heading', { name: 'Battery charging room', level: 1 })).toBeVisible();
    await page.goto('/#/space-types');
    await expect(rows(page)).toHaveCount(18);
    await expect(row(page, 'Reefer trailer')).toContainText('Mobile');
});

test('a space divided into active spaces is not retired', async ({ page }) => {
    await page.goto('/#/spaces');
    await open(page, 'Hall B');
    await page.getByRole('button', { name: 'Actions' }).click();
    await page.getByRole('menuitem', { name: 'Retire' }).click();
    const dialog = page.getByRole('dialog', { name: 'Retire' });
    await dialog.getByRole('button', { name: 'Retire' }).click();
    await expect(dialog).toContainText('still divided into active spaces');
});

test('only systems relevant to ISO 27001 earn C, I and A, and systems are typed as data (D-42)', async ({ page }) => {
    await page.goto('/#/protection-needs');
    const systems = page.locator('section', {
        has: page.getByRole('heading', { name: 'Technical systems', level: 2 }),
    });
    const line = (name: string) =>
        systems.locator('tbody tr').filter({ has: page.getByRole('link', { name, exact: true }) });
    // refrigeration isn't relevant by its type; the monitoring is, switched on for its cold-chain records
    await expect(line('Temperature monitoring')).toContainText('Refrigeration');
    await expect(line('Temperature monitoring')).toContainText('Very high');
    await expect(line('S.KO reefer technology')).toContainText('Vehicle technology');
    await expect(line('Cold store refrigeration')).toHaveCount(0);
    await page.goto('/#/technical-systems');
    await expect(systemRow(page, 'Cold store refrigeration')).not.toContainText('High');
    await page.goto('/#/system-types');
    await expect(rows(page)).toHaveCount(5);
    // D-72: the virtualization platform the vCenter belongs to is the eleventh
    await expect(row(page, 'IT system')).toContainText('11');
});

test('a requirement applies to technical systems, spaces and their types (D-22)', async ({ page }) => {
    // a system type carries the requirements for every system of that type
    await page.goto('/#/system-types');
    await page.getByRole('link', { name: 'Refrigeration', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Refrigeration', level: 1 })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Requirements for every system of this type' })).toContainText(
        'Leak checks on refrigeration systems by certified staff',
    );
    // a system carries its own
    await page.goto('/#/technical-systems');
    await systemRow(page, 'Cold store refrigeration')
        .getByRole('link', { name: 'Cold store refrigeration', exact: true })
        .first()
        .click();
    await expect(page.getByRole('heading', { name: 'Cold store refrigeration', level: 1 })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Requirements' })).toContainText(
        'Qualify and temperature-map storage areas and their equipment',
    );
    // a space and a space type too
    await page.goto('/#/spaces');
    await open(page, 'High-value cage');
    await expect(page.getByRole('region', { name: 'Requirements' })).toContainText(
        'Secure the warehouse for high-value goods',
    );
    await page.goto('/#/space-types');
    await page.getByRole('link', { name: 'Cold room', exact: true }).click();
    await expect(page.getByRole('region', { name: 'Requirements for every space of this type' })).toContainText(
        'Qualify and temperature-map storage areas and their equipment',
    );
});

// D-26: a large technical system consists of parts, and earns what its parts' needs require
test('a large technical system consists of parts and earns their needs', async ({ page }) => {
    await page.goto('/#/technical-systems');
    await expect(systemRow(page, 'Compressor set 1')).toContainText('Cold store refrigeration');
    await systemRow(page, 'Cold store refrigeration')
        .getByRole('link', { name: 'Cold store refrigeration', exact: true })
        .first()
        .click();
    await expect(page.getByRole('heading', { name: 'Cold store refrigeration', level: 1 })).toBeVisible();
    const parts = page.getByRole('region', { name: 'Consists of' });
    await expect(parts).toContainText('Compressor set 1');
    await expect(parts).toContainText('Compressor set 2');
    await expect(parts).toContainText('Refrigeration controller');
    // the on-board units carry the ADR documents: dangerous goods transport needs their integrity very high, and so the
    // telematics they are part of earns it
    await page.goto('/#/protection-needs');
    const systems = page.locator('section', {
        has: page.getByRole('heading', { name: 'Technical systems', level: 2 }),
    });
    const telematics = systems
        .locator('tbody tr')
        .filter({ has: page.getByRole('link', { name: 'Telematics', exact: true }) });
    await expect(telematics.locator('td')).toHaveText([
        'Telematics',
        'IT system',
        'High',
        'Very high',
        'Very high',
        /through On-board units/,
    ]);
});

// D-27: devices, applications and data stores sit in a technical system, and interfaces connect them
test('a technical system holds its components, and interfaces connect them with protocol, ports and data', async ({
    page,
}) => {
    await page.goto('/#/technical-systems');
    await systemRow(page, 'TMS').getByRole('link', { name: 'TMS', exact: true }).first().click();
    await expect(page.getByRole('heading', { name: 'TMS', level: 1 })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Applications' })).toContainText('TMS core');
    await expect(page.getByRole('region', { name: 'Data stores' })).toContainText('TMS database');

    await page.goto('/#/interfaces');
    const scale = row(page, 'Pallet scale to WMS');
    await expect(scale).toContainText('Pallet scale dock 1');
    await expect(scale).toContainText('WMS core');
    await expect(scale).toContainText('Raw TCP (MT-SICS)');
    await expect(scale).toContainText('4305/tcp');
    await expect(scale).toContainText('Weights');

    await page.goto('/#/data-categories');
    await row(page, 'Weights').getByRole('link', { name: 'Weights', exact: true }).first().click();
    await expect(page.getByRole('region', { name: 'Carried by' })).toContainText('Pallet scale to WMS');

    await page.goto('/#/devices');
    await row(page, 'Pallet scale dock 1')
        .getByRole('link', { name: 'Pallet scale dock 1', exact: true })
        .first()
        .click();
    await expect(page.getByRole('region', { name: 'Sends through' })).toContainText('Pallet scale to WMS');
});

// D-28: applications and data stores run on hosts, a host on another host (a cluster, D-70) or in a space; a host earns the protection of
// what runs on it, and its operating system's end of support makes it due
// D-79: a manual interface says how it moves its data, who carries it out and how often; one end may be an external system
test('a manual interface names who carries it out, how often, and the external system at its end', async ({ page }) => {
    await page.goto('/#/interfaces');
    const upload = row(page, 'Proof of delivery to the customer portal');
    await expect(upload).toContainText('Manual file transfer (download, upload)');
    await expect(upload).toContainText('Driver app backend');
    await expect(upload).toContainText('Pharma customer portal');
    await expect(upload).toContainText('Daily');
    await expect(row(page, 'Temperature deviations by e-mail')).toContainText('On demand');
    // an automatic interface stays as it was
    await expect(row(page, 'Pallet scale to WMS')).toContainText('Automatic');
    await upload.getByRole('link', { name: 'Proof of delivery to the customer portal', exact: true }).click();
    await expect(
        page.getByRole('heading', { name: 'Proof of delivery to the customer portal', level: 1 }),
    ).toBeVisible();
    await expect(page.getByRole('main')).toContainText('Transport');
});

test('hosts run applications and data stores, earn their protection and are due at their end of support', async ({
    page,
}) => {
    await page.goto('/#/hosts');
    const vm = row(page, 'tms-app-01');
    await expect(vm).toContainText('Virtual machine');
    await expect(vm).toContainText('Ubuntu 24.04 LTS');
    await vm.getByRole('link', { name: 'tms-app-01', exact: true }).first().click();
    await expect(page.getByRole('heading', { name: 'tms-app-01', level: 1 })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Applications' })).toContainText('TMS core');

    // D-70: the virtual machines run on the cluster, the ESX servers are its members; GLPI's caveat is on its page
    await page.goto('/#/hosts');
    await row(page, 'ham-vsan-01').getByRole('link', { name: 'ham-vsan-01', exact: true }).first().click();
    await expect(page.getByRole('heading', { name: 'ham-vsan-01', level: 1 })).toBeVisible();
    const runs = page.getByRole('region', { name: /^Runs/ });
    await expect(runs).toContainText('tms-app-01');
    await expect(runs).toContainText('tms-db-01');
    const members = page.getByRole('region', { name: /^Members/ });
    await expect(members).toContainText('ham-esx-01');
    await expect(members).toContainText('ham-esx-02');
    await expect(page.getByRole('heading', { name: /knows no HA or vMotion/ })).toBeVisible();
    // D-72: the cluster names its vCenter, and the vCenter's page the clusters it manages
    await expect(page.locator('main')).toContainText('VMware vCenter Server');
    await page.getByRole('link', { name: 'VMware vCenter Server', exact: true }).first().click();
    await expect(page.getByRole('region', { name: 'Manages clusters' })).toContainText('ham-vsan-01');

    await page.goto('/#/hosts');
    await row(page, 'ham-esx-01').getByRole('link', { name: 'ham-esx-01', exact: true }).first().click();
    await expect(page.getByRole('heading', { name: 'ham-esx-01', level: 1 })).toBeVisible();
    await expect(page.locator('main')).toContainText('ham-vsan-01');

    await page.goto('/#/applications');
    await expect(row(page, 'TMS core')).toContainText('tms-app-02');

    // the physical host earns what the virtual machines on it earn from the TMS and the cold chain
    await page.goto('/#/protection-needs');
    const hosts = page.locator('section', { has: page.getByRole('heading', { name: 'Hosts', level: 2 }) });
    const esx = hosts.locator('tbody tr').filter({ has: page.getByRole('link', { name: 'ham-esx-01', exact: true }) });
    await expect(esx.locator('td').nth(1)).toHaveText('Physical server');
    // D-70: an ESX server earns its cluster's, which earns what its virtual machines earn
    await expect(esx.locator('td').last()).toContainText(/through .*ham-vsan-01/);
    await expect(esx.locator('td').nth(4)).not.toHaveText('—');
    const app = hosts.locator('tbody tr').filter({ has: page.getByRole('link', { name: 'tms-app-01', exact: true }) });
    await expect(app.locator('td').last()).toContainText('TMS core (TMS)');

    await page.goto('/#/due');
    await expect(
        page.getByRole('link', { name: /^Upgrade mon-01: support for Windows Server 2012 R2 ended on/ }),
    ).toBeVisible();
    await expect(page.getByRole('link', { name: /wms-db-01: support for Windows Server 2016/ })).toBeVisible();
});

// D-74: infrastructure equipment, what depends on it, and the protection that flows down to the UPS
test('equipment supplies power, network and storage, and earns what depends on it', async ({ page }) => {
    await page.goto('/#/equipment');
    await expect(row(page, 'ham-ups-01')).toContainText('UPS');
    await expect(row(page, 'ham-ups-01')).toContainText('Power');
    await expect(row(page, 'ham-san-01')).toContainText('Storage');
    await row(page, 'ham-core-sw-01').getByRole('link', { name: 'ham-core-sw-01', exact: true }).first().click();
    await expect(page.getByRole('region', { name: 'Hosts that depend on it' })).toContainText('ham-esx-01');
    await page.goto('/#/equipment');
    await row(page, 'ham-ups-01').getByRole('link', { name: 'ham-ups-01', exact: true }).first().click();
    await expect(page.getByRole('region', { name: 'Equipment that depends on it' })).toContainText('ham-pdu-a');

    await page.goto('/#/protection-needs');
    const section = page.locator('section', { has: page.getByRole('heading', { name: 'Equipment', level: 2 }) });
    const ups = section
        .locator('tbody tr')
        .filter({ has: page.getByRole('link', { name: 'ham-ups-01', exact: true }) });
    await expect(ups.locator('td').nth(1)).toHaveText('UPS');
    await expect(ups.locator('td').nth(3)).not.toHaveText('—');
    await expect(ups.locator('td').last()).toContainText(/through .*ham-pdu-a/);
});

// D-75: a redundant pair is named on both partners' pages; the ESX servers use both of each pair, so they are not single-homed
test('redundant pairs show on both partners and leave no single point of failure behind the ESX servers', async ({
    page,
}) => {
    await page.goto('/#/equipment');
    await expect(row(page, 'ham-pdu-a')).toContainText('ham-pdu-b');
    await row(page, 'ham-pdu-b').getByRole('link', { name: 'ham-pdu-b', exact: true }).first().click();
    await expect(page.getByRole('region', { name: 'Redundant partner of' })).toContainText('ham-pdu-a');
    await page.goto('/#/overview');
    const todo = page.getByRole('region', { name: 'To do' });
    await expect(todo).toBeVisible();
    await expect(todo).not.toContainText('ham-esx-01 redundant');
});

// D-76: a rack is a space of a rack type inside the server room; servers and equipment stand in it
test('servers and equipment stand in racks inside the server room', async ({ page }) => {
    await page.goto('/#/space-types');
    // a Bool column reads "Yes" in CI's browser and "true" in another build of Chromium
    await expect(row(page, 'Rack')).toContainText(/Yes|true/);
    await page.goto('/#/equipment');
    await expect(row(page, 'ham-pdu-a')).toContainText('Rack A01');
    await page.goto('/#/hosts');
    await expect(row(page, 'ham-esx-02')).toContainText('Rack A02');
});

// D-73: applications are built on frameworks in a version; a framework in use is due at its end of support
test('frameworks count their applications and are due at their end of support', async ({ page }) => {
    await page.goto('/#/frameworks');
    await expect(row(page, 'Java 21')).toContainText('Java');
    await expect(row(page, 'Java 21')).toContainText('2');
    await row(page, '.NET 8').getByRole('link', { name: '.NET 8', exact: true }).first().click();
    await expect(page.getByRole('region', { name: 'Applications' })).toContainText('TMS core');
    await page.goto('/#/due');
    await expect(
        page.getByRole('link', { name: /^Upgrade what is built on \.NET 8: its support ended on/ }),
    ).toBeVisible();
    await expect(page.getByRole('link', { name: /^Plan the upgrade of what is built on Node\.js 22/ })).toBeVisible();
});

for (const [path, last] of [
    ['technical-systems', 'Availability'],
    ['spaces', 'Needed by'],
    // D-43: what a contract covers is on its page and on each item's, so the contracts list fits
    ['contracts', 'State'],
    ['vendors', 'Contracts'],
    ['hosts', 'State'],
    // D-89: what a process delivers to
    ['processes', 'State'],
] as const)
    test(`the ${path.replace('-', ' ')} list shows every column at 1440 px without scrolling sideways`, async ({
        page,
    }) => {
        await page.goto(`/#/${path}`);
        await expect(rows(page).first()).toBeVisible();
        await expect(page.getByRole('columnheader', { name: last, exact: true })).toBeVisible();
        const scroll = page.locator('.t-table-scroll');
        const { client, width } = await scroll.evaluate((e) => ({ client: e.clientWidth, width: e.scrollWidth }));
        expect(width, 'the table is wider than its frame: a column is cut off at the right').toBeLessThanOrEqual(
            client,
        );
    });

test('a trailer fleet is a mobile space at its home site, and the systems in it count one per trailer (D-42)', async ({
    page,
}) => {
    await page.goto('/#/spaces');
    const fleet = systemRow(page, 'S.KO reefer trailers');
    await expect(fleet).toContainText('HAM-W');
    await expect(fleet).toContainText('Mobile');
    await expect(fleet).toContainText('40');
    await open(page, 'S.KO reefer trailers');
    await expect(page.getByRole('heading', { name: 'S.KO reefer trailers', level: 1 })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Divided into' })).toContainText('Reefer compartment');
    const contains = page.getByRole('region', { name: 'Contains systems' });
    // the trailers are the garage's; the telematics unit in them stays IT's
    await expect(contains.locator('tr', { hasText: 'S.KO reefer technology' })).toContainText('Fleet garage');
    await expect(contains.locator('tr', { hasText: 'Trailer telematics unit' })).toContainText('IT');
    await expect(page.getByRole('region', { name: 'Needed by' })).toContainText('Line haul');
    // TAPA TSR and GDP apply to every reefer trailer through its type
    await page.goto('/#/space-types');
    await page.getByRole('link', { name: 'Reefer trailer', exact: true }).click();
    const typeRequirements = page.getByRole('region', { name: 'Requirements for every space of this type' });
    await expect(typeRequirements).toContainText('Secure high-value transports');
    await expect(typeRequirements).toContainText('Qualified temperature-controlled vehicles with calibrated recorders');
    // a system stands for a kind, never a unit: 250 laptops are one record
    await page.goto('/#/technical-systems');
    await systemRow(page, 'Standard client laptop')
        .getByRole('link', { name: 'Standard client laptop', exact: true })
        .click();
    await expect(page.getByRole('heading', { name: 'Standard client laptop', level: 1 })).toBeVisible();
    // the fields, not the change history beside them (D-132), which holds the same values
    await expect(page.locator('.t-detail-main').getByText('250', { exact: true })).toBeVisible();
});

// D-88: a page shows what refers to it, not only what it refers to
test('a rack shows the hosts and equipment in it, a space the devices in it and the roles that may enter', async ({
    page,
}) => {
    await page.goto('/#/spaces');
    await open(page, 'Rack A01');
    await expect(page.getByRole('region', { name: 'Hosts in it' })).toContainText('ham-esx-01');
    const equipment = page.getByRole('region', { name: 'Equipment in it' });
    await expect(equipment).toContainText('ham-pdu-a');
    await expect(equipment).toContainText('ham-ups-01');
    // the UPS, PDU A and core switch 1; PDU B in Rack A02 shows only as PDU A's redundant partner
    await expect(equipment.locator('tbody tr:not([aria-hidden])')).toHaveCount(3);
    await page.goto('/#/spaces');
    await open(page, 'Loading docks');
    await expect(page.getByRole('region', { name: 'Devices in it' })).toContainText('Pallet scale dock 1');
    await page.goto('/#/spaces');
    await open(page, 'Hall B');
    await expect(page.getByRole('region', { name: 'Roles that may enter' })).toContainText('Warehouse operative');
    await page.goto('/#/applications');
    await page.getByRole('link', { name: 'Monitoring server', exact: true }).first().click();
    const roles = page.getByRole('region', { name: 'Roles with access' });
    await expect(roles).toContainText('Service desk agent');
    await expect(roles).toContainText('Head of IT');
});
