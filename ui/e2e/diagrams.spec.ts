import { expect, test, type Page } from '@playwright/test';

// D-103 on the seeded company: the process landscape as a graph (option A) and one process in focus (option C).
const canvas = (page: Page) => page.getByRole('application', { name: 'Process landscape diagram' });
const node = (page: Page, name: string) =>
    page.locator('[data-node]').filter({ has: page.locator('.title', { hasText: new RegExp(`^${name}$`) }) });

test('the landscape draws the processes in lanes with their flows as pins and the outside on both sides', async ({
    page,
}) => {
    await page.goto('/#/diagrams/processes');
    await expect(canvas(page)).toBeVisible();
    for (const lane of ['Management', 'Warehousing', 'Transport', 'HR'])
        await expect(page.getByRole('button', { name: lane, exact: true })).toBeVisible();
    await expect(node(page, 'Dispatch')).toContainText('Transport orders');
    await expect(node(page, 'Dispatch')).toContainText('Tour plans');
    await expect(node(page, 'Retail customers').first()).toBeVisible();
    await expect(node(page, 'Hiring and qualification')).toContainText('hands over to 5');
    // Warehousing's processes are left of Transport's: the goods go from the warehouse to the trucks
    const inbound = await node(page, 'Inbound goods').boundingBox();
    const regional = await node(page, 'Regional distribution').boundingBox();
    expect(inbound!.x).toBeLessThan(regional!.x);
});

test('picking a process lights up its chain, greys out the rest and shows its details', async ({ page }) => {
    await page.goto('/#/diagrams/processes');
    await node(page, 'Dispatch').click();
    const details = page.getByRole('region', { name: 'Details' });
    await expect(details).toContainText('Dispatch');
    await expect(details).toContainText('Line haul, Regional distribution');
    await expect(node(page, 'Management system')).toHaveClass(/dim/);
    await expect(node(page, 'Line haul')).not.toHaveClass(/dim/);
    await expect(node(page, 'Hiring and qualification')).not.toHaveClass(/dim/);
    await page.keyboard.press('Escape');
    await expect(details).toBeHidden();
    await expect(node(page, 'Management system')).not.toHaveClass(/dim/);
    await node(page, 'Line haul').click();
    await details.getByRole('button', { name: 'Close the details' }).click();
    await expect(details).toBeHidden();
});

test('zoom, fit, search and the keyboard move around the canvas', async ({ page }) => {
    await page.goto('/#/diagrams/processes');
    const zoom = async () => Number(await canvas(page).getAttribute('data-zoom'));
    const start = await zoom();
    await page.getByRole('button', { name: 'Zoom in' }).click();
    expect(await zoom()).toBeGreaterThan(start);
    await page.getByRole('button', { name: 'Fit' }).click();
    expect(await zoom()).toBeLessThan(start);
    await canvas(page).focus();
    await page.keyboard.press('+');
    expect(await zoom()).toBeGreaterThan(0);
    const find = page.getByPlaceholder('Find a node');
    await find.fill('Line haul');
    await find.press('Enter');
    await expect(page.getByRole('region', { name: 'Details' })).toContainText('Line haul');
    await expect(node(page, 'Line haul')).toBeFocused();
    // Enter on a node opens its page
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { name: 'Line haul', level: 1 })).toBeVisible();
});

test('a collapsed lane becomes one node, its edges end there', async ({ page }) => {
    await page.goto('/#/diagrams/processes');
    await page.getByRole('button', { name: 'Transport', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Transport', exact: true })).toHaveAttribute(
        'aria-expanded',
        'false',
    );
    await expect(node(page, 'Dispatch')).toHaveCount(0);
    await expect(node(page, 'Processes: 4')).toBeVisible();
});

test('as a list, the same handovers and flows as a table', async ({ page }) => {
    await page.goto('/#/diagrams/processes');
    await page.getByRole('button', { name: 'As list' }).click();
    const table = page.getByRole('table', { name: 'Handovers and flows' });
    await expect(table.getByRole('row').filter({ hasText: 'Transport orders' })).toContainText('Retail customers');
    await expect(table.getByRole('row').filter({ hasText: 'Tour plans' })).toContainText('recorded on one side');
});

test('one process in focus: what it receives and delivers, each level with its pin; an edge shows its details', async ({
    page,
}) => {
    await page.goto('/#/diagrams/processes');
    await node(page, 'Dispatch').click();
    await page.getByRole('region', { name: 'Details' }).getByRole('link', { name: 'Show it in focus' }).click();
    await expect(page.getByRole('heading', { name: 'Process Dispatch', level: 1 })).toBeVisible();
    for (const name of ['Retail customers', 'Webfleet', 'Transporeon', 'Line haul', 'Hiring and qualification'])
        await expect(node(page, name)).toBeVisible();
    // Webfleet's edge is straight: its middle is on the line, and a click there shows the flow
    const webfleet = await node(page, 'Webfleet').boundingBox();
    const box = await page
        .locator('g[data-edge]')
        .evaluateAll(
            (gs, y) =>
                gs
                    .map((g) => g.getBoundingClientRect())
                    .find((r) => Math.abs(r.y + r.height / 2 - y) < 3 && r.height < 4),
            webfleet!.y + webfleet!.height / 2,
        );
    expect(box).toBeTruthy();
    const at = [box!.x + box!.width / 2, box!.y + box!.height / 2] as const;
    await page.mouse.click(at[0], at[1]);
    const details = page.getByRole('region', { name: 'Details' });
    await expect(details).toContainText('Vehicle positions and driving times');
    await expect(details).toContainText('Telematics portal');
});

test('dragging the background pans, dragging a node nudges it and the nudge stays until Reset layout', async ({
    page,
}) => {
    await page.goto('/#/diagrams/processes');
    const world = page.locator('.world');
    const before = await world.getAttribute('style');
    const box = (await canvas(page).boundingBox())!;
    await page.mouse.move(box.x + box.width - 260, box.y + 20);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width - 160, box.y + 80, { steps: 5 });
    await page.mouse.up();
    expect(await world.getAttribute('style')).not.toBe(before);

    const dispatch = node(page, 'Dispatch');
    const at = (await dispatch.boundingBox())!;
    await page.mouse.move(at.x + 40, at.y + 12);
    await page.mouse.down();
    await page.mouse.move(at.x + 40, at.y + 92, { steps: 5 });
    await page.mouse.up();
    const moved = (await dispatch.boundingBox())!;
    expect(moved.y).toBeGreaterThan(at.y + 40);
    await expect(page.getByRole('region', { name: 'Details' })).toBeHidden();
    const reset = page.getByRole('button', { name: 'Reset layout' });
    await expect(reset).toBeEnabled();
    await page.reload();
    await expect(page.getByRole('button', { name: 'Reset layout' })).toBeEnabled();
    await page.getByRole('button', { name: 'Reset layout' }).click();
    await expect(page.getByRole('button', { name: 'Reset layout' })).toBeDisabled();
});

