import { describe, expect, it } from 'vitest';
import { parseCsv, separatorOf } from './csv';

describe('reading CSV', () => {
    it('reads the header and the lines below it, trimmed', () => {
        expect(parseCsv('name, kind\nweb-01 , Virtual\n')).toEqual({
            headers: ['name', 'kind'],
            rows: [{ line: 2, cells: ['web-01', 'Virtual'] }],
        });
    });

    it('takes the separator the first line uses: a German Excel writes semicolons, an inventory tabs', () => {
        expect(separatorOf('Name;Team;Beschreibung\n')).toBe(';');
        expect(separatorOf('name\tkind\n')).toBe('\t');
        expect(separatorOf('"a;b",c\n')).toBe(',');
        expect(separatorOf('name\n')).toBe(',');
        expect(parseCsv('Name;Team\nERP;Payments').rows[0]?.cells).toEqual(['ERP', 'Payments']);
    });

    it('reads quoted fields: the separator, a doubled quote and line breaks inside', () => {
        const t = parseCsv('name,description\n"ERP, new","The ""core""\nsystem"\nCRM,x');
        expect(t.rows).toEqual([
            { line: 2, cells: ['ERP, new', 'The "core"\nsystem'] },
            { line: 4, cells: ['CRM', 'x'] },
        ]);
    });

    it('drops a byte order mark, reads CRLF, skips blank lines and pads short lines', () => {
        const t = parseCsv('﻿name,kind\r\n\r\nweb-01\r\n,\r\ndb-01,Physical');
        expect(t.headers).toEqual(['name', 'kind']);
        expect(t.rows).toEqual([
            { line: 3, cells: ['web-01', ''] },
            { line: 5, cells: ['db-01', 'Physical'] },
        ]);
    });

    it('reads an empty file as no table', () => {
        expect(parseCsv('')).toEqual({ headers: [], rows: [] });
    });
});
