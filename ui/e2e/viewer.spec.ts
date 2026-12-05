// The viewer on the real server and the example landscape (e2e/serve.mjs): every feature of the prototype's viewer that
// the brief lists, through the UI as a person uses it.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';

const landscape = join(import.meta.dirname, '..', '.e2e', 'landscape');

async function open(page: Page, path = '/'): Promise<void> {
    await page.goto(path);
    await expect(page.locator('.node').first()).toBeVisible();
    // the first layout is fitted once it is there
    await expect(page.locator('.zoom-indicator')).not.toHaveText('100%');
}

const zoom = async (page: Page) => Number((await page.locator('.zoom-indicator').textContent())?.replace('%', ''));
const node = (page: Page, id: string) => page.locator(`.node[data-id="${id}"]`).first();
// the button of a box: its own rectangle and texts; the box's children and toggles are next to it
const face = (page: Page, id: string) => node(page, id).locator('.face').first();

test('shows the landscape with its title, counts and problems', async ({ page }) => {
    await open(page);
    await expect(page.locator('.toolbar .title b')).toHaveText('Webshop – On-Premise Datacenter FRA-1');
    await expect(page.locator('.toolbar .title')).toContainText('54 elements · 109 connections · 37 rules');
    await expect(page.getByRole('button', { name: /Checks: 0 errors, 16 warnings, 8 infos/ })).toBeVisible();
    await expect(node(page, 'storefront')).toBeVisible();
    expect(await page.locator('.edge').count()).toBeGreaterThan(20);
});

test('zooms, pans and fits', async ({ page }) => {
    await open(page);
    const fitted = await zoom(page);
    await page.getByRole('button', { name: 'Zoom in' }).click();
    expect(await zoom(page)).toBeGreaterThan(fitted);
    await page.keyboard.press('-');
    await page.keyboard.press('-');
    expect(await zoom(page)).toBeLessThan(fitted);
    await page.getByRole('button', { name: 'Fit to screen' }).click();
    expect(await zoom(page)).toBe(fitted);
    // wheel zooms at the cursor, drag pans
    await page.mouse.move(900, 500);
    await page.mouse.wheel(0, -400);
    await expect.poll(() => zoom(page)).toBeGreaterThan(fitted);
    const before = await page.locator('g.world').getAttribute('transform');
    await page.mouse.move(1200, 700);
    await page.mouse.down();
    await page.mouse.move(1100, 650, { steps: 5 });
    await page.mouse.up();
    expect(await page.locator('g.world').getAttribute('transform')).not.toBe(before);
    await page.keyboard.press('f');
    expect(await zoom(page)).toBe(fitted);
});

test('selects an element and shows its details in the sidebar, deep-linked', async ({ page }) => {
    await open(page);
    await node(page, 'storefront').click();
    const sidebar = page.getByRole('complementary', { name: /Details: Storefront/ });
    await expect(sidebar).toBeVisible();
    await expect(sidebar).toContainText('Next.js');
    await expect(sidebar).toContainText('Findings (3)');
    await expect(sidebar).toContainText('Outgoing (2)');
    expect(new URL(page.url()).searchParams.get('select')).toBe('storefront');
    // other elements are dimmed, the neighbours are not
    await expect(node(page, 'checkout-api')).not.toHaveClass(/dim/);
    await expect(node(page, 'wms-db')).toHaveClass(/dim/);
    // a link in the sidebar selects that element
    await sidebar.getByRole('button', { name: 'Checkout API' }).first().click();
    await expect(page.getByRole('complementary', { name: /Details: Checkout API/ })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('complementary')).toHaveCount(0);
    expect(new URL(page.url()).searchParams.get('select')).toBeNull();
});

test('collapses and expands containers, and switches the level of detail', async ({ page }) => {
    await open(page);
    await expect(node(page, 'storefront')).toBeVisible();
    await node(page, 'k8s-prod').getByRole('button', { name: 'Collapse' }).first().click();
    await expect(node(page, 'storefront')).toHaveCount(0);
    await expect(face(page, 'k8s-prod')).toHaveAttribute('aria-expanded', 'false');
    await expect(node(page, 'k8s-prod')).toContainText('+9');
    // a double-click opens it again
    await node(page, 'k8s-prod').dblclick();
    await expect(node(page, 'storefront')).toBeVisible();
    await page.getByRole('button', { name: 'Zones', exact: true }).click();
    await expect(node(page, 'storefront')).toHaveCount(0);
    await expect(node(page, 'pg-01')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^Zone Database$/ })).toHaveAttribute('aria-expanded', 'false');
    await page.getByRole('button', { name: 'All', exact: true }).click();
    await expect(node(page, 'storefront')).toBeVisible();
});

