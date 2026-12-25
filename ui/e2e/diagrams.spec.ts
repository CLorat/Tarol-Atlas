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

// D-118: nodes stay where the view lays them out; dragging anywhere, a node too, pans, and doesn't pick
test('dragging the background or a node pans, and a node stays where the view put it', async ({ page }) => {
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
    const left = await dispatch.evaluate((n) => (n as HTMLElement).style.left);
    const top = await dispatch.evaluate((n) => (n as HTMLElement).style.top);
    const at = (await dispatch.boundingBox())!;
    const panned = await world.getAttribute('style');
    await page.mouse.move(at.x + 40, at.y + 12);
    await page.mouse.down();
    await page.mouse.move(at.x + 40, at.y + 92, { steps: 5 });
    await page.mouse.up();
    // the whole picture moved, the node with it, but not within it
    expect(await world.getAttribute('style')).not.toBe(panned);
    expect(await dispatch.evaluate((n) => (n as HTMLElement).style.left)).toBe(left);
    expect(await dispatch.evaluate((n) => (n as HTMLElement).style.top)).toBe(top);
    await expect(page.getByRole('region', { name: 'Details' })).toBeHidden();
    await expect(page.getByRole('button', { name: 'Reset layout' })).toHaveCount(0);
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

// D-103, GV4: infrastructure dependency, the owner's example: picking TMS greys out everything it doesn't depend on
test('the layers go from the systems down to the power, and picking TMS lights up its whole stack', async ({
    page,
}) => {
    await page.goto('/#/diagrams/infrastructure');
    // the UPS feeds both PDUs from one pin: a pill they run into side by side (D-113); a pin with one edge stays round
    await expect(node(page, 'ham-ups-01').locator('.pin.pill')).toHaveCount(1);
    // in it a dot in each edge's colour on its lane (D-114)
    await expect(node(page, 'ham-ups-01').locator('.dot')).toHaveCount(2);
    await expect(node(page, 'ham-pdu-b').locator('.pin.pill')).toHaveCount(1);
    await expect(node(page, 'ham-pdu-b').locator('.pin:not(.pill)')).toHaveCount(1);
    await expect(page.getByRole('application', { name: 'Infrastructure dependency diagram' })).toBeVisible();
    const y = async (name: string) => (await node(page, name).boundingBox())!.y;
    expect(await y('TMS')).toBeLessThan(await y('TMS core'));
    expect(await y('TMS core')).toBeLessThan(await y('tms-app-01'));
    expect(await y('tms-app-01')).toBeLessThan(await y('ham-vsan-01'));
    expect(await y('ham-esx-01')).toBeLessThan(await y('ham-pdu-a'));
    expect(await y('ham-pdu-a')).toBeLessThan(await y('ham-ups-01'));
    await node(page, 'TMS').click();
    for (const lit of ['TMS core', 'tms-db-01', 'ham-vsan-01', 'ham-esx-01', 'ham-core-sw-01', 'ham-ups-01'])
        await expect(node(page, lit)).not.toHaveClass(/dim/);
    for (const grey of ['WMS core', 'wms-app-01', 'Monitoring server'])
        await expect(node(page, grey)).toHaveClass(/dim/);
    await expect(page.getByRole('region', { name: 'Details' })).toContainText(
        'Driver app backend, TMS core, TMS database',
    );
});

test('a parent’s items fold into one node and open again', async ({ page }) => {
    await page.goto('/#/diagrams/infrastructure');
    const fold = page.getByRole('button', { name: 'ham-vsan-01', exact: true }).first();
    await fold.click();
    await expect(fold).toHaveAttribute('aria-expanded', 'false');
    await expect(node(page, 'tms-app-01')).toHaveCount(0);
    await expect(page.locator('[data-node]').filter({ hasText: '× ham-vsan-01' })).toBeVisible();
    await fold.click();
    await expect(node(page, 'tms-app-01')).toBeVisible();
});

// D-112: the network plan is the zone matrix; a cell opens its flows as the graph of its two zones (D-109)
test('the zone matrix counts the flows between zones, red without a rule, and a cell opens its flows', async ({
    page,
}) => {
    await page.goto('/#/diagrams/network-plan');
    const matrix = page.getByRole('table', { name: 'Zone to zone' });
    await expect(matrix).toBeVisible();
    const gap = matrix.locator('[data-cell="OT>Management"]');
    await expect(gap).toContainText('1 flow');
    await expect(gap).toContainText('1 without a rule');
    await expect(gap).toContainText('into higher trust');
    await expect(matrix.locator('[data-cell="Cloud>Server"]')).toContainText('Driver app to TMS');
    await expect(matrix.locator('[data-cell="Server>Server"]')).toContainText('within the zone');
    await expect(page.getByText('Pick a cell to see its flows.')).toBeVisible();

    // the tabs mark the zone matrix only, not the topology diagram beside it
    const tabs = page.getByRole('navigation', { name: 'Topology', exact: true });
    await expect(tabs.getByRole('link', { name: 'Zone matrix' })).toHaveAttribute('aria-current', 'page');
    await expect(tabs.getByRole('link', { name: 'Topology diagram' })).not.toHaveAttribute('aria-current');
    await gap.click();
    await expect(page).toHaveURL(/#\/diagrams\/network-plan\/[^/]+\/[^/]+$/);
    await expect(gap).toHaveAttribute('aria-current', 'true');
    await expect(page.getByRole('heading', { name: 'OT → Management' })).toBeVisible();
    await expect(page.getByRole('application', { name: 'Flows from OT to Management' })).toBeVisible();
    await expect(page.locator('[data-edge]')).toHaveCount(1);
    await expect(node(page, 'Monitoring gateway')).toBeVisible();
    await expect(page.getByText('mon-01', { exact: true })).toBeVisible();
    await page.locator('button.label', { hasText: 'no rule' }).first().dispatchEvent('click');
    const details = page.getByRole('region', { name: 'Details' });
    await expect(details).toContainText('Gateway to monitoring server');
    await expect(details).toContainText('none lets it through');

    await matrix.locator('[data-cell="Cloud>Server"]').click();
    await expect(page.getByRole('heading', { name: 'Cloud → Server' })).toBeVisible();
    await expect(node(page, 'TMS core').first()).toContainText('TMS · Transport');
    await page.getByRole('button', { name: 'As list' }).click();
    await expect(
        page
            .getByRole('table', { name: 'Required flows' })
            .getByRole('row')
            .filter({ hasText: 'Driver app to TMS' })
            .first(),
    ).toContainText('Driver app to TMS · 443/tcp · Driver app to TMS');
    await page.getByRole('link', { name: 'Close' }).click();
    await expect(page.getByText('Pick a cell to see its flows.')).toBeVisible();
});

// D-115: lines coloured by what they belong to, a kind dotted, as the person sets it, kept after a reload
test('the lines can be coloured by what they belong to and a kind dotted, and stay so', async ({ page }) => {
    await page.goto('/#/diagrams/infrastructure');
    await expect(page.locator('[data-node]').first()).toBeVisible();
    const strokes = async (): Promise<number> =>
        new Set(
            await page
                .locator('g[data-edge] path.line')
                .evaluateAll((ls) => ls.map((l) => (l as SVGPathElement).style.stroke)),
        ).size;
    const byKind = await strokes();
    await page.getByText('Lines', { exact: true }).click();
    await page.getByRole('radio', { name: 'What they belong to' }).check();
    // the frames the lines come from, each with its colour
    await expect(page.locator('.belongs')).toContainText('Belongs to:');
    await expect(page.locator('.belongs')).toContainText('TMS');
    expect(await strokes()).toBeGreaterThan(byKind);
    await page.getByRole('combobox', { name: /^Power/ }).selectOption('dotted');
    await expect(page.locator('g[data-edge] path.line[stroke-dasharray="0.1 6"]').first()).toBeAttached();
    await page.reload();
    await expect(page.locator('[data-node]').first()).toBeVisible();
    await expect(page.locator('.belongs')).toContainText('TMS');
    await expect(page.locator('g[data-edge] path.line[stroke-dasharray="0.1 6"]').first()).toBeAttached();
});

// D-117: the line shape switched to curves and to rounded bends, kept after a reload
test('the lines can be drawn as curves or with rounded bends instead of the metro style', async ({ page }) => {
    await page.goto('/#/diagrams/infrastructure');
    await expect(page.locator('[data-node]').first()).toBeVisible();
    const lines = page.locator('g[data-edge] path.line');
    const shapes = async (re: RegExp): Promise<number> =>
        lines.evaluateAll(
            (ls, src) => ls.filter((l) => new RegExp(src).test(l.getAttribute('d') ?? '')).length,
            re.source,
        );
    expect(await shapes(/C/)).toBe(0);
    await page.getByText('Lines', { exact: true }).click();
    await page.getByRole('radio', { name: 'Curves' }).check();
    expect(await shapes(/C/)).toBeGreaterThan(0);
    await page.reload();
    await expect(page.locator('[data-node]').first()).toBeVisible();
    expect(await shapes(/C/)).toBeGreaterThan(0);
    await page.getByText('Lines', { exact: true }).click();
    await page.getByRole('radio', { name: 'Rounded bends' }).check();
    expect(await shapes(/C/)).toBe(0);
    expect(await shapes(/Q/)).toBeGreaterThan(0);
});

// D-110: every edge ends at the middle of its pin (they were off by the width of a node's coloured border)
for (const path of [
    '/#/diagrams/processes',
    '/#/diagrams/network',
    '/#/diagrams/data',
    '/#/diagrams/infrastructure',
    '/#/diagrams/network-plan OT>Management',
])
    test(`every edge ends at the middle of its pin: ${path}`, async ({ page }) => {
        const [url = path, cell] = path.split(' ');
        await page.goto(url);
        // the network plan's graph is a cell of its zone matrix (D-112)
        if (cell) await page.locator(`[data-cell="${cell}"]`).click();
        await expect(page.locator('[data-node]').first()).toBeVisible();
        const worst = await page.evaluate(() => {
            // only what is drawn: an edge's end at a node off screen has no pin to meet (D-110)
            const nodes = [...document.querySelectorAll('[data-node]')].map((n) => n.getBoundingClientRect());
            const near = (x: number, y: number): boolean =>
                nodes.some((r) => x >= r.left - 8 && x <= r.right + 8 && y >= r.top - 8 && y <= r.bottom + 8);
            // a pin's middle line: a point for a round pin, its long axis for a pill several edges run into (D-113)
            const pins = [...document.querySelectorAll('.pin')].map((p) => {
                const r = p.getBoundingClientRect();
                const cx = r.x + r.width / 2,
                    cy = r.y + r.height / 2,
                    hx = Math.max(0, r.width - r.height) / 2,
                    hy = Math.max(0, r.height - r.width) / 2;
                return (x: number, y: number): number =>
                    Math.hypot(Math.max(0, Math.abs(x - cx) - hx), Math.max(0, Math.abs(y - cy) - hy));
            });
            let max = 0;
            for (const line of document.querySelectorAll<SVGPathElement>('g[data-edge] path.line')) {
                const m = line.getScreenCTM();
                if (!m) continue;
                for (const at of [0, line.getTotalLength()]) {
                    const p = line.getPointAtLength(at);
                    const x = m.a * p.x + m.c * p.y + m.e,
                        y = m.b * p.x + m.d * p.y + m.f;
                    if (near(x, y)) max = Math.max(max, Math.min(...pins.map((d) => d(x, y))));
                }
            }
            return max;
        });
        expect(worst).toBeLessThan(1);
        // D-111: like an underground map, straight runs and rounded bends, no curves across the picture
        const curved = await page
            .locator('g[data-edge] path.line')
            .evaluateAll((ls) => ls.filter((l) => /[CcSsAa]/.test(l.getAttribute('d') ?? '')).length);
        expect(curved).toBe(0);
        // D-117: no two edges run over each other: no straight runs of two edges on one line, overlapping
        const over = await page.locator('g[data-edge]').evaluateAll((gs) => {
            const segs: { id: string; a: number[]; b: number[] }[] = [];
            for (const g of gs) {
                const d = g.querySelector('path.line')?.getAttribute('d') ?? '';
                const n = (d.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);
                for (let i = 2; i + 1 < n.length; i += 2)
                    segs.push({
                        id: (g as HTMLElement).dataset['edge'] ?? '',
                        a: [n[i - 2] ?? 0, n[i - 1] ?? 0],
                        b: [n[i] ?? 0, n[i + 1] ?? 0],
                    });
            }
            let count = 0;
            for (let i = 0; i < segs.length; i++)
                for (let j = i + 1; j < segs.length; j++) {
                    const s = segs[i],
                        t = segs[j];
                    if (!s || !t || s.id === t.id) continue;
                    for (const ax of [0, 1]) {
                        const o = 1 - ax;
                        const line = (q: { a: number[]; b: number[] }): boolean =>
                            Math.abs((q.a[o] ?? 0) - (q.b[o] ?? 0)) < 0.5;
                        if (!line(s) || !line(t) || Math.abs((s.a[o] ?? 0) - (t.a[o] ?? 0)) >= 3) continue;
                        const lo = Math.max(Math.min(s.a[ax] ?? 0, s.b[ax] ?? 0), Math.min(t.a[ax] ?? 0, t.b[ax] ?? 0));
                        const hi = Math.min(Math.max(s.a[ax] ?? 0, s.b[ax] ?? 0), Math.max(t.a[ax] ?? 0, t.b[ax] ?? 0));
                        if (hi - lo > 6) count++;
                    }
                }
            return count;
        });
        expect(over).toBe(0);
        // D-113: under every line a band of the background, so where two edges cross the later one cuts a gap
        const lines = await page.locator('g[data-edge] path.line').count();
        expect(lines).toBeGreaterThan(0);
        await expect(page.locator('g[data-edge] path.casing')).toHaveCount(lines);
        // a pin several edges meet is a pill along its side, as long as their lanes
        for (const p of await page.locator('.pin.pill').all()) {
            const box = await p.boundingBox();
            expect(Math.max(box?.width ?? 0, box?.height ?? 0)).toBeGreaterThan(
                Math.min(box?.width ?? 0, box?.height ?? 0),
            );
        }
    });
