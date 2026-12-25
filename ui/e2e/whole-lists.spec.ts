import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

// The pages of Atlas's own work on whole lists (tarol-svelte's `all`), not on one page of 200 rows. This file runs last (by
// its name) and adds a regime of its own with 230 clauses, so the seed's lists stay as the other specs expect them.
const regimeName = 'Whole-list test regime';
const count = 230;

test('the statement of applicability counts a regime of more than 200 clauses whole', async ({ page }) => {
    test.setTimeout(180_000);
    const get = async <T>(path: string): Promise<T> => (await (await page.request.get(path)).json()) as T;
    const teams = await get<{ items: { id: string; name: string }[] }>('/api/teams?limit=200');
    const adopted = await page.request.post('/api/regimes', {
        data: {
            owner: teams.items.find((x) => x.name === 'Transport')?.id ?? '',
            name: regimeName,
            kind: 'Standard',
            reference: null,
            description: null,
        },
    });
    expect(adopted.ok(), await adopted.text()).toBe(true);
    const regime = ((await adopted.json()) as { id: string }).id;
    for (let n = 1; n <= count; n++) {
        const recorded = await page.request.post('/api/clauses', {
            data: { regime, code: `W.${n}`, title: `Whole-list clause ${n}`, group: null, description: null },
        });
        expect(recorded.ok(), await recorded.text()).toBe(true);
    }
    // the list catches up with the last clause (the requests send no read-after); one page is at most 200 rows
    await expect
        .poll(async () => (await get<{ total: number }>(`/api/clauses?regime=${regime}&limit=1&count=true`)).total)
        .toBe(count);
    const first = await get<{ items: unknown[]; next: string | null }>('/api/clauses?limit=200');
    expect(first.items).toHaveLength(200);
    expect(first.next).not.toBeNull();

    await page.goto('/#/soa');
    await page.getByRole('combobox', { name: 'Regime' }).selectOption({ label: regimeName });
    await expect(page.getByRole('status')).toHaveText(
        `${count} clauses apply: 0 covered, ${count} not covered; 0 do not apply.`,
    );
    const table = page.getByRole('table', { name: 'Statement of applicability' });
    await expect(table.getByRole('row').filter({ hasText: `Whole-list clause ${count}` })).toBeVisible();
    await expect(page.getByRole('note')).toHaveCount(0);
});

// A list longer than a read takes: the backend's answer is faked (a page without rows that still names a next one is where
// `readAll` stops and answers "not complete"), since 5,000 rows are too many to add here.
test('a page says so when one of its lists was not read whole', async ({ page }) => {
    await page.route('**/api/clauses?*', (route) => route.fulfill({ json: { items: [], next: 'more' } }));
    await page.goto('/#/soa');
    await expect(page.getByRole('note')).toHaveText(/^This page is not complete/);
    // the notice is readable as the theme's other texts are (WCAG 2.1 A and AA)
    const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    expect(result.violations.map((v) => v.id)).toEqual([]);
});

// The start page's single-homed hosts come from a list that was not among the lists it waits for and reports on.
test('the start page says so when the hosts’ dependencies were not read whole', async ({ page }) => {
    await page.route('**/api/host-dependencies?*', (route) => route.fulfill({ json: { items: [], next: 'more' } }));
    await page.goto('/');
    await expect(page.getByRole('note')).toHaveText(/^This page is not complete/);
});
