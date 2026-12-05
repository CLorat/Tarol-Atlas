// Screenshots for the documentation (docs/screenshots/). Runs only when asked: `SCREENSHOTS=1 pnpm e2e screenshots`.
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';

const out = join(import.meta.dirname, '..', '..', 'docs', 'screenshots');

test.skip(!process.env['SCREENSHOTS'], 'set SCREENSHOTS=1 to write the documentation screenshots');
test.use({ deviceScaleFactor: 2 });

async function shot(
    page: Page,
    path: string,
    name: string,
    prepare?: () => Promise<void>,
    keepPanel = false,
): Promise<void> {
    await page.goto(path);
    await expect(page.locator('.node, .system-box').first()).toBeVisible();
    await expect(page.locator('.zoom-indicator')).not.toHaveText('100%');
    // the systems panel opens by default; most pictures are about the diagram
    const close = page.getByRole('button', { name: 'Close the systems panel' });
    if (!keepPanel && (await close.isVisible())) await close.click();
    // the panel took room: fit again, unless the picture is about a selection (the deep link zoomed to it)
    if (!path.includes('select=')) await page.getByRole('button', { name: 'Fit to screen' }).click();
    if (prepare) await prepare();
    await page.waitForTimeout(400); // the fit animation
    await page.screenshot({ path: join(out, `${name}.png`) });
}

test('network view', async ({ page }) => {
    await shot(page, '/', 'network');
});

test('network view, zones only', async ({ page }) => {
    await shot(page, '/', 'zones', async () => {
        await page.getByRole('button', { name: 'Zones', exact: true }).click();
    });
});

test('selection with details', async ({ page }) => {
    await shot(page, '/?select=checkout-api', 'details');
});

test('attack surface', async ({ page }) => {
    await shot(page, '/?exposure=1', 'attack-surface');
});

test('checks', async ({ page }) => {
    await shot(page, '/', 'checks', async () => {
        await page.getByRole('button', { name: /Checks:/ }).click();
    });
});

test('risk register', async ({ page }) => {
    await shot(page, '/', 'risks', async () => {
        await page.getByRole('button', { name: /Risks/ }).click();
    });
});

test('vendors', async ({ page }) => {
    await shot(page, '/', 'vendors', async () => {
        await page.getByRole('button', { name: /Vendors/ }).click();
        await page.getByRole('region', { name: 'Vendors' }).locator('tbody tr', { hasText: 'Rhein IT' }).click();
    });
});

test('a SaaS application in the sidebar', async ({ page }) => {
    await shot(page, '/?select=office-suite', 'saas');
});

test('systems view', async ({ page }) => {
    await shot(page, '/?view=systems', 'systems', undefined, true);
});

test('servers view with the firewall rules', async ({ page }) => {
    await shot(page, '/?view=servers', 'servers');
});

test('locations view', async ({ page }) => {
    await shot(page, '/?view=locations', 'locations');
});

test('an app as a page', async ({ page }) => {
    await page.goto('/?page=apps&app=webshop');
    await expect(page.getByRole('article', { name: 'App Webshop' })).toContainText('Incoming');
    await page.screenshot({ path: join(out, 'apps.png') });
});

test('availability colouring', async ({ page }) => {
    await shot(page, '/', 'cia-availability', async () => {
        await page.getByRole('button', { name: /Display/ }).click();
        await page.getByRole('button', { name: 'A', exact: true }).click();
        await page.getByRole('button', { name: /Display/ }).click();
    });
});
