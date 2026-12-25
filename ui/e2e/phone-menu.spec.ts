// The menu on a phone (AppShell's since Tarol 0.8.0-beta.6, D-134): one row stays at the top; its button opens the search, the
// actions and every page's entry over the whole screen.
import AxeBuilder from '@axe-core/playwright';
import { devices, expect, test } from '@playwright/test';

const pixel = devices['Pixel 7'];
test.use({
    viewport: pixel.viewport,
    userAgent: pixel.userAgent,
    deviceScaleFactor: pixel.deviceScaleFactor,
    isMobile: pixel.isMobile,
    hasTouch: pixel.hasTouch,
});

test('the page starts below one row, and the menu leads to a page', async ({ page }) => {
    await page.goto('/#/sites');
    const heading = page.getByRole('heading', { level: 1 }).first();
    await expect(heading).toBeVisible();
    await expect(page.getByRole('main').getByRole('link').first()).toBeVisible();
    // until 0.8.0-beta.6 the search and the whole menu stood above the page
    expect((await heading.boundingBox())?.y).toBeLessThan(200);
    const button = page.getByRole('banner').getByRole('button', { name: 'Menu' });
    await page.screenshot({ path: 'test-results/phone-header.png' });
    await button.click();
    const menu = page.locator('dialog.t-shell-menu');
    await expect(menu).toBeVisible();
    // it opens at the current page's entry
    await expect(menu.locator('a[aria-current="page"]')).toBeInViewport();
    await page.screenshot({ path: 'test-results/phone-menu.png', animations: 'disabled' });
    const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
    expect(axe.violations.map((v) => `${v.id}: ${v.nodes[0]?.target.join(' ') ?? ''}`)).toEqual([]);
    // another group is folded until its heading is tapped (D-136)
    await expect(menu.locator('a[href="#/devices"]')).toBeHidden();
    await menu.getByRole('button', { name: 'Assets' }).click();
    await menu.locator('a[href="#/devices"]').click();
    await expect(menu).toBeHidden();
    await expect(page).toHaveURL(/#\/devices$/);
});

test('the search in the menu leads to what it finds', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('banner').getByRole('button', { name: 'Menu' }).click();
    const menu = page.locator('dialog.t-shell-menu');
    const search = menu.getByRole('combobox');
    await search.fill('warehouse');
    const hit = menu.getByRole('option').first();
    await expect(hit).toBeVisible();
    // nothing of the menu is wider than the phone
    expect(await menu.evaluate((m) => m.scrollWidth <= m.clientWidth)).toBe(true);
    await page.screenshot({ path: 'test-results/phone-search.png', animations: 'disabled' });
    await hit.click();
    await expect(menu).toBeHidden();
    await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
});