// D-103, V2: the network topology of HAM, the seed's server room
const net = (page: Page) => page.getByRole('application', { name: 'Network topology diagram' });

test('the topology draws HAM in tiers, each device a faceplate with its ports as pins', async ({ page }) => {
    await page.goto('/#/diagrams/network');
    await expect(net(page)).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Sites' }).getByRole('link', { name: 'HAM' })).toHaveAttribute(
        'aria-current',
        'page',
    );
    await expect(node(page, 'ham-core-sw-01')).toContainText('Te1/0/48');
    await expect(node(page, 'ham-fw-01')).toContainText('port1');
    await expect(node(page, 'Elbe Fibre')).toBeVisible();
    const fw = (await node(page, 'ham-fw-01').boundingBox())!;
    const sw = (await node(page, 'ham-core-sw-01').boundingBox())!;
    const esx = (await node(page, 'ham-esx-01').boundingBox())!;
    expect(fw.y).toBeLessThan(sw.y);
    expect(sw.y).toBeLessThan(esx.y);
});

test('picking a server lights up its way to the outside; a link shows its VLANs', async ({ page }) => {
    await page.goto('/#/diagrams/network');
    await node(page, 'ham-esx-01').click();
    await expect(node(page, 'ham-fw-01')).not.toHaveClass(/dim/);
    await expect(node(page, 'ham-ups-01')).toHaveClass(/dim/);
    await page.keyboard.press('Escape');
    await page.locator('button.label', { hasText: 'HAM-MGMT (10)' }).click();
    const details = page.getByRole('region', { name: 'Details' });
    await expect(details).toContainText('C-HAM-020');
    await expect(details).toContainText('Access');
    await page.getByRole('button', { name: 'As list' }).click();
    const row = page.getByRole('table', { name: 'Links' }).getByRole('row').filter({ hasText: 'Te1/0/48' }).first();
    await expect(row).toContainText('ham-fw-01');
    await expect(row).toContainText('HAM-SRV (20)');
});

// D-103, GV3: application and data flow, the applications in their systems and the lanes by data category
test('the applications view draws each component in its system, interfaces as pins coloured by their data', async ({
    page,
}) => {
    await page.goto('/#/diagrams/data');
    await expect(page.getByRole('application', { name: 'Application and data flow diagram' })).toBeVisible();
    await expect(page.getByText('Technical system · TMS', { exact: true })).toBeVisible();
    await expect(node(page, 'TMS database')).toContainText('PostgreSQL over TLS · 5432/tcp');
    await expect(node(page, 'Driver app backend')).toContainText('Proof of delivery');
    await node(page, 'Driver app backend').click();
    await expect(node(page, 'TMS database')).not.toHaveClass(/dim/);
    await expect(node(page, 'Telematics portal')).toHaveClass(/dim/);
    await page.getByRole('button', { name: 'As list' }).click();
    const row = page
        .getByRole('table', { name: 'Interfaces' })
        .getByRole('row')
        .filter({ hasText: 'Driver app to TMS' });
    await expect(row).toContainText('HTTPS (REST) · 443/tcp');
});

test('the lanes by data category follow one kind of data, saying whose personal data it is', async ({ page }) => {
    await page.goto('/#/diagrams/data');
    await page.getByRole('navigation', { name: 'Views' }).getByRole('link', { name: 'By data category' }).click();
    await expect(page.getByRole('application', { name: 'Data flow by category diagram' })).toBeVisible();
    await expect(page.getByText('personal data · Customers, Drivers')).toBeVisible();
    expect(await node(page, 'TMS core').count()).toBeGreaterThan(1);
    await page.locator('button.label', { hasText: 'file (by hand)' }).first().click();
    await expect(page.getByRole('region', { name: 'Details' })).toContainText(
        'Proof of delivery to the customer portal',
    );
});
