import { describe, expect, it } from 'vitest';
import { blocks, inline } from './markdown';

describe('markdown', () => {
    it('reads headings, items, tables and paragraphs', () => {
        const b = blocks('## Impact\n\n- **web** changed\n  - kind\n\n| A | B |\n|---|---|\n| 1 | `x` |\n\nSome\ntext');
        expect(b.map((x) => x.kind)).toEqual(['heading', 'item', 'item', 'table', 'paragraph']);
        expect(b[2]).toMatchObject({ kind: 'item', depth: 1 });
        expect(b[3]).toMatchObject({
            kind: 'table',
            rows: [[[{ kind: 'text', text: '1' }], [{ kind: 'code', text: 'x' }]]],
        });
        expect(b[4]).toMatchObject({ kind: 'paragraph', inline: [{ kind: 'text', text: 'Some text' }] });
    });

    it('keeps only http and mailto links', () => {
        expect(inline('[PR](https://x/1) and [bad](javascript:alert(1))')).toEqual([
            { kind: 'link', text: 'PR', href: 'https://x/1' },
            { kind: 'text', text: ' and ' },
            { kind: 'text', text: 'bad' },
            { kind: 'text', text: ')' },
        ]);
    });

    it('takes HTML as text', () => {
        expect(blocks('<img src=x onerror=alert(1)>')).toEqual([
            { kind: 'paragraph', inline: [{ kind: 'text', text: '<img src=x onerror=alert(1)>' }] },
        ]);
    });
});
