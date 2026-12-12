import { describe, expect, it } from 'vitest';
import { maxName, readViews, removeView, saveView, viewName, viewsKey, viewsOf, type ViewStorage } from './saved-views';

/** A storage in memory, as localStorage behaves. */
function memory(initial?: string): ViewStorage & { raw: () => string | null } {
    let value: string | null = initial ?? null;
    return {
        getItem: (k) => (k === viewsKey ? value : null),
        setItem: (k, v) => {
            if (k === viewsKey) value = v;
        },
        raw: () => value,
    };
}

describe('saved views per browser (M6)', () => {
    it('saves a view and reads it back, per list, in the order saved', () => {
        const s = memory();
        saveView(s, { name: 'Stores', list: 'components', query: '?list=components&kind=Database&kind=Share' });
        saveView(s, { name: 'Very high', list: 'systems', query: '?list=systems&availability=VeryHigh' });
        saveView(s, { name: 'ERP', list: 'components', query: '?list=components&system=ERP' });
        expect(viewsOf(readViews(s), 'components').map((v) => v.name)).toEqual(['Stores', 'ERP']);
        expect(viewsOf(readViews(s), 'systems')).toEqual([
            { name: 'Very high', list: 'systems', query: '?list=systems&availability=VeryHigh' },
        ]);
    });

    it("replaces a list's view of the same name, case ignored, and keeps another list's", () => {
        const s = memory();
        saveView(s, { name: 'Mine', list: 'components', query: '?list=components&q=a' });
        saveView(s, { name: 'Mine', list: 'systems', query: '?list=systems&q=a' });
        const views = saveView(s, { name: '  MINE ', list: 'components', query: '?list=components&q=b' });
        expect(views).toEqual([
            { name: 'Mine', list: 'systems', query: '?list=systems&q=a' },
            { name: 'MINE', list: 'components', query: '?list=components&q=b' },
        ]);
    });

    it('keeps no view without a name or without a state', () => {
        const s = memory();
        expect(saveView(s, { name: '   ', list: 'components', query: '?list=components&q=a' })).toEqual([]);
        expect(saveView(s, { name: 'Defaults', list: 'components', query: '' })).toEqual([]);
        expect(s.raw()).toBeNull();
    });

    it('collapses white space and cuts a long name', () => {
        expect(viewName('  a \n  b  ')).toBe('a b');
        expect(viewName('x'.repeat(200))).toHaveLength(maxName);
    });

    it('removes a view by its list and name', () => {
        const s = memory();
        saveView(s, { name: 'A', list: 'components', query: '?list=components&q=a' });
        saveView(s, { name: 'A', list: 'systems', query: '?list=systems&q=a' });
        expect(removeView(s, 'components', 'A')).toEqual([{ name: 'A', list: 'systems', query: '?list=systems&q=a' }]);
    });

    it('reads nothing from a value it cannot read, and skips entries that are no view', () => {
        expect(readViews(memory('not json'))).toEqual([]);
        expect(readViews(memory('{"name":"x"}'))).toEqual([]);
        expect(
            readViews(
                memory(
                    JSON.stringify([
                        { name: 'ok', list: 'systems', query: '?list=systems' },
                        { name: 'no query', list: 'systems', query: 'list=systems' },
                        { name: 1, list: 'systems', query: '?x' },
                        null,
                    ]),
                ),
            ),
        ).toEqual([{ name: 'ok', list: 'systems', query: '?list=systems' }]);
    });
});
