import { expect, test, type Locator, type Page } from '@playwright/test';

// D-139, D-140 on the seeded fictional company: any page goes into a browser window of its own and leads the app from there;
// the long pages have tabs, which are in the address and go into windows too.
const corner = (page: Page) => page.getByRole('button', { name: 'Open this page in its own window' });
async function windowOf(page: Page, button: Locator): Promise<Page> {
    const opens = page.waitForEvent('popup');
    await button.click();
    return opens;
}
const vendors = /^Vendors \(\d+\)$/;

test('a page in its own window stays there and leads the app', async ({ page }) => {
    await page.goto('/#/sites');
    await expect(page.getByRole('link', { name: 'HAM', exact: true })).toBeVisible();
    const sites = await windowOf(page, corner(page));
    await expect(sites).toHaveTitle('Sites');
    await sites.getByRole('link', { name: 'HAM', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'HAM', level: 1 })).toBeVisible();
    await expect(sites.getByRole('heading', { name: 'Sites', level: 1 })).toBeVisible();
    await page.goto('/#/sites');
    await expect(page.getByText('This page is in its own window.')).toBeVisible();
    await page.getByRole('button', { name: 'Bring it back' }).click();
    await expect(page.getByRole('link', { name: 'HAM', exact: true })).toBeVisible();
    expect(sites.isClosed()).toBe(true);
});

test('a tab is in the address: a link leads to it, Back and a reload come back to it', async ({ page }) => {
    const reads: string[] = [];
    page.on('request', (r) => {
        if (r.url().includes('/api/')) reads.push(r.url());
    });
    await page.goto('/#/protection-needs');
    await expect(page.getByRole('tab', { name: /^Spaces \(\d+\)$/ })).toHaveAttribute('aria-selected', 'true');
    const before = reads.length;
    await page.getByRole('tab', { name: vendors }).click();
    await expect(page.getByRole('tabpanel', { name: vendors })).toContainText('Transporeon');
    await expect(page).toHaveURL(/#\/protection-needs\?part=vendors$/);
    // the page is the same one: it reads nothing again
    expect(reads.slice(before)).toEqual([]);
    await page.getByRole('link', { name: 'Transporeon', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Transporeon', level: 1 })).toBeVisible();
    await page.goBack();
    await expect(page.getByRole('tab', { name: vendors })).toHaveAttribute('aria-selected', 'true');
    await page.reload();
    await expect(page.getByRole('tab', { name: vendors })).toHaveAttribute('aria-selected', 'true');
    // a crossing without a rule is to do on the overview; the link leads to the flows
    await page.goto('/#/overview');
    await page.getByRole('link', { name: /^Record a firewall rule for Gateway to monitoring server/ }).click();
    await expect(page.getByRole('tab', { name: /^Required flows \(\d+\)$/ })).toHaveAttribute('aria-selected', 'true');
});

test('a tab in its own window stays there when a link in it leads the app away', async ({ page }) => {
    await page.goto('/#/protection-needs?part=hosts');
    const hosts = await windowOf(page, page.getByRole('button', { name: /^Open “Hosts \(\d+\)” in its own window$/ }));
    await expect(hosts.getByRole('heading', { name: 'Hosts', level: 1 })).toBeVisible();
    for (const name of ['ham-esx-01', 'ham-esx-02']) {
        await hosts.getByRole('link', { name, exact: true }).click();
        await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible();
    }
    // back on the page: the tab is still away; the page follows its own address, not another page's
    await page.goBack();
    await page.goBack();
    await expect(page.getByRole('tabpanel', { name: /^Hosts/ })).toContainText('This part is in its own window.');
    await page.getByRole('tab', { name: vendors }).click();
    await page.goto('/#/risks?part=assets');
    await expect(page.getByRole('tab', { name: /^What each asset carries/ })).toHaveAttribute('aria-selected', 'true');
    await page.goto('/#/protection-needs');
    await expect(page.getByRole('tab', { name: vendors })).toHaveAttribute('aria-selected', 'true');
    await page.goto('/#/protection-needs?part=systems');
    await expect(page.getByRole('tab', { name: /^Technical systems/ })).toHaveAttribute('aria-selected', 'true');
    await page.getByRole('tab', { name: /^Hosts/ }).click();
    await page
        .getByRole('tabpanel', { name: /^Hosts/ })
        .getByRole('button', { name: 'Bring it back' })
        .click();
    expect(hosts.isClosed()).toBe(true);
    await expect(page.getByRole('link', { name: 'ham-esx-01', exact: true }).first()).toBeVisible();
});

test('a tab of a page in a window goes into another one; the app’s address stays its own', async ({ page }) => {
    await page.goto('/#/protection-needs?part=systems');
    await expect(page.getByRole('tab', { name: /^Technical systems/ })).toHaveAttribute('aria-selected', 'true');
    const needs = await windowOf(page, corner(page));
    // it opens on the same tab
    await expect(needs.getByRole('tab', { name: /^Technical systems/ })).toHaveAttribute('aria-selected', 'true');
    await needs.getByRole('tab', { name: vendors }).click();
    await expect(page).toHaveURL(/\?part=systems$/);
    const list = await windowOf(
        needs,
        needs.getByRole('button', { name: /^Open “Vendors \(\d+\)” in its own window$/ }),
    );
    await expect(list.getByRole('heading', { name: 'Vendors', level: 1 })).toBeVisible();
    await list.getByRole('link', { name: 'Transporeon', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Transporeon', level: 1 })).toBeVisible();
    await needs.close();
    await expect.poll(() => list.isClosed()).toBe(true);
});

test('a diagram in a window fills it, follows its size and changes its own page', async ({ page }) => {
    await page.goto('/#/diagrams/data');
    await expect(page.locator('[data-node]').first()).toBeVisible();
    const diagram = await windowOf(page, corner(page));
    const nodes = diagram.locator('[data-node]');
    await expect(nodes.first()).toBeVisible();
    // only what is on screen is drawn (D-110): a smaller window draws less, a larger one more
    const opened = await nodes.count();
    await diagram.setViewportSize({ width: 420, height: 420 });
    await expect.poll(() => nodes.count()).toBeLessThan(opened);
    const few = await nodes.count();
    await diagram.setViewportSize({ width: 1700, height: 1100 });
    await expect.poll(() => nodes.count()).toBeGreaterThan(few);
    const room = await diagram.evaluate(() => ({
        canvas: document.querySelector('[role=application]')?.getBoundingClientRect().height ?? 0,
        page: document.documentElement.scrollHeight,
        window: innerHeight,
    }));
    expect(room.canvas).toBeGreaterThan(room.window * 0.8);
    expect(room.page).toBeLessThanOrEqual(room.window);

    await diagram.getByRole('link', { name: 'By data category' }).click();
    await expect(diagram.getByRole('link', { name: 'By data category' })).toHaveAttribute('aria-current', 'page');
    await expect(page).toHaveURL(/#\/diagrams\/data$/);
});

test('an edit table works in a window: a new row’s cell has the focus there', async ({ page }) => {
    await page.goto('/#/hosts/table');
    await expect(page.getByRole('button', { name: 'Add a row' })).toBeVisible();
    const table = await windowOf(page, corner(page));
    await table.getByRole('button', { name: 'Add a row' }).click();
    await expect(table.locator('[data-cell^="new-"]:focus')).toHaveCount(1);
    await table.keyboard.type('never-saved');
    await expect(table.getByRole('textbox', { name: 'Host name, New row' })).toBeFocused();
    await table.keyboard.press('Escape');
});