test('search highlights matches and dims the rest', async ({ page }) => {
    await open(page);
    await page.keyboard.press('/');
    await expect(page.locator('#search')).toBeFocused();
    await page.keyboard.type('postgres');
    await expect(node(page, 'orders-db')).toHaveClass(/hot/);
    await expect(node(page, 'storefront')).toHaveClass(/dim/);
    expect(new URL(page.url()).searchParams.get('q')).toBe('postgres');
    // an IP address finds its element
    await page.fill('#search', '10.0.130.10');
    await expect(node(page, 'orders-db')).toHaveClass(/hot/);
    await page.keyboard.press('Escape');
    await expect(page.locator('#search')).toHaveValue('');
});

test('checks: the findings list, filters, and a click focuses what a finding is about', async ({ page }) => {
    await open(page);
    await page.getByRole('button', { name: /Checks:/ }).click();
    const checks = page.getByRole('region', { name: 'Checks' });
    await expect(checks.locator('li')).toHaveCount(16);
    await checks.getByRole('checkbox', { name: /info/ }).check();
    await expect(checks.locator('li')).toHaveCount(24);
    await checks.getByRole('checkbox', { name: /accepted/ }).check();
    await expect(checks.locator('li')).toHaveCount(31);
    await checks.getByRole('button', { name: /wms-legacy needs availability very high/ }).click();
    await expect(page.getByRole('complementary', { name: 'Details: WMS (legacy)' })).toBeVisible();
});

test('risk register lists the risks and focuses what a risk covers', async ({ page }) => {
    await open(page);
    await page.getByRole('button', { name: /Risks/ }).click();
    const risks = page.getByRole('region', { name: 'Risk register' });
    await expect(risks).toContainText('5 risks');
    await expect(risks.locator('tbody tr')).toHaveCount(5);
    await risks.locator('tbody tr').first().click();
    await expect(page.locator('.node.hot').first()).toBeVisible();
});

test('vendors: contracts and agreements, what each provides, and the vendor rows of an element', async ({ page }) => {
    await open(page);
    await page.getByRole('button', { name: /Vendors/ }).click();
    const vendors = page.getByRole('region', { name: 'Vendors' });
    await expect(vendors).toContainText('6 vendors');
    const payfast = vendors.locator('tbody tr', { hasText: 'PayFast Payments' });
    await expect(payfast).toContainText('Payment Service Provider');
    await expect(payfast).toContainText('notice by 2029-06-30');
    await payfast.click();
    await expect(node(page, 'psp')).toHaveClass(/hot/);
    expect(await page.locator('.node.hot').evaluateAll((ns) => ns.map((n) => n.getAttribute('data-id')))).toEqual([
        'psp',
    ]);

    await payfast.click();
    await expect(page.locator('.node.hot')).toHaveCount(0);
    await page.keyboard.press('v');
    await expect(vendors).toHaveCount(0);

    await open(page, '/?select=fw-core');
    const sidebar = page.getByRole('complementary', { name: /Details:/ });
    await expect(sidebar.locator('dt', { hasText: 'vendor' })).toHaveCount(1);
    await sidebar.getByRole('button', { name: 'NetShield' }).click();
    await expect(node(page, 'fw-perimeter')).toHaveClass(/hot/);
});

test('attack surface: what the internet reaches, with hop counts', async ({ page }) => {
    await open(page);
    await page.getByRole('button', { name: /Attack surface/ }).click();
    await expect(page.locator('.node.hot').first()).toBeVisible();
    await expect(node(page, 'reverse-proxy')).toHaveClass(/hot/);
    await expect(page.locator('.node:not(.dim)').first()).toBeVisible();
    await expect(page.locator('title', { hasText: /hops from the internet/ }).first()).toBeAttached();
    expect(new URL(page.url()).searchParams.get('exposure')).toBe('1');
});

test('systems view: one box per system, opened like C4, with a breadcrumb', async ({ page }) => {
    await open(page);
    await page
        .getByRole('button', { name: /^Systems$/ })
        .first()
        .click();
    await expect(page.locator('.system-box[data-id="sys~webshop"]')).toBeVisible();
    // the first click opens Webshop with its neighbours as systems, the second shows its parts
    await page.locator('.system-box[data-id="sys~webshop"]').click();
    await expect(page.getByRole('status').filter({ hasText: 'All systems' })).toContainText('Webshop');
    await expect(page.locator('.system-box[data-id="sys~webshop"]')).toContainText('10 parts');
    await page.locator('.system-box[data-id="sys~webshop"]').click();
    await expect(node(page, 'storefront')).toBeVisible();
    expect(new URL(page.url()).searchParams.get('view')).toBe('systems');
    await page.getByRole('button', { name: 'All systems' }).click();
    await expect(node(page, 'storefront')).toHaveCount(0);
});

