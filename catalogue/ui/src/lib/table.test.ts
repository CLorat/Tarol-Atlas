import { describe, expect, it } from 'vitest';
import { all, batched } from './load';
import { choices, toCsv, view, type TableColumn, type TableFilter } from './table';

interface Row {
    name: string;
    n: number;
    tags: string[];
}
const rows: Row[] = [
    { name: 'b', n: 1, tags: ['x'] },
    { name: 'a', n: 3, tags: ['x', 'y'] },
    { name: 'c', n: 3, tags: [] },
];
const columns: TableColumn<Row>[] = [
    { key: 'name', header: 'Name', text: (r) => r.name, sortBy: (r) => r.name },
    { key: 'n', header: 'Count', text: (r) => String(r.n), sortBy: (r) => r.n },
    { key: 'tags', header: 'Tags', text: (r) => r.tags.join(', ') },
];
const filters: TableFilter<Row>[] = [{ key: 'tag', label: 'Tag', values: (r) => r.tags }];

describe('view', () => {
    it('sorts text ascending and numbers descending, ties in input order', () => {
        expect(view(rows, columns, filters, {}, '', 'name').map((r) => r.name)).toEqual(['a', 'b', 'c']);
        expect(view(rows, columns, filters, {}, '', 'n').map((r) => r.name)).toEqual(['a', 'c', 'b']);
    });

    it('keeps rows having a chosen value and containing the search text', () => {
        expect(view(rows, columns, filters, { tag: 'y' }, '', undefined).map((r) => r.name)).toEqual(['a']);
        expect(view(rows, columns, filters, { tag: null }, ' B ', undefined).map((r) => r.name)).toEqual(['b']);
    });

    it('offers each value once', () => {
        expect(choices(filters[0]!, rows)).toEqual([
            { value: 'x', label: 'x' },
            { value: 'y', label: 'y' },
        ]);
    });
});

describe('CSV', () => {
    it('quotes separators and quotes, and defuses formulas', () => {
        const csv = toCsv(columns, [
            { name: '=HYPERLINK("x")', n: 2, tags: ['a', 'b'] },
            { name: '-1', n: 0, tags: [] },
        ]);
        expect(csv).toBe('Name,Count,Tags\r\n"\'=HYPERLINK(""x"")",2,"a, b"\r\n\'-1,0,\r\n');
    });
});

describe('loading', () => {
    it('reads every page', async () => {
        const pages: Record<string, { items: number[]; next: string | null }> = {
            start: { items: [1, 2], next: 'p2' },
            p2: { items: [3], next: null },
        };
        const seen: (string | undefined)[] = [];
        const rows = await all((after) => {
            seen.push(after);
            return Promise.resolve({
                ok: true as const,
                status: 200,
                replayed: false,
                stale: false,
                notModified: false,
                value: pages[after ?? 'start']!,
            });
        });
        expect(rows).toEqual([1, 2, 3]);
        expect(seen).toEqual([undefined, 'p2']);
    });

    it('runs at most width at a time and keeps the order', async () => {
        let running = 0;
        let most = 0;
        const out = await batched([1, 2, 3, 4, 5], 2, async (i) => {
            running++;
            most = Math.max(most, running);
            await new Promise((r) => setTimeout(r, 5 - i));
            running--;
            return i * 10;
        });
        expect(out).toEqual([10, 20, 30, 40, 50]);
        expect(most).toBe(2);
    });
});
