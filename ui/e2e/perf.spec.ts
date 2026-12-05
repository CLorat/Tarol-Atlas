// The performance target of phase 6: 500 elements and 2000 connections laid out in < 3 s. The server's landscape is
// replaced by the synthetic one (perf-landscape.ts) for this file and restored afterwards; the viewer reloads by itself.
import { mkdirSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { perfLandscape } from './perf-landscape';

const landscape = join(import.meta.dirname, '..', '.e2e', 'landscape');
const aside = join(import.meta.dirname, '..', '.e2e', 'aside');
const title = 'Performance: 500 elements, 2000 connections';
const budgetMs = 3000;

test.describe.configure({ mode: 'serial' });

test.beforeAll(() => {
    mkdirSync(aside, { recursive: true });
    for (const f of readdirSync(landscape)) renameSync(join(landscape, f), join(aside, f));
    writeFileSync(join(landscape, 'perf.atlas'), perfLandscape(500, 2000));
});

test.afterAll(() => {
    rmSync(join(landscape, 'perf.atlas'));
    for (const f of readdirSync(aside)) renameSync(join(aside, f), join(landscape, f));
});

const layoutMs = async (page: Page) => Number(await page.locator('[data-layout-ms]').getAttribute('data-layout-ms'));

async function relayout(page: Page, direction: 'down' | 'right'): Promise<number> {
    const before = await page.locator('[data-layout-ms]').getAttribute('data-layout-ms');
    await page.getByRole('button', { name: new RegExp(direction) }).click();
    // a new measurement is there (an equal one by chance would only shorten the wait), and no error
    await expect
        .poll(() => page.locator('[data-layout-ms]').getAttribute('data-layout-ms'), { timeout: 120_000 })
        .not.toBe(before);
    await expect(page.locator('.layout-busy')).toHaveCount(0);
    return layoutMs(page);
}

test(`lays out 500 elements and 2000 connections in < ${budgetMs} ms`, async ({ page }) => {
    test.setTimeout(300_000);
    const started = Date.now();
    await page.goto('/?view=network');
    await expect(page.locator('.toolbar .title b')).toHaveText(title, { timeout: 30_000 });
    await expect(page.locator('.node').first()).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('[data-layout-ms]')).toHaveAttribute('data-layout-ms', /\d+/);
    const firstPaint = Date.now() - started;
    expect(await page.locator('.node').count()).toBeGreaterThanOrEqual(500);

    // the minimum of several layouts of the same graph (the first one includes warming up ELK)
    const runs = [await layoutMs(page)];
    // the viewer says that it chose the quick layout
    await expect(page.getByRole('note')).toContainText('Large diagram');
    await page.getByRole('button', { name: /Display/ }).click();
    for (const d of ['down', 'right', 'down', 'right'] as const) runs.push(await relayout(page, d));
    const best = Math.min(...runs);
    test.info().annotations.push({
        type: 'layout-ms',
        description: `${runs.join(', ')} (min ${best}); first paint ${firstPaint} ms`,
    });
    process.stdout.write(`layout ms: ${runs.join(', ')} (min ${best}); first paint ${firstPaint} ms\n`);
    expect(best).toBeLessThan(budgetMs);
});

test('stays responsive with 500 elements: select, search, zoom', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('.toolbar .title b')).toHaveText(title, { timeout: 30_000 });
    await expect(page.locator('[data-layout-ms]')).toHaveAttribute('data-layout-ms', /\d+/, { timeout: 30_000 });
    const timed = async (what: string, act: () => Promise<void>) => {
        const t = Date.now();
        await act();
        const ms = Date.now() - t;
        process.stdout.write(`${what}: ${ms} ms\n`);
        return ms;
    };
    const select = await timed('select', async () => {
        await page.locator('.node[data-id="s1z2-h1-a0"]').click();
        await expect(page.getByRole('complementary', { name: /Details: App s1z2-h1-a0/ })).toBeVisible();
    });
    const search = await timed('search', async () => {
        await page.fill('#search', 's2z3-h0');
        await expect(page.locator('.node[data-id="s2z3-h0-a1"]')).toHaveClass(/hot/);
    });
    const zoom = await timed('zoom', async () => {
        const before = await page.locator('.zoom-indicator').textContent();
        await page.getByRole('button', { name: 'Zoom in' }).click();
        await expect(page.locator('.zoom-indicator')).not.toHaveText(before ?? '');
    });
    // generous: a click on a slow CI machine; the point is "no relayout, no freeze"
    expect(Math.max(select, search, zoom)).toBeLessThan(1500);
});