test('servers view: the needed firewall rules, exported as CSV', async ({ page }) => {
    await open(page);
    await page.keyboard.press('3');
    const flows = page.getByRole('region', { name: 'Needed firewall rules' });
    await expect(flows).toContainText('88 server flows cross a firewall');
    await expect(flows.locator('tbody tr')).toHaveCount(88);
    const csv = page.waitForEvent('download');
    await flows.getByRole('button', { name: /CSV/ }).click();
    const file = await (await csv).path();
    const expected = readFileSync(
        join(import.meta.dirname, '..', '..', 'tests', 'fixtures', 'prototype-flows.csv'),
        'utf8',
    );
    // the prototype's rows; unnamed connections are numbered in load order, which the example's files changed
    const rows = (text: string) =>
        text
            .split('\n')
            .map((l) => l.replace(/#\d+/g, '#'))
            .sort();
    expect(rows(readFileSync(file, 'utf8'))).toEqual(rows(expected));
    await flows.locator('tbody tr').first().click();
    await expect(page.getByRole('complementary')).toContainText('allowed by');
});

test('apps: an app as a page, with its parts, connections and firewall rules, linked to the diagram', async ({
    page,
}) => {
    await open(page);
    await page.keyboard.press('5');
    const list = page.getByRole('navigation', { name: 'Apps' });
    await list.getByRole('button', { name: 'Webshop' }).click();
    await expect(page).toHaveURL(/page=apps&app=webshop/);
    const app = page.getByRole('article', { name: 'App Webshop' });
    await expect(app).toContainText('Parts (10)');
    // the payment webhook comes in from the PSP, through the perimeter firewall
    const row = app.locator('tr', { hasText: 'Payment Service Provider' });
    await expect(row).toContainText('tcp/443');
    await expect(row).toContainText('p-100 @ fw-perimeter');
    // the diagram under the page is out of reach
    await expect(page.locator('.stage')).toHaveAttribute('inert', '');
    // a part opens in the network diagram, selected
    await app.getByRole('button', { name: 'Checkout API' }).first().click();
    await expect(page).toHaveURL(/select=checkout-api/);
    await expect(page.getByRole('complementary')).toContainText('Checkout API');
    await expect(page.getByRole('button', { name: /Network/ })).toHaveAttribute('aria-pressed', 'true');
    // a deep link opens the page again
    await page.goto('/?page=apps&app=office-suite');
    await expect(page.getByRole('article', { name: 'App Office suite' })).toContainText('saas');
});

test('locations view: hardware by site, building, floor, room and rack', async ({ page }) => {
    await open(page);
    await page.keyboard.press('4');
    await expect(page).toHaveURL(/view=locations/);
    // by default down to rooms: esx-01 stands in server room 0.12 (rack C10 not drawn), the camera in the dock area
    await expect(node(page, 'fra1-sr1')).toBeVisible();
    expect(await node(page, 'fra1-c10').count()).toBe(0);
    await expect(node(page, 'esx-01')).toBeVisible();
    await expect(node(page, 'cam-dock')).toBeVisible();
    // the head office has no hardware: not drawn
    expect(await node(page, 'hq').count()).toBe(0);
    await face(page, 'esx-01').click();
    await expect(page.getByRole('complementary')).toContainText('Datacenter FRA-1 › Building A');
    const depth = page.getByRole('combobox', { name: 'Location boxes down to' });
    await depth.selectOption('rack');
    await expect(node(page, 'fra1-c10')).toBeVisible();
    // only sites: the rooms and racks go, the hardware moves up into the site
    await depth.selectOption('site');
    await expect(page).toHaveURL(/depth=site/);
    await expect(node(page, 'fra1')).toBeVisible();
    expect(await node(page, 'fra1-c10').count()).toBe(0);
    await expect(node(page, 'esx-01')).toBeVisible();
});

test('display presets, CIA colouring and direction', async ({ page }) => {
    await open(page);
    await expect(page.locator('.iface')).toHaveCount(0);
    await page.getByRole('button', { name: /Display/ }).click();
    await page.getByRole('button', { name: 'detailed' }).click();
    await expect(page.locator('.iface').first()).toBeVisible();
    await expect(page.locator('.aspect-badge').first()).toBeAttached();
    // the choice is remembered by this browser
    await page.reload();
    await expect(page.locator('.iface').first()).toBeVisible();
    await page.getByRole('button', { name: /Display/ }).click();
    await page.getByRole('button', { name: 'reset' }).click();
    await expect(page.locator('.iface')).toHaveCount(0);
    // colour by availability: the leaf boxes take the protection level's colour
    await page.getByRole('button', { name: 'A', exact: true }).click();
    await expect(node(page, 'orders-db').locator('rect.leaf-bg')).toHaveAttribute('stroke', /#(16a34a|d97706|dc2626)/);
    await page.getByRole('button', { name: /down/ }).click();
    await expect(page.getByRole('button', { name: /down/ })).toHaveAttribute('aria-pressed', 'true');
});

test('isolate and the system filter', async ({ page }) => {
    await open(page);
    const all = await page.locator('.node.leaf').count();
    // isolate (default on): focusing a system shows only its parts and their neighbours
    await page.getByRole('region', { name: 'Systems' }).getByRole('button', { name: /^ERP/ }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Showing only' })).toContainText('ERP');
    await expect.poll(() => page.locator('.node.leaf').count()).toBeLessThan(all);
    await page.getByRole('button', { name: 'show everything' }).click();
    await expect.poll(() => page.locator('.node.leaf').count()).toBe(all);
    // hide a system: its parts go, shared ones stay
    await page.getByRole('button', { name: 'Hide Webshop' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Hidden' })).toContainText('Webshop');
    await expect(node(page, 'storefront')).toHaveCount(0);
    await page.getByRole('button', { name: 'show all' }).click();
    await expect(node(page, 'storefront')).toBeVisible();
});

test('cross-cutting aspects show coverage and gaps', async ({ page }) => {
    await open(page);
    await page.getByRole('navigation', { name: 'Panels' }).getByRole('button', { name: 'Cross' }).click();
    const panel = page.getByRole('region', { name: 'Cross-cutting aspects' });
    await expect(panel).toContainText('Backup');
    await panel.getByRole('button', { name: /Backup/ }).click();
    await expect(page.locator('.node.hot').first()).toBeVisible();
});

test('exports the diagram as SVG', async ({ page }) => {
    await open(page);
    await page.getByRole('button', { name: /Display/ }).click();
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: /Export SVG/ }).click();
    const svg = readFileSync(await (await download).path(), 'utf8');
    expect(svg).toMatch(/^<svg[^>]+viewBox="0 0 \d+(\.\d+)? \d+(\.\d+)?"/);
    expect(svg).toContain('<style');
    expect(svg).toContain('.node-title');
    expect(svg).toContain('Storefront');
});

test('a deep link restores the view, the focus and the selection', async ({ page }) => {
    await open(page, '/?view=systems&focus=webshop&select=storefront');
    await expect(page.getByRole('button', { name: /^Systems$/ }).first()).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('complementary', { name: /Details: Storefront/ })).toBeVisible();
    await expect(page.getByRole('status').filter({ hasText: 'All systems' })).toContainText('Webshop');
});

test('a deep link to a selection zooms to it', async ({ page }) => {
    await page.goto('/?select=checkout-api');
    await expect(page.getByRole('complementary', { name: /Details: Checkout API/ })).toBeVisible();
    // framed on the box, not fitted to the whole landscape (which is ~15 %)
    await expect.poll(() => zoom(page)).toBeGreaterThanOrEqual(100);
});

test('keyboard: shortcuts, help, and boxes reachable with Tab', async ({ page }) => {
    await open(page);
    await page.keyboard.press('?');
    await expect(page.getByRole('dialog', { name: 'Keyboard shortcuts' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await face(page, 'storefront').focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('complementary', { name: /Details: Storefront/ })).toBeVisible();
    await page.keyboard.press('Escape');
    await page.keyboard.press('2');
    await expect(page.locator('.system-box').first()).toBeVisible();
    await page.keyboard.press('1');
    await expect(node(page, 'storefront')).toBeVisible();
});

test('reloads when a landscape file changes, and shows the errors of a broken one', async ({ page }) => {
    await open(page);
    const file = join(landscape, 'landscape.atlas');
    const original = readFileSync(file, 'utf8');
    try {
        writeFileSync(file, original.replace('Webshop – On-Premise Datacenter FRA-1', 'Webshop – renamed'));
        await expect(page.locator('.toolbar .title b')).toHaveText('Webshop – renamed', { timeout: 15_000 });
        // a file with a syntax error: the rest is shown, the error is a finding with its position
        writeFileSync(join(landscape, 'broken.atlas'), 'zone {\n');
        await expect(page.getByRole('button', { name: /Checks: [1-9]\d* errors/ })).toBeVisible({ timeout: 15_000 });
        await page.getByRole('button', { name: /Checks:/ }).click();
        await expect(page.getByRole('region', { name: 'Checks' })).toContainText('broken.atlas:1');
        await expect(page.locator('.toolbar .title b')).toHaveText('Webshop – renamed');
    } finally {
        writeFileSync(file, original);
        writeFileSync(join(landscape, 'broken.atlas'), '');
    }
    await expect(page.locator('.toolbar .title b')).toHaveText('Webshop – On-Premise Datacenter FRA-1', {
        timeout: 15_000,
    });
    await expect(page.getByRole('button', { name: /Checks: 0 errors/ })).toBeVisible({ timeout: 15_000 });
});
