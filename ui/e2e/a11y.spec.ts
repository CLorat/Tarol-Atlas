// Accessibility: axe-core (WCAG 2.1 A and AA rules) on the main states of the viewer, on the example landscape.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

async function audit(page: Page, name: string): Promise<void> {
    const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    const summary = result.violations.map(
        (v) =>
            `${v.id} (${v.impact ?? '?'}): ${v.help} — ${v.nodes.length}× e.g. ${v.nodes[0]?.target.join(' ') ?? ''}`,
    );
    if (process.env['A11Y_DUMP'])
        (await import('node:fs')).appendFileSync(
            process.env['A11Y_DUMP'],
            result.violations
                .map(
                    (v) =>
                        `## ${name} ${v.id}\n${v.nodes.map((n) => `${n.target.join(' ')} | ${n.failureSummary?.replace(/\n/g, ' ') ?? ''}`).join('\n')}`,
                )
                .join('\n') + '\n',
        );
    expect(summary, `${name}: axe violations`).toEqual([]);
}

async function open(page: Page, path: string): Promise<void> {
    await page.goto(path);
    await expect(page.locator('.node, .system-box').first()).toBeVisible();
}

test('network view with the systems panel', async ({ page }) => {
    await open(page, '/');
    await audit(page, 'network');
});

test('details sidebar', async ({ page }) => {
    await open(page, '/?select=checkout-api');
    await expect(page.getByRole('complementary')).toBeVisible();
    await audit(page, 'details');
});

test('checks and risks', async ({ page }) => {
    await open(page, '/');
    await page.getByRole('button', { name: /Checks:/ }).click();
    await page.getByRole('region', { name: 'Checks' }).getByRole('checkbox', { name: /info/ }).check();
    await page
        .getByRole('region', { name: 'Checks' })
        .getByRole('checkbox', { name: /accepted/ })
        .check();
    await audit(page, 'checks');
    await page.getByRole('button', { name: /Risks/ }).click();
    await audit(page, 'risks');
});

test('display menu and the servers view', async ({ page }) => {
    await open(page, '/?view=servers');
    await page.getByRole('button', { name: /Display/ }).click();
    await audit(page, 'servers + display');
});

test('systems view and keyboard help', async ({ page }) => {
    await open(page, '/?view=systems');
    await page.keyboard.press('?');
    await expect(page.getByRole('dialog')).toBeVisible();
    await audit(page, 'systems + help');
});
