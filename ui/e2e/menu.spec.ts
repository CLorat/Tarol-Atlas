// The menu (D-136): what people look for as entries in groups that fold, everything else as tabs of an entry's page. The whole
// menu is the model's, so its screens are walked here: each opens a page, is in the menu or a tab, and is marked there.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { screens } from '../src/lib/tarol/screens';

const menu = (page: Page) => page.getByRole('navigation', { name: 'Menu' });
const all: readonly { name: string; route: string; navigation: { hidden: boolean; under?: string } }[] = screens;

test('the start page shows the groups folded; a group opens with its entries', async ({ page }) => {
    await page.goto('/');
    await expect(menu(page).getByRole('link')).toHaveText(['Overview', 'Due']);
    await expect(menu(page).getByRole('button')).toHaveText([
        'Business',
        'Assets',
        'Network',
        'Compliance',
        'Governance',
        'Settings',
    ]);
    await page.screenshot({ path: 'test-results/menu-start.png' });
    await menu(page).getByRole('button', { name: 'Business' }).click();
    await expect(menu(page).getByRole('list', { name: 'Business' }).getByRole('link')).toHaveText([
        'Processes',
        'Business areas',
        'Organisation',
        'Sites',
        'Vendors',
    ]);
});

test("a page's tabs lead to what belongs to it", async ({ page }) => {
    await page.goto('/#/processes');
    const tabs = page.getByRole('navigation', { name: 'Processes', exact: true });
    await expect(tabs.getByRole('link')).toHaveText([
        'Processes',
        'Landscape',
        'Diagram',
        'Process inputs and outputs',
    ]);
    await page.screenshot({ path: 'test-results/menu-tabs.png' });
    await tabs.getByRole('link', { name: 'Landscape' }).click();
    await expect(page.getByRole('heading', { name: 'Process landscape', level: 1 })).toBeVisible();
    await expect(tabs.getByRole('link', { name: 'Landscape' })).toHaveAttribute('aria-current', 'page');
    await expect(menu(page).getByRole('link', { name: 'Processes' })).toHaveAttribute('aria-current', 'true');
    const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    expect(axe.violations.map((v) => `${v.id}: ${v.nodes[0]?.target.join(' ') ?? ''}`)).toEqual([]);
});

test('every screen of the model opens a page and is marked in the menu, and in its tabs', async ({ page }) => {
    await page.goto('/');
    await expect(menu(page)).toBeVisible();
    const wrong: string[] = [];
    for (const screen of all) {
        await page.evaluate((route) => (location.hash = `#${route}`), screen.route);
        const entry = all.find((s) => s.name === (screen.navigation.under ?? screen.name));
        const link = menu(page).locator(`a[href="#${entry?.route ?? ''}"]`);
        const own = screen.navigation.under === undefined;
        await expect(link, screen.name).toHaveAttribute('aria-current', own ? 'page' : 'true');
        await expect(link, screen.name).toBeVisible();
        await expect(page.getByRole('main').getByRole('heading', { level: 1 }).first(), screen.name).toBeVisible();
        if (await page.getByText('This page does not exist.').count()) wrong.push(screen.name);
        const tab = page.locator(`.t-screen-tabs a[href="#${screen.route}"][aria-current="page"]`);
        const tabbed = all.some((s) => s.navigation.under === entry?.name);
        if ((await tab.count()) !== (tabbed ? 1 : 0)) wrong.push(`${screen.name}: tabs`);
    }
    expect(wrong).toEqual([]);
    expect(all.filter((s) => !s.navigation.hidden && !s.navigation.under).length).toBeLessThan(40);
});
